use crate::models::{compute_policy_key, compute_run_verdict, resolve_effective_policy, RuleProfile};
use chrono::Utc;
use serde_json::{json, Value};
use url::Url;
use uuid::Uuid;

pub const MANUAL_CHECKS: &[(&str, &str, &str)] = &[
    ("rbac", "권한별 화면·API 접근", "실제 역할 계정별로 접근 허용·거부를 확인하세요."),
    ("action-scope", "핵심·하위·파괴적 액션 구분", "업무 흐름과 액션 범위의 혼동을 검토하세요."),
    ("dirty-state", "미저장 편집 보호·오류 복구", "입력 후 이동·취소·저장 실패 시 보존을 확인하세요."),
    ("keyboard", "키보드와 포커스", "Tab/Enter/Esc, 모달 포커스 이동·복귀와 가림을 확인하세요."),
    ("layers", "레이어·팝오버·드로어", "겹치는 상태에서 잘림과 포커스를 확인하세요."),
    ("responsive", "다중 해상도·패널 반응형", "다른 너비와 확대 환경에서도 핵심 업무가 가능한지 확인하세요."),
    ("data-states", "로딩·빈 상태·오류·극단 데이터", "프로젝트의 실제 데이터 상태와 복구 흐름을 확인하세요."),
    ("design-system", "디자인 시스템·라이브러리 일관성", "등록된 라이브러리와 소스 사용 내역을 대조하세요."),
];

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

fn parse_px(value: &str) -> Option<f64> {
    let trimmed = value.trim();
    let num = trimmed.strip_suffix("px")?;
    num.trim().parse::<f64>().ok().filter(|v| v.is_finite())
}

fn matches_expected(actual: &str, expected: &str, tolerance: f64) -> bool {
    let a = actual.trim();
    let e = expected.trim();
    if e.is_empty() {
        return false;
    }
    if let (Some(ap), Some(ep)) = (parse_px(a), parse_px(e)) {
        (ap - ep).abs() <= tolerance.max(0.0)
    } else {
        a.eq_ignore_ascii_case(e)
    }
}

