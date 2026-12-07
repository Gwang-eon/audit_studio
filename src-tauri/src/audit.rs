use crate::models::{compute_policy_key, compute_run_verdict, resolve_effective_policy, RuleProfile};
use chrono::Utc;
use serde_json::{json, Value};
use url::Url;
use uuid::Uuid;

pub fn validate_http_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw).map_err(|_| "유효한 URL 형식이 아닙니다.".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("http 또는 https URL만 허용됩니다.".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("인증 정보가 포함된 URL은 허용되지 않습니다.".into());
    }
    Ok(parsed)
}

pub fn assert_same_origin(target: &str, base: &str) -> Result<(), String> {
    let t = validate_http_url(target)?;
    let b = validate_http_url(base)?;
    if t.origin() != b.origin() {
        return Err("등록한 프로젝트와 같은 출처(Origin) URL만 수집할 수 있습니다.".into());
    }
    Ok(())
}

/// Evaluates a captured DOM snapshot + axe accessibility result conservatively.
pub fn evaluate_capture(
    project: &Value,
    profiles: &[RuleProfile],
    screen_id: &str,
    snapshot: &Value,
    axe: &Value,
    source: &str,
    run_id: &str,
    screenshot_url: &str,
) -> Value {
    let effective = resolve_effective_policy(project, profiles);
    let mut findings: Vec<Value> = Vec::new();
    let mut checks: Vec<Value> = Vec::new();
    let mut token_results: Vec<Value> = Vec::new();

    // 1. Accessibility evaluation (axe-core)
    if let Some(err) = axe.get("error").and_then(|v| v.as_str()) {
        checks.push(json!({
            "id": "axe-engine",
            "title": "접근성 자동 검사 (axe-core)",
            "status": "review",
            "freshness": "current",
            "detail": format!("검사 엔진 오류: {err}")
        }));
    } else if let Some(violations) = axe.get("violations").and_then(|v| v.as_array()) {
        if violations.is_empty() {
            checks.push(json!({
                "id": "axe-wcag",
                "title": "WCAG 2.0/2.1/2.2 A/AA 자동 검사",
                "status": "pass",
                "freshness": "current",
                "detail": "위반 0건"
            }));
        } else {
            checks.push(json!({
                "id": "axe-wcag",
                "title": "WCAG 2.0/2.1/2.2 A/AA 자동 검사",
                "status": "fail",
                "freshness": "current",
                "detail": format!("위반 {}건 발견", violations.len())
            }));
            for v in violations {
                let impact = v.get("impact").and_then(|s| s.as_str()).unwrap_or("moderate");
                let severity = match impact {
                    "critical" | "serious" => "P0",
                    "moderate" => "P1",
                    _ => "P2",
                };
                let nodes = v.get("nodes").and_then(|n| n.as_array());
                let selector = nodes
                    .and_then(|arr| arr.first())
                    .and_then(|n| n.get("target"))
                    .and_then(|t| t.as_array())
                    .and_then(|t| t.first())
                    .and_then(|s| s.as_str())
                    .unwrap_or("document");
                findings.push(json!({
                    "id": Uuid::new_v4().to_string(),
                    "severity": severity,
                    "status": "open",
                    "category": "accessibility",
                    "ruleId": v.get("id").and_then(|s| s.as_str()).unwrap_or("axe"),
                    "title": v.get("help").and_then(|s| s.as_str()).unwrap_or("접근성 위반"),
                    "description": v.get("description").and_then(|s| s.as_str()).unwrap_or(""),
                    "selector": selector,
                    "source": "axe"
                }));
            }
        }
    } else {
        checks.push(json!({
            "id": "axe-wcag",
            "title": "WCAG 2.0/2.1/2.2 A/AA 자동 검사",
            "status": "not-tested",
            "freshness": "current",
            "detail": "접근성 데이터가 제공되지 않았습니다."
        }));
    }

    // 2. Small interactive targets -> REVIEW candidate (never automatic WCAG FAIL)
    if let Some(small_targets) = snapshot.get("smallTargets").and_then(|v| v.as_array()) {
        if !small_targets.is_empty() {
            checks.push(json!({
                "id": "small-targets",
                "title": "최소 터치/클릭 타깃 크기",
                "status": "review",
                "freshness": "current",
                "detail": format!("검토 후보 {}건", small_targets.len())
            }));
            for target in small_targets.iter().take(20) {
                findings.push(json!({
                    "id": Uuid::new_v4().to_string(),
                    "severity": "P2",
                    "status": "review",
                    "category": "usability",
                    "ruleId": "small-target",
                    "title": "작은 인터랙션 타깃 검토",
                    "description": format!(
                        "{}×{}px 크기의 요소입니다.",
                        target.get("width").and_then(|v| v.as_f64()).unwrap_or(0.0).round(),
                        target.get("height").and_then(|v| v.as_f64()).unwrap_or(0.0).round()
                    ),
                    "selector": target.get("selector").and_then(|s| s.as_str()).unwrap_or(""),
                    "elementId": target.get("id"),
                    "source": "dom"
                }));
            }
        }
    }

    // 3. Server-side token evaluation (never trusting client pass flags)
    let measured_tokens = snapshot
        .get("tokens")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    for rule in &effective.tokens {
        let rule_id = rule.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let prop = rule.get("property").and_then(|v| v.as_str()).unwrap_or("");
        let expected = rule.get("expected").and_then(|v| v.as_str()).unwrap_or("");
        let matched = measured_tokens.iter().find(|m| {
            m.get("ruleId").and_then(|v| v.as_str()) == Some(rule_id)
                || m.get("property").and_then(|v| v.as_str()) == Some(prop)
        });

        match matched {
            Some(m) => {
                let actual = m.get("actual").and_then(|v| v.as_str()).unwrap_or("");
                let pass = !expected.is_empty() && actual.eq_ignore_ascii_case(expected);
                token_results.push(json!({
                    "ruleId": rule_id,
                    "property": prop,
                    "expected": expected,
                    "actual": actual,
                    "selector": m.get("selector").and_then(|v| v.as_str()).unwrap_or(""),
                    "status": if pass { "pass" } else { "fail" },
                    "suggestion": if pass {
                        Value::Null
                    } else {
                        json!(format!("{prop}: {expected};"))
                    }
                }));
                if !pass {
                    findings.push(json!({
                        "id": Uuid::new_v4().to_string(),
                        "severity": "P1",
                        "status": "open",
                        "category": "tokens",
                        "ruleId": format!("token:{prop}"),
                        "title": format!("디자인 토큰 불일치 ({prop})"),
                        "description": format!("기대값 {expected}, 실측값 {actual}"),
                        "selector": m.get("selector").and_then(|v| v.as_str()).unwrap_or(""),
                        "source": "token"
                    }));
                }
            }
            None => {
                token_results.push(json!({
                    "ruleId": rule_id,
                    "property": prop,
                    "expected": expected,
                    "actual": Value::Null,
                    "status": "not-tested"
                }));
            }
        }
    }

    let doc = snapshot.get("document").cloned().unwrap_or_else(|| json!({}));
    let viewport = json!({
        "width": doc.get("viewportWidth").and_then(|v| v.as_f64()).unwrap_or(1440.0),
        "height": doc.get("viewportHeight").and_then(|v| v.as_f64()).unwrap_or(900.0)
    });

    let mut run = json!({
        "id": run_id,
        "projectId": project.get("id"),
        "screenId": screen_id,
        "profileId": effective.profile_id,
        "profileMode": effective.profile_mode,
        "url": snapshot.get("url").and_then(|v| v.as_str()).unwrap_or(""),
        "title": snapshot.get("title").and_then(|v| v.as_str()).unwrap_or(""),
        "capturedAt": Utc::now().to_rfc3339(),
        "source": source,
        "viewport": viewport,
        "document": doc,
        "policyKey": compute_policy_key(project, profiles),
        "screenshot": screenshot_url,
        "screenshotUrl": screenshot_url,
        "elements": snapshot.get("elements").cloned().unwrap_or_else(|| json!([])),
        "actions": snapshot.get("actions").cloned().unwrap_or_else(|| json!([])),
        "links": snapshot.get("links").cloned().unwrap_or_else(|| json!([])),
        "tokenResults": token_results,
        "checks": checks,
        "findings": findings,
        "pins": []
    });

    let verdict = compute_run_verdict(&run);
    run["verdict"] = json!(verdict);
    run
}

