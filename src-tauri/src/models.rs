use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleProfile {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub libraries: Vec<String>,
    #[serde(default)]
    pub tokens: Vec<Value>,
    #[serde(default)]
    pub pattern_rules: serde_json::Map<String, Value>,
    #[serde(default)]
    pub skill_path: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectivePolicy {
    pub profile_id: Option<String>,
    pub profile_name: Option<String>,
    pub profile_mode: String,
    pub tokens: Vec<Value>,
    pub pattern_rules: serde_json::Map<String, Value>,
    pub skill_path: Option<String>,
}

/// Conservative verdict semantics matching `src/store.mjs`:
/// Never treats unknown, stale, or untested items as PASS.
pub fn compute_verdict(checks: &[Value]) -> &'static str {
    let is_current = |item: &Value| {
        item.get("freshness")
            .and_then(|v| v.as_str())
            .map(|f| f == "current")
            .unwrap_or(true)
    };

    if checks
        .iter()
        .any(|item| is_current(item) && item.get("status").and_then(|s| s.as_str()) == Some("fail"))
    {
        return "FAIL";
    }

    if checks.is_empty()
        || checks.iter().any(|item| {
            !is_current(item)
                || !matches!(
                    item.get("status").and_then(|s| s.as_str()),
                    Some("pass") | Some("not-applicable")
                )
        })
    {
        return "REVIEW";
    }

    if checks
        .iter()
        .all(|item| item.get("status").and_then(|s| s.as_str()) == Some("not-applicable"))
    {
        return "NOT_APPLICABLE";
    }

    "PASS"
}

pub fn compute_run_verdict(run: &Value) -> &'static str {
    let mut combined: Vec<Value> = run
        .get("checks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    if let Some(findings) = run.get("findings").and_then(|v| v.as_array()) {
        for f in findings {
            let status = f.get("status").and_then(|s| s.as_str()).unwrap_or("open");
            if status != "resolved" {
                combined.push(json!({
                    "status": if status == "open" { "fail" } else { "review" }
                }));
            }
        }
    }

    compute_verdict(&combined)
}

/// Resolves 3-tier policy: Built-in -> Shared Profile (if inherit) -> Project Overrides.
pub fn resolve_effective_policy(project: &Value, profiles: &[RuleProfile]) -> EffectivePolicy {
    let mode = project
        .get("profileMode")
        .and_then(|v| v.as_str())
        .unwrap_or("standalone")
        .to_string();

    let linked_profile = if mode == "inherit" {
        project
            .get("profileId")
            .and_then(|v| v.as_str())
            .and_then(|pid| profiles.iter().find(|p| p.id == pid))
    } else {
        None
    };

    let mut tokens: Vec<Value> = linked_profile
        .map(|p| p.tokens.clone())
        .unwrap_or_default();

    if let Some(project_tokens) = project.get("tokens").and_then(|v| v.as_array()) {
        for pt in project_tokens {
            if let Some(id) = pt.get("id").and_then(|v| v.as_str()) {
                if let Some(pos) = tokens
                    .iter()
                    .position(|t| t.get("id").and_then(|v| v.as_str()) == Some(id))
                {
                    tokens[pos] = pt.clone();
                    continue;
                }
            }
            tokens.push(pt.clone());
        }
    }

    let mut pattern_rules = linked_profile
        .map(|p| p.pattern_rules.clone())
        .unwrap_or_default();

    if let Some(proj_rules) = project.get("patternRules").and_then(|v| v.as_object()) {
        for (k, v) in proj_rules {
            pattern_rules.insert(k.clone(), v.clone());
        }
    }

    let skill_path = project
        .get("skillPath")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .or_else(|| linked_profile.and_then(|p| p.skill_path.clone()));

    EffectivePolicy {
        profile_id: linked_profile.map(|p| p.id.clone()),
        profile_name: linked_profile.map(|p| p.name.clone()),
        profile_mode: mode,
        tokens,
        pattern_rules,
        skill_path,
    }
}

pub fn compute_policy_key(project: &Value, profiles: &[RuleProfile]) -> String {
    let effective = resolve_effective_policy(project, profiles);
    let payload = json!({
        "profileId": effective.profile_id,
        "tokens": effective.tokens,
        "patternRules": effective.pattern_rules,
        "skillId": project.get("skillId"),
    });
    let mut hasher = Sha256::new();
    hasher.update(payload.to_string().as_bytes());
    let digest = hasher.finalize();
    format!("{:x}", digest)[..16].to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn conservative_verdict_never_passes_untested_or_stale() {
        assert_eq!(compute_verdict(&[]), "REVIEW");
        assert_eq!(
            compute_verdict(&[json!({"status": "pass", "freshness": "stale"})]),
            "REVIEW"
        );
        assert_eq!(
            compute_verdict(&[
                json!({"status": "pass", "freshness": "current"}),
                json!({"status": "not-tested"})
            ]),
            "REVIEW"
        );
        assert_eq!(
            compute_verdict(&[
                json!({"status": "pass"}),
                json!({"status": "fail"})
            ]),
            "FAIL"
        );
        assert_eq!(
            compute_verdict(&[json!({"status": "not-applicable"})]),
            "NOT_APPLICABLE"
        );
        assert_eq!(
            compute_verdict(&[json!({"status": "pass"})]),
            "PASS"
        );
    }

    #[test]
    fn shared_profile_inherits_and_allows_project_overrides() {
        let profile = RuleProfile {
            id: "prof_lucian".into(),
            name: "Lucian Admin".into(),
            description: "Shared rules".into(),
            libraries: vec!["@lucian-seo/lucian-ui".into()],
            tokens: vec![
                json!({"id": "t1", "property": "fontSize", "expected": "14px"}),
                json!({"id": "t2", "property": "borderRadius", "expected": "4px"}),
            ],
            pattern_rules: serde_json::from_value(json!({
                "data-table": { "minRowHeight": 36 }
            }))
            .unwrap(),
            skill_path: Some("/skills/lucian".into()),
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
        };

        let inherited = json!({
            "id": "p1",
            "profileMode": "inherit",
            "profileId": "prof_lucian",
            "tokens": [{"id": "t2", "property": "borderRadius", "expected": "2px"}],
            "patternRules": { "login": { "require2fa": true } }
        });

        let resolved = resolve_effective_policy(&inherited, &[profile.clone()]);
        assert_eq!(resolved.profile_id.as_deref(), Some("prof_lucian"));
        assert_eq!(resolved.tokens.len(), 2);
        assert_eq!(resolved.tokens[1]["expected"], "2px");
        assert!(resolved.pattern_rules.contains_key("data-table"));
        assert!(resolved.pattern_rules.contains_key("login"));

        let standalone = json!({
            "id": "p2",
            "profileMode": "standalone",
            "profileId": "prof_lucian",
            "tokens": []
        });
        let standalone_resolved = resolve_effective_policy(&standalone, &[profile]);
        assert!(standalone_resolved.profile_id.is_none());
        assert!(standalone_resolved.tokens.is_empty());
        assert!(standalone_resolved.pattern_rules.is_empty());
    }
}