/// Evaluates a captured DOM snapshot + axe accessibility result conservatively.
/// Output schema matches `src/audit.mjs` so React UI (`InspectorPanel`, `CaptureCanvas`)
/// works identically across Node and Tauri runtimes.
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
    let now = Utc::now().to_rfc3339();

    // 1. Accessibility evaluation (axe-core)
    if let Some(err) = axe.get("error").and_then(|v| v.as_str()) {
        checks.push(json!({
            "id": "axe-engine",
            "name": "접근성 자동 검사 실행",
            "status": "not-tested",
            "source": "axe-core",
            "freshness": "current",
            "note": format!("검사 엔진 오류: {err}")
        }));
    } else if let Some(violations) = axe.get("violations").and_then(|v| v.as_array()) {
        for v in violations {
            let vid = v.get("id").and_then(|s| s.as_str()).unwrap_or("axe");
            let help = v.get("help").and_then(|s| s.as_str()).unwrap_or("접근성 위반");
            let desc = v.get("description").and_then(|s| s.as_str()).unwrap_or("");
            let help_url = v.get("helpUrl").cloned().unwrap_or(Value::Null);
            let impact = v.get("impact").and_then(|s| s.as_str()).unwrap_or("moderate");
            let severity = match impact {
                "critical" | "serious" => "P1",
                _ => "P2",
            };

            checks.push(json!({
                "id": format!("axe:{vid}"),
                "name": help,
                "status": "fail",
                "source": "axe-core",
                "freshness": "current",
                "helpUrl": &help_url
            }));

            let nodes = v
                .get("nodes")
                .and_then(|n| n.as_array())
                .cloned()
                .unwrap_or_default();

            if nodes.is_empty() {
                findings.push(json!({
                    "id": Uuid::new_v4().to_string(),
                    "createdAt": &now,
                    "severity": severity,
                    "status": "open",
                    "ruleId": format!("axe:{vid}"),
                    "title": help,
                    "selector": "document",
                    "actual": desc,
                    "expected": help,
                    "suggestion": help,
                    "helpUrl": &help_url,
                    "rect": Value::Null,
                    "source": "axe-core"
                }));
            } else {
                for node in nodes.iter().take(100) {
                    let selector = node
                        .get("target")
                        .and_then(|t| t.as_array())
                        .map(|arr| {
                            arr.iter()
                                .filter_map(|s| s.as_str())
                                .collect::<Vec<_>>()
                                .join(" > ")
                        })
                        .filter(|s| !s.is_empty())
                        .unwrap_or_else(|| "document".to_string());
                    let summary = node
                        .get("failureSummary")
                        .and_then(|s| s.as_str())
                        .filter(|s| !s.is_empty())
                        .unwrap_or(desc);
                    findings.push(json!({
                        "id": Uuid::new_v4().to_string(),
                        "createdAt": &now,
                        "severity": severity,
                        "status": "open",
                        "ruleId": format!("axe:{vid}"),
                        "title": help,
                        "selector": selector,
                        "actual": summary,
                        "expected": help,
                        "suggestion": if summary.is_empty() { help } else { summary },
                        "helpUrl": &help_url,
                        "rect": node.get("rect").cloned().unwrap_or(Value::Null),
                        "source": "axe-core"
                    }));
                }
            }
        }

        if let Some(passes) = axe.get("passes").and_then(|v| v.as_array()) {
            for p in passes {
                checks.push(json!({
                    "id": format!("axe:{}", p.get("id").and_then(|s| s.as_str()).unwrap_or("pass")),
                    "name": p.get("help").and_then(|s| s.as_str()).unwrap_or("접근성 통과"),
                    "status": "pass",
                    "source": "axe-core",
                    "freshness": "current"
                }));
            }
        }
        if let Some(incomplete) = axe.get("incomplete").and_then(|v| v.as_array()) {
            for inc in incomplete {
                checks.push(json!({
                    "id": format!("axe:{}", inc.get("id").and_then(|s| s.as_str()).unwrap_or("incomplete")),
                    "name": inc.get("help").and_then(|s| s.as_str()).unwrap_or("접근성 검토"),
                    "status": "review",
                    "source": "axe-core",
                    "freshness": "current",
                    "note": "자동 판정 불가. 수동 확인 필요."
                }));
            }
        }
        if violations.is_empty()
            && axe.get("passes").and_then(|v| v.as_array()).map(|a| a.is_empty()).unwrap_or(true)
        {
            checks.push(json!({
                "id": "axe-wcag",
                "name": "WCAG 2.0/2.1/2.2 A/AA 자동 검사",
                "status": "pass",
                "source": "axe-core",
                "freshness": "current",
                "note": "위반 0건"
            }));
        }
    } else {
        checks.push(json!({
            "id": "axe-wcag",
            "name": "WCAG 2.0/2.1/2.2 A/AA 자동 검사",
            "status": "not-tested",
            "source": "axe-core",
            "freshness": "current",
            "note": "접근성 데이터가 제공되지 않았습니다."
        }));
    }

    // 2. Document horizontal overflow check
    let doc = snapshot.get("document").cloned().unwrap_or_else(|| json!({}));
    let vp_width = doc
        .get("viewportWidth")
        .and_then(|v| v.as_f64())
        .unwrap_or(1440.0);
    let vp_height = doc
        .get("viewportHeight")
        .and_then(|v| v.as_f64())
        .unwrap_or(900.0);
    let doc_width = doc.get("width").and_then(|v| v.as_f64()).unwrap_or(vp_width);
    let doc_height = doc
        .get("height")
        .and_then(|v| v.as_f64())
        .unwrap_or(vp_height);
    let scroll_x = doc.get("scrollX").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let scroll_y = doc.get("scrollY").and_then(|v| v.as_f64()).unwrap_or(0.0);

    let overflow = doc_width > vp_width + 1.0;
    checks.push(json!({
        "id": "document-overflow",
        "name": "문서 가로 넘침",
        "status": if overflow { "review" } else { "pass" },
        "source": "measurement",
        "freshness": "current"
    }));
    if overflow {
        findings.push(json!({
            "id": Uuid::new_v4().to_string(),
            "createdAt": &now,
            "ruleId": "document-overflow",
            "severity": "P1",
            "status": "review",
            "title": "문서에 가로 넘침이 있습니다",
            "selector": "html",
            "rect": { "x": 0.0, "y": 0.0, "width": vp_width, "height": 60.0 },
            "actual": format!("{doc_width}px 문서 / {vp_width}px 뷰포트"),
            "expected": "표·지도 등 2차원 콘텐츠의 예외와 핵심 영역 잘림을 확인",
            "suggestion": "넘침 원인을 확인하고 min-width: 0, overflow 또는 반응형 구성을 검토하세요.",
            "source": "measurement"
        }));
    }

    // 3. Small interactive targets -> REVIEW candidate (never automatic WCAG FAIL)
    let small_targets = snapshot
        .get("smallTargets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    checks.push(json!({
        "id": "target-size-review",
        "name": "24px 미만 타겟 후보",
        "status": if small_targets.is_empty() { "pass" } else { "review" },
        "source": "measurement",
        "freshness": "current",
        "note": "WCAG 간격·인라인·동등 기능 예외를 검토한 뒤 판정합니다."
    }));
    for target in small_targets.iter().take(100) {
        let rect = target.get("rect").cloned().unwrap_or_else(|| {
            json!({
                "x": target.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0),
                "y": target.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0),
                "width": target.get("width").and_then(|v| v.as_f64()).unwrap_or(0.0),
                "height": target.get("height").and_then(|v| v.as_f64()).unwrap_or(0.0)
            })
        });
        let w = rect.get("width").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let h = rect.get("height").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let selector = target
            .get("selector")
            .and_then(|s| s.as_str())
            .unwrap_or("");
        let label = target
            .get("name")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(selector);

        findings.push(json!({
            "id": Uuid::new_v4().to_string(),
            "createdAt": &now,
            "severity": "P2",
            "status": "review",
            "ruleId": "target-size-review",
            "title": format!("작은 클릭 영역 검토: {label}"),
            "selector": selector,
            "rect": rect,
            "actual": format!("{w} × {h}px"),
            "expected": "24 × 24px 또는 WCAG 2.5.8 예외 충족",
            "helpUrl": "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html",
            "suggestion": "실제 hit area와 인접 타겟 간격을 확인하세요. 크기만으로 WCAG 위반을 확정하지 않습니다.",
            "source": "measurement"
        }));
    }

    // 4. Server-side token evaluation (supports `inspect-dom.mjs` `{ id, matches: [...] }`
    //    and legacy flat `{ ruleId, actual }` observations; never trusts client pass flags)
    let measured_tokens = snapshot
        .get("tokens")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    for rule in &effective.tokens {
        let rule_id = rule.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let rule_name = rule
            .get("name")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(rule_id);
        let selector_rule = rule.get("selector").and_then(|v| v.as_str()).unwrap_or("");
        let prop = rule.get("property").and_then(|v| v.as_str()).unwrap_or("");
        let expected = rule.get("expected").and_then(|v| v.as_str()).unwrap_or("");
        let tolerance = rule
            .get("tolerance")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);

        let observed = measured_tokens.iter().find(|m| {
            m.get("id").and_then(|v| v.as_str()) == Some(rule_id)
                || m.get("ruleId").and_then(|v| v.as_str()) == Some(rule_id)
                || (rule_id.is_empty() && m.get("property").and_then(|v| v.as_str()) == Some(prop))
        });

        let mut evaluated_matches: Vec<Value> = Vec::new();
        let mut truncated = false;

        if let Some(obs) = observed {
            truncated = obs
                .get("truncated")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if let Some(raw_matches) = obs.get("matches").and_then(|v| v.as_array()) {
                for m in raw_matches.iter().take(100) {
                    let actual = m.get("actual").and_then(|v| v.as_str()).unwrap_or("").trim();
                    let pass = matches_expected(actual, expected, tolerance);
                    evaluated_matches.push(json!({
                        "selector": m.get("selector").and_then(|v| v.as_str()).unwrap_or(selector_rule),
                        "actual": actual,
                        "pass": pass,
                        "rect": m.get("rect").cloned().unwrap_or(Value::Null),
                        "instanceKey": m.get("instanceKey").cloned().unwrap_or(Value::Null)
                    }));
                }
            } else if let Some(actual) = obs.get("actual").and_then(|v| v.as_str()) {
                let pass = matches_expected(actual, expected, tolerance);
                evaluated_matches.push(json!({
                    "selector": obs.get("selector").and_then(|v| v.as_str()).unwrap_or(selector_rule),
                    "actual": actual.trim(),
                    "pass": pass,
                    "rect": obs.get("rect").cloned().unwrap_or(Value::Null),
                    "instanceKey": Value::Null
                }));
            }
        }

        let status = if evaluated_matches.is_empty() {
            "not-tested"
        } else if evaluated_matches
            .iter()
            .any(|m| !m.get("pass").and_then(|v| v.as_bool()).unwrap_or(false))
        {
            "fail"
        } else if truncated {
            "review"
        } else {
            "pass"
        };

        let reason = if evaluated_matches.is_empty() {
            observed
                .and_then(|o| o.get("reason").and_then(|v| v.as_str()))
                .unwrap_or("측정 근거가 없습니다.")
                .to_string()
        } else {
            format!("기준 {expected}, 허용 오차 {tolerance}px")
        };

        checks.push(json!({
            "id": rule_id,
            "name": rule_name,
            "status": status,
            "source": "project-policy",
            "freshness": "current",
            "note": &reason
        }));

        for m in &evaluated_matches {
            if !m.get("pass").and_then(|v| v.as_bool()).unwrap_or(false) {
                let sel = m.get("selector").and_then(|v| v.as_str()).unwrap_or(selector_rule);
                let actual = m.get("actual").and_then(|v| v.as_str()).unwrap_or("");
                findings.push(json!({
                    "id": Uuid::new_v4().to_string(),
                    "createdAt": &now,
                    "severity": "P2",
                    "status": "open",
                    "ruleId": rule_id,
                    "title": rule_name,
                    "selector": sel,
                    "rect": m.get("rect").cloned().unwrap_or(Value::Null),
                    "actual": format!("{prop}: {actual}"),
                    "expected": format!("{prop}: {expected} (±{tolerance}px)"),
                    "suggestion": format!("{sel} {{\n  {prop}: {expected};\n}}"),
                    "css": {
                        "selector": sel,
                        "property": prop,
                        "value": expected
                    },
                    "source": "project-policy"
                }));
            }
        }

        token_results.push(json!({
            "id": rule_id,
            "ruleId": rule_id,
            "name": rule_name,
            "selector": selector_rule,
            "property": prop,
            "expected": expected,
            "tolerance": tolerance,
            "status": status,
            "reason": if evaluated_matches.is_empty() { json!(&reason) } else { Value::Null },
            "truncated": truncated,
            "matches": evaluated_matches,
            "measurementSource": "collector-observed/server-evaluated"
        }));
    }

    // 5. Manual verification obligations (conservative verdict requires explicit review)
    for (id, name, note) in MANUAL_CHECKS {
        checks.push(json!({
            "id": id,
            "name": name,
            "status": "not-tested",
            "source": "manual",
            "freshness": "current",
            "note": note
        }));
    }

    let coverage = snapshot
        .get("coverage")
        .cloned()
        .unwrap_or_else(|| json!({ "iframes": 0, "shadowHosts": 0 }));
    let truncated_dom = snapshot
        .get("truncated")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let iframes = coverage.get("iframes").and_then(|v| v.as_u64()).unwrap_or(0);
    let shadow_hosts = coverage
        .get("shadowHosts")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    if truncated_dom || iframes > 0 || shadow_hosts > 0 {
        checks.push(json!({
            "id": "dom-coverage",
            "name": "DOM 분해 범위",
            "status": "review",
            "source": "measurement",
            "freshness": "current",
            "note": format!("최대 1200요소. iframe {iframes}개, Shadow DOM {shadow_hosts}개는 현재 분해에서 제외됩니다.")
        }));
    }

    let viewport = json!({
        "width": vp_width,
        "height": vp_height
    });
    let screenshot_bounds = json!({
        "x": scroll_x,
        "y": scroll_y,
        "width": vp_width,
        "height": vp_height
    });

    let mut run = json!({
        "id": run_id,
        "projectId": project.get("id"),
        "screenId": screen_id,
        "profileId": effective.profile_id,
        "profileMode": effective.profile_mode,
        "url": snapshot.get("url").and_then(|v| v.as_str()).unwrap_or(""),
        "title": snapshot.get("title").and_then(|v| v.as_str()).unwrap_or(""),
        "capturedAt": now,
        "source": source,
        "adapter": source,
        "viewport": viewport,
        "document": doc,
        "policyKey": compute_policy_key(project, profiles),
        "screenshot": screenshot_url,
        "screenshotUrl": screenshot_url,
        "screenshotBounds": screenshot_bounds,
        "captureTruncated": doc_height > vp_height,
        "coverage": coverage,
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

    if let Some(findings) = run.get("findings").and_then(|v| v.as_array()) {
        md.push_str(&format!("## 발견된 이슈 ({}건)\n\n", findings.len()));
        for (i, f) in findings.iter().enumerate() {
            let sev = f.get("severity").and_then(|v| v.as_str()).unwrap_or("P2");
            let title = f.get("title").and_then(|v| v.as_str()).unwrap_or("이슈");
            let sel = f.get("selector").and_then(|v| v.as_str()).unwrap_or("");
            let actual = f.get("actual").and_then(|v| v.as_str()).unwrap_or("");
            let expected = f.get("expected").and_then(|v| v.as_str()).unwrap_or("");
            let note = f
                .get("remediationNote")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| f.get("suggestion").and_then(|v| v.as_str()))
                .unwrap_or("");
            md.push_str(&format!("### {}. [{}] {}\n", i + 1, sev, title));
            if !sel.is_empty() {
                md.push_str(&format!("- **선택자**: `{sel}`\n"));
            }
            if !actual.is_empty() {
                md.push_str(&format!("- **실측값**: {actual}\n"));
            }
            if !expected.is_empty() {
                md.push_str(&format!("- **기준값**: {expected}\n"));
            }
            if !note.is_empty() {
                md.push_str(&format!("- **보정 지시**: {note}\n"));
            }
            md.push('\n');
        }
    }
    md
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_inspect_dom_token_matches_and_small_targets_server_side() {
        let project = json!({
            "id": "p1",
            "name": "Demo",
            "baseUrl": "http://localhost:3000",
            "profileMode": "standalone",
            "tokens": [{
                "id": "gap-rule",
                "name": "Toolbar gap",
                "selector": ".toolbar",
                "property": "gap",
                "expected": "16px",
                "tolerance": 0.5
            }]
        });
        let snapshot = json!({
            "url": "http://localhost:3000/dashboard",
            "title": "Dashboard",
            "document": {
                "width": 1440,
                "height": 1800,
                "viewportWidth": 1440,
                "viewportHeight": 900,
                "scrollX": 0,
                "scrollY": 120
            },
            "elements": [],
            "actions": [],
            "links": [],
            "tokens": [{
                "id": "gap-rule",
                "matches": [{
                    "selector": ".toolbar",
                    "actual": "10px",
                    "pass": true,
                    "rect": { "x": 10, "y": 20, "width": 200, "height": 40 }
                }]
            }],
            "smallTargets": [{
                "selector": "#tiny",
                "name": "Info",
                "rect": { "x": 5, "y": 6, "width": 18, "height": 18 }
            }],
            "coverage": { "iframes": 0, "shadowHosts": 0 }
        });
        let axe = json!({ "violations": [], "passes": [], "incomplete": [] });

        let run = evaluate_capture(
            &project,
            &[],
            "s1",
            &snapshot,
            &axe,
            "extension",
            "run-1",
            "audit-capture://localhost/run-1.png",
        );

        // Client claimed pass=true for 10px vs 16px, server must override to FAIL
        assert_eq!(run["verdict"], "FAIL");
        assert_eq!(run["screenshot"], "audit-capture://localhost/run-1.png");
        assert_eq!(run["screenshotBounds"]["y"], 120.0);
        assert_eq!(run["captureTruncated"], true);
        assert_eq!(run["tokenResults"][0]["id"], "gap-rule");
        assert_eq!(run["tokenResults"][0]["status"], "fail");
        assert_eq!(run["tokenResults"][0]["matches"][0]["pass"], false);

        let small_finding = run["findings"]
            .as_array()
            .unwrap()
            .iter()
            .find(|f| f["ruleId"] == "target-size-review")
            .expect("small target finding");
        assert_eq!(small_finding["actual"], "18 × 18px");
        assert_eq!(small_finding["rect"]["width"], 18);
    }
}