pub fn build_handoff_markdown(project: &Value, run: &Value) -> String {
    let proj_name = project
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Audit Project");
    let url = run.get("url").and_then(|v| v.as_str()).unwrap_or("");
    let verdict = run.get("verdict").and_then(|v| v.as_str()).unwrap_or("REVIEW");
    let mut md = format!("# UI/UX & Redline 검수 리포트 — {proj_name}\n\n");
    md.push_str(&format!("- **URL**: `{url}`\n"));
    md.push_str(&format!("- **최종 판정**: `{verdict}`\n\n"));
    md.push_str("## 발견된 이슈 및 마크업 수정 지시\n\n");

    if let Some(findings) = run.get("findings").and_then(|v| v.as_array()) {
        if findings.is_empty() {
            md.push_str("- 발견된 이슈가 없습니다.\n");
        } else {
            for (idx, f) in findings.iter().enumerate() {
                let sev = f.get("severity").and_then(|v| v.as_str()).unwrap_or("P2");
                let title = f.get("title").and_then(|v| v.as_str()).unwrap_or("");
                let selector = f.get("selector").and_then(|v| v.as_str()).unwrap_or("");
                let desc = f.get("description").and_then(|v| v.as_str()).unwrap_or("");
                let note = f
                    .get("remediationNote")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                md.push_str(&format!(
                    "{}. **[{sev}] {title}**\n   - 선택자: `{selector}`\n   - 내용: {desc}\n",
                    idx + 1
                ));
                if !note.is_empty() {
                    md.push_str(&format!("   - 수정 메모: {note}\n"));
                }
            }
        }
    }
    md
}
