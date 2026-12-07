pub mod audit;
pub mod bridge;
pub mod capture;
pub mod models;
pub mod sidecar;
pub mod store;

use crate::audit::{assert_same_origin, build_handoff_markdown, validate_http_url};
use crate::bridge::{normalize_screenshot_url, spawn_local_bridge};
use crate::capture::find_system_browser;
use crate::models::{compute_run_verdict, resolve_effective_policy, RuleProfile};
use crate::sidecar::NodeEngine;
use crate::store::Store;
use chrono::Utc;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{http, Manager, State};
use tokio::sync::Mutex;
use uuid::Uuid;

pub struct AppState {
    pub store: Arc<Mutex<Store>>,
    pub node_engine: Option<Arc<NodeEngine>>,
}

fn normalize_run_screenshot(run: &mut Value) {
    let Some(obj) = run.as_object_mut() else {
        return;
    };
    let raw = obj
        .get("screenshot")
        .and_then(|v| v.as_str())
        .or_else(|| obj.get("screenshotUrl").and_then(|v| v.as_str()))
        .map(String::from);
    if let Some(url) = raw {
        let normalized = normalize_screenshot_url(&url);
        obj.insert("screenshot".into(), json!(normalized));
        obj.insert("screenshotUrl".into(), json!(normalized));
    }
    if let Some(comp) = obj.get_mut("comparison").and_then(|v| v.as_object_mut()) {
        if let Some(prev) = comp.get("previousScreenshot").and_then(|v| v.as_str()).map(String::from) {
            comp.insert("previousScreenshot".into(), json!(normalize_screenshot_url(&prev)));
        }
    }
}

fn sync_screen_status(store: &mut Store, project_id: &str, run_id: &str, verdict: &str) {
    if let Some(proj) = store.find_project_mut(project_id) {
        if let Some(screens) = proj.get_mut("screens").and_then(|v| v.as_array_mut()) {
            if let Some(screen) = screens
                .iter_mut()
                .find(|s| s.get("lastRunId").and_then(|v| v.as_str()) == Some(run_id))
                .and_then(|s| s.as_object_mut())
            {
                screen.insert("status".into(), json!(verdict));
            }
        }
    }
}

fn build_project_handoff(
    store: &Store,
    project_id: &str,
    run_id: Option<&str>,
) -> Result<(String, Value), String> {
    let proj = store
        .find_project(project_id)
        .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
    let effective = resolve_effective_policy(proj, &store.profiles);

    let selected_runs: Vec<Value> = if let Some(target_run_id) = run_id {
        let run = store
            .find_run(target_run_id)
            .filter(|r| r.get("projectId").and_then(|v| v.as_str()) == Some(project_id))
            .ok_or_else(|| "선택한 검수 기록을 찾을 수 없습니다.".to_string())?;
        vec![run.clone()]
    } else {
        let last_ids: Vec<&str> = proj
            .get("screens")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|s| s.get("lastRunId").and_then(|v| v.as_str()))
                    .collect()
            })
            .unwrap_or_default();
        let mut runs: Vec<Value> = store
            .runs
            .iter()
            .filter(|r| {
                r.get("projectId").and_then(|v| v.as_str()) == Some(project_id)
                    && r.get("id")
                        .and_then(|v| v.as_str())
                        .map(|id| last_ids.contains(&id))
                        .unwrap_or(false)
            })
            .cloned()
            .collect();
        if runs.is_empty() {
            if let Some(latest) = store
                .runs
                .iter()
                .rev()
                .find(|r| r.get("projectId").and_then(|v| v.as_str()) == Some(project_id))
            {
                runs.push(latest.clone());
            }
        }
        runs
    };

    if selected_runs.is_empty() {
        return Err("검수 기록이 없습니다.".into());
    }

    let markdown = selected_runs
        .iter()
        .map(|run| build_handoff_markdown(proj, run))
        .collect::<Vec<_>>()
        .join("\n---\n\n");

    let bundle = json!({
        "format": "audit-studio-handoff/v1",
        "exportedAt": Utc::now().to_rfc3339(),
        "project": {
            "name": proj.get("name"),
            "baseUrl": proj.get("baseUrl"),
            "directory": proj.get("directory").or_else(|| proj.get("rootDir")),
            "profileMode": effective.profile_mode,
            "profileId": effective.profile_id,
            "profileName": effective.profile_name,
            "tokens": effective.tokens,
            "patternRules": effective.pattern_rules
        },
        "runs": selected_runs
    });

    Ok((markdown, bundle))
}

#[tauri::command]
async fn export_handoff_file(
    state: State<'_, AppState>,
    project_id: String,
    format: String,
    run_id: Option<String>,
    target_path: String,
) -> Result<Value, String> {
    if target_path.trim().is_empty() {
        return Err("저장 경로가 비어 있습니다.".into());
    }
    let payload = if let Some(engine) = state.node_engine.as_ref() {
        engine
            .fetch_handoff_raw(&project_id, &format, run_id.as_deref())
            .await?
    } else {
        let store = state.store.lock().await;
        let (markdown, bundle) = build_project_handoff(&store, &project_id, run_id.as_deref())?;
        if format == "json" {
            serde_json::to_string_pretty(&bundle)
                .map_err(|e| format!("JSON 직렬화 실패: {e}"))?
        } else {
            markdown
        }
    };
    std::fs::write(&target_path, payload.as_bytes())
        .map_err(|e| format!("파일 저장 실패: {e}"))?;
    Ok(json!({ "saved": true, "path": target_path }))
}

#[tauri::command]
async fn export_capture_png(
    state: State<'_, AppState>,
    run_id: String,
    target_path: String,
) -> Result<Value, String> {
    if target_path.trim().is_empty() {
        return Err("저장 경로가 비어 있습니다.".into());
    }
    let filename = format!("{run_id}.png");
    let src_path = {
        let store = state.store.lock().await;
        store.capture_png_path(&filename)?
    };
    let bytes = match std::fs::read(&src_path) {
        Ok(b) => b,
        Err(disk_err) => {
            if let Some(engine) = state.node_engine.as_ref() {
                engine.fetch_capture_png(&filename).await?
            } else {
                return Err(format!("캡처 이미지 읽기 실패: {disk_err}"));
            }
        }
    };
    std::fs::write(&target_path, &bytes).map_err(|e| format!("PNG 저장 실패: {e}"))?;
    Ok(json!({ "saved": true, "path": target_path }))
}

fn resolve_workspace_dir(app: &tauri::AppHandle) -> PathBuf {
    if let Ok(cwd) = std::env::current_dir() {
        let local = cwd.join(".audit-studio");
        if local.exists() || cwd.join("package.json").exists() {
            return local;
        }
        if let Some(parent) = cwd.parent() {
            if parent.join("package.json").exists() {
                return parent.join(".audit-studio");
            }
        }
    }
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join(".audit-studio")
}

#[tauri::command]
async fn api_dispatch(
    state: State<'_, AppState>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, String> {
    if let Some(engine) = state.node_engine.as_ref() {
        return engine.dispatch(&method, &path, body).await;
    }

    let mut store = state.store.lock().await;
    let body = body.unwrap_or_else(|| json!({}));
    let pathname = path.split('?').next().unwrap_or(&path);

    // GET /api/state
    if method == "GET" && pathname == "/api/state" {
        let runs_summary: Vec<Value> = store
            .runs
            .iter()
            .map(|r| {
                let mut obj = r.as_object().cloned().unwrap_or_default();
                let finding_count = obj
                    .get("findings")
                    .and_then(|v| v.as_array())
                    .map(|a| a.len())
                    .unwrap_or(0);
                let verdict = compute_run_verdict(r);
                obj.remove("elements");
                obj.remove("findings");
                obj.remove("checks");
                obj.remove("actions");
                obj.insert("findingCount".into(), json!(finding_count));
                obj.insert("verdict".into(), json!(verdict));
                Value::Object(obj)
            })
            .collect();

        let has_browser = find_system_browser().is_some();
        return Ok(json!({
            "runtime": "tauri",
            "engineMode": "rust-fallback",
            "token": store.token,
            "profiles": store.profiles,
            "projects": store.projects,
            "skills": store.skills,
            "runs": runs_summary,
            "adapters": [
                { "id": "extension", "label": "브라우저 확장 · 현재 화면 수집 (내장 브릿지)" },
                {
                    "id": "cdp",
                    "label": if has_browser {
                        "시스템 Chrome/Edge · CDP 자동 수집"
                    } else {
                        "시스템 Chrome/Edge 미탐지"
                    }
                }
            ],
            "patterns": [],
            "patternGroups": [],
            "templates": []
        }));
    }

    // Profiles CRUD: GET/POST /api/profiles, PATCH/DELETE /api/profiles/:id
    if method == "GET" && pathname == "/api/profiles" {
        return Ok(json!({ "profiles": store.profiles }));
    }

    if method == "POST" && pathname == "/api/profiles" {
        let name = body
            .get("name")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "프로필 이름이 필요합니다.".to_string())?;
        let now = Utc::now().to_rfc3339();
        let profile = RuleProfile {
            id: format!("prof_{}", &Uuid::new_v4().simple().to_string()[..10]),
            name: name.to_string(),
            description: body
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string(),
            libraries: body
                .get("libraries")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_default(),
            tokens: body
                .get("tokens")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default(),
            pattern_rules: body
                .get("patternRules")
                .and_then(|v| v.as_object())
                .cloned()
                .unwrap_or_default(),
            skill_path: body
                .get("skillPath")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from),
            created_at: now.clone(),
            updated_at: now,
        };
        store.profiles.push(profile.clone());
        store.save(None)?;
        return serde_json::to_value(profile).map_err(|e| e.to_string());
    }

    if let Some(rest) = pathname.strip_prefix("/api/profiles/") {
        let profile_id = rest.split('/').next().unwrap_or("");
        if method == "PATCH" {
            let profile = store
                .profiles
                .iter_mut()
                .find(|p| p.id == profile_id)
                .ok_or_else(|| "프로필을 찾을 수 없습니다.".to_string())?;
            if let Some(name) = body.get("name").and_then(|v| v.as_str()) {
                if !name.trim().is_empty() {
                    profile.name = name.trim().to_string();
                }
            }
            if let Some(desc) = body.get("description").and_then(|v| v.as_str()) {
                profile.description = desc.trim().to_string();
            }
            if let Some(libs) = body.get("libraries").and_then(|v| v.as_array()) {
                profile.libraries = libs
                    .iter()
                    .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                    .filter(|s| !s.is_empty())
                    .collect();
            }
            if let Some(tokens) = body.get("tokens").and_then(|v| v.as_array()) {
                profile.tokens = tokens.clone();
            }
            if let Some(rules) = body.get("patternRules").and_then(|v| v.as_object()) {
                profile.pattern_rules = rules.clone();
            }
            if let Some(skill) = body.get("skillPath").and_then(|v| v.as_str()) {
                profile.skill_path = if skill.trim().is_empty() {
                    None
                } else {
                    Some(skill.trim().to_string())
                };
            }
            profile.updated_at = Utc::now().to_rfc3339();
            let updated = profile.clone();
            store.save(None)?;
            return serde_json::to_value(updated).map_err(|e| e.to_string());
        }

        if method == "DELETE" {
            let before = store.profiles.len();
            store.profiles.retain(|p| p.id != profile_id);
            if store.profiles.len() == before {
                return Err("프로필을 찾을 수 없습니다.".into());
            }
            for proj in &mut store.projects {
                if proj.get("profileId").and_then(|v| v.as_str()) == Some(profile_id) {
                    if let Some(obj) = proj.as_object_mut() {
                        obj.insert("profileMode".into(), json!("standalone"));
                        obj.insert("profileId".into(), Value::Null);
                    }
                }
            }
            store.save(None)?;
            return Ok(json!({ "deleted": profile_id }));
        }
    }

    // Projects CRUD
    if method == "POST" && pathname == "/api/projects" {
        let base_url = body
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "대상 URL이 필요합니다.".to_string())?;
        let parsed_url = validate_http_url(base_url)?;
        let default_name = parsed_url.host_str().unwrap_or("프로젝트").to_string();
        let name = body
            .get("name")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or(default_name);

        let directory = body
            .get("directory")
            .and_then(|v| v.as_str())
            .or_else(|| body.get("rootDir").and_then(|v| v.as_str()))
            .unwrap_or("")
            .trim()
            .to_string();

        let profile_mode = body
            .get("profileMode")
            .and_then(|v| v.as_str())
            .unwrap_or("standalone");
        let profile_id = if profile_mode == "inherit" {
            body.get("profileId").cloned().unwrap_or(Value::Null)
        } else {
            Value::Null
        };

        let initial_screen = json!({
            "id": Uuid::new_v4().to_string(),
            "name": "시작 화면",
            "url": parsed_url.as_str(),
            "stateLabel": "",
            "patternId": "",
            "steps": [],
            "status": "not-tested",
            "lastRunId": Value::Null
        });

        let project = json!({
            "id": Uuid::new_v4().to_string(),
            "name": name,
            "baseUrl": parsed_url.as_str(),
            "directory": &directory,
            "rootDir": &directory,
            "profileMode": profile_mode,
            "profileId": profile_id,
            "skillId": body.get("skillId").cloned().unwrap_or(Value::Null),
            "skillIds": [],
            "tokens": body.get("tokens").cloned().unwrap_or_else(|| json!([])),
            "patternRules": body.get("patternRules").cloned().unwrap_or_else(|| json!({})),
            "patternOverrides": {},
            "libraries": [],
            "screens": [initial_screen],
            "navigation": [],
            "connectedAt": Value::Null,
            "createdAt": Utc::now().to_rfc3339()
        });
        store.projects.push(project.clone());
        store.save(None)?;
        return Ok(project);
    }

    if let Some(rest) = pathname.strip_prefix("/api/projects/") {
        let parts: Vec<&str> = rest.split('/').collect();
        let project_id = parts[0];
        let action = parts.get(1).copied();

        if method == "DELETE" && action.is_none() {
            let before = store.projects.len();
            store
                .projects
                .retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(project_id));
            if store.projects.len() == before {
                return Err("프로젝트를 찾을 수 없습니다.".into());
            }
            store
                .runs
                .retain(|r| r.get("projectId").and_then(|v| v.as_str()) != Some(project_id));
            store.save(None)?;
            return Ok(json!({ "deleted": project_id }));
        }

        if method == "PATCH" && action.is_none() {
            let proj = store
                .find_project_mut(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
            if let Some(obj) = proj.as_object_mut() {
                for key in ["name", "baseUrl", "directory", "rootDir", "profileMode", "profileId", "skillId", "skillIds", "tokens", "patternRules"] {
                    if let Some(val) = body.get(key) {
                        obj.insert(key.into(), val.clone());
                    }
                }
            }
            let updated = proj.clone();
            store.save(None)?;
            return Ok(updated);
        }

        if method == "GET" && action == Some("effective-policy") {
            let proj = store
                .find_project(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
            let policy = resolve_effective_policy(proj, &store.profiles);
            return serde_json::to_value(policy).map_err(|e| e.to_string());
        }

        if method == "POST" && action == Some("screens") {
            let base_url = store
                .find_project(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?
                .get("baseUrl")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let raw_url = body
                .get("url")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "화면 URL이 필요합니다.".to_string())?;
            let resolved_url = if raw_url.starts_with("http://") || raw_url.starts_with("https://") {
                raw_url.to_string()
            } else {
                let base = validate_http_url(&base_url)?;
                base.join(raw_url)
                    .map_err(|_| "유효한 URL 형식이 아닙니다.".to_string())?
                    .to_string()
            };
            assert_same_origin(&resolved_url, &base_url)?;
            let state_label = body
                .get("stateLabel")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let name = body
                .get("name")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(&resolved_url)
                .to_string();
            let steps = body
                .get("steps")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();

            let screen = json!({
                "id": Uuid::new_v4().to_string(),
                "name": name,
                "url": resolved_url,
                "stateLabel": state_label,
                "patternId": body.get("patternId").and_then(|v| v.as_str()).unwrap_or(""),
                "steps": steps,
                "status": "not-tested",
                "lastRunId": Value::Null
            });
            let proj = store
                .find_project_mut(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
            let screens = proj
                .as_object_mut()
                .unwrap()
                .entry("screens")
                .or_insert_with(|| json!([]))
                .as_array_mut()
                .unwrap();
            screens.push(screen.clone());
            store.save(None)?;
            return Ok(screen);
        }

        if method == "PATCH" && action == Some("screens") {
            let screen_id = parts.get(2).copied().unwrap_or("");
            let proj = store
                .find_project_mut(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
            let screen_val = proj
                .get_mut("screens")
                .and_then(|v| v.as_array_mut())
                .and_then(|arr| {
                    arr.iter_mut()
                        .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(screen_id))
                })
                .ok_or_else(|| "화면을 찾을 수 없습니다.".to_string())?;
            if let Some(obj) = screen_val.as_object_mut() {
                if let Some(pat) = body.get("patternId").and_then(|v| v.as_str()) {
                    obj.insert("patternId".into(), json!(pat));
                }
                if let Some(name) = body.get("name").and_then(|v| v.as_str()) {
                    if !name.trim().is_empty() {
                        obj.insert("name".into(), json!(name.trim()));
                    }
                }
            }
            let updated = screen_val.clone();
            store.save(None)?;
            return Ok(updated);
        }

        if method == "GET" && action == Some("handoff") {
            let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");
            let run_id_param = query
                .split('&')
                .find_map(|kv| kv.strip_prefix("runId="))
                .filter(|s| !s.is_empty());
            let (markdown, bundle) = build_project_handoff(&store, project_id, run_id_param)?;
            return Ok(json!({ "markdown": markdown, "bundle": bundle }));
        }
    }

    // Runs GET / PATCH
    if let Some(rest) = pathname.strip_prefix("/api/runs/") {
        let parts: Vec<&str> = rest.split('/').collect();
        let run_id = parts[0];
        let action = parts.get(1).copied();

        if method == "GET" && action.is_none() {
            let mut run = store
                .find_run(run_id)
                .ok_or_else(|| "검수 기록을 찾을 수 없습니다.".to_string())?
                .clone();
            normalize_run_screenshot(&mut run);
            return Ok(run);
        }

        if method == "PATCH" && action == Some("review") {
            let check_id = body
                .get("checkId")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let status = body
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let note = body
                .get("note")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .unwrap_or("");
            if check_id.is_empty()
                || !matches!(status, "pass" | "fail" | "not-applicable" | "not-tested")
                || note.is_empty()
            {
                return Err("수동 체크 항목과 판정 근거를 입력하세요.".into());
            }
            let project_id_for_run: String;
            let next_verdict: String;
            let mut updated: Value;
            {
                let run = store
                    .find_run_mut(run_id)
                    .ok_or_else(|| "검수 기록을 찾을 수 없습니다.".to_string())?;
                let check = run
                    .get_mut("checks")
                    .and_then(|v| v.as_array_mut())
                    .and_then(|arr| {
                        arr.iter_mut().find(|c| {
                            c.get("id").and_then(|v| v.as_str()) == Some(check_id)
                                && c.get("source").and_then(|v| v.as_str()) == Some("manual")
                        })
                    })
                    .ok_or_else(|| "수동 체크 항목을 찾을 수 없습니다.".to_string())?;
                if let Some(obj) = check.as_object_mut() {
                    obj.insert("status".into(), json!(status));
                    obj.insert("note".into(), json!(note));
                    obj.insert("reviewedAt".into(), json!(Utc::now().to_rfc3339()));
                }
                let verdict = compute_run_verdict(run);
                run["verdict"] = json!(verdict);
                next_verdict = verdict.to_string();
                project_id_for_run = run
                    .get("projectId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                updated = run.clone();
            }
            sync_screen_status(&mut store, &project_id_for_run, run_id, &next_verdict);
            store.save(Some(run_id))?;
            normalize_run_screenshot(&mut updated);
            return Ok(updated);
        }

        if method == "POST" && action == Some("pins") {
            let element_id = body
                .get("elementId")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let severity = body
                .get("severity")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let note = body
                .get("note")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .unwrap_or("");
            if element_id.is_empty()
                || !matches!(severity, "P0" | "P1" | "P2")
                || note.is_empty()
            {
                return Err("요소·심각도·검수 의견을 입력하세요.".into());
            }
            let title = body
                .get("title")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("수동 검수 의견")
                .to_string();
            let project_id_for_run: String;
            let next_verdict: String;
            let mut updated: Value;
            {
                let run = store
                    .find_run_mut(run_id)
                    .ok_or_else(|| "검수 기록을 찾을 수 없습니다.".to_string())?;
                let (selector, rect) = run
                    .get("elements")
                    .and_then(|v| v.as_array())
                    .and_then(|arr| {
                        arr.iter()
                            .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(element_id))
                    })
                    .map(|el| {
                        (
                            el.get("selector")
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .to_string(),
                            el.get("rect").cloned().unwrap_or(Value::Null),
                        )
                    })
                    .ok_or_else(|| "대상 요소를 찾을 수 없습니다.".to_string())?;
                if let Some(findings) = run.get_mut("findings").and_then(|v| v.as_array_mut()) {
                    findings.push(json!({
                        "id": Uuid::new_v4().to_string(),
                        "createdAt": Utc::now().to_rfc3339(),
                        "ruleId": "manual-pin",
                        "source": "manual",
                        "status": "review",
                        "severity": severity,
                        "title": title,
                        "selector": selector,
                        "rect": rect,
                        "actual": note,
                        "expected": "등록된 검수 스킬과 프로젝트 기준에 따라 검토",
                        "suggestion": note
                    }));
                }
                let verdict = compute_run_verdict(run);
                run["verdict"] = json!(verdict);
                next_verdict = verdict.to_string();
                project_id_for_run = run
                    .get("projectId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                updated = run.clone();
            }
            sync_screen_status(&mut store, &project_id_for_run, run_id, &next_verdict);
            store.save(Some(run_id))?;
            normalize_run_screenshot(&mut updated);
            return Ok(updated);
        }

        if method == "PATCH" && action == Some("findings") {
            let finding_id = parts.get(2).copied().unwrap_or("");
            let project_id_for_run: String;
            let next_verdict: String;
            let mut updated: Value;
            {
                let run = store
                    .find_run_mut(run_id)
                    .ok_or_else(|| "검수 기록을 찾을 수 없습니다.".to_string())?;
                if let Some(findings) = run.get_mut("findings").and_then(|v| v.as_array_mut()) {
                    if let Some(f) = findings
                        .iter_mut()
                        .find(|item| item.get("id").and_then(|v| v.as_str()) == Some(finding_id))
                    {
                        if let Some(obj) = f.as_object_mut() {
                            if let Some(note) = body.get("remediationNote") {
                                obj.insert("remediationNote".into(), note.clone());
                            }
                            if let Some(status) = body.get("status") {
                                obj.insert("status".into(), status.clone());
                            }
                        }
                    }
                }
                let verdict = compute_run_verdict(run);
                run["verdict"] = json!(verdict);
                next_verdict = verdict.to_string();
                project_id_for_run = run
                    .get("projectId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                updated = run.clone();
            }
            sync_screen_status(&mut store, &project_id_for_run, run_id, &next_verdict);
            store.save(Some(run_id))?;
            normalize_run_screenshot(&mut updated);
            return Ok(updated);
        }
    }

    Err(format!("지원하지 않는 IPC 경로입니다: {method} {pathname}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("audit-capture", |ctx, request| {
            let app = ctx.app_handle();
            let filename = request
                .uri()
                .path()
                .trim_start_matches('/')
                .to_string();
            let state = app.state::<AppState>();
            let bytes_res: Result<Vec<u8>, String> = tauri::async_runtime::block_on(async {
                let path = {
                    let store = state.store.lock().await;
                    store.capture_png_path(&filename)?
                };
                match std::fs::read(&path) {
                    Ok(bytes) => Ok(bytes),
                    Err(disk_err) => {
                        if let Some(engine) = state.node_engine.as_ref() {
                            engine.fetch_capture_png(&filename).await
                        } else {
                            Err(disk_err.to_string())
                        }
                    }
                }
            });

            match bytes_res {
                Ok(bytes) => http::Response::builder()
                    .status(200)
                    .header("Content-Type", "image/png")
                    .header("Cache-Control", "no-store")
                    .header("Access-Control-Allow-Origin", "*")
                    .body(bytes)
                    .unwrap(),
                Err(_) => http::Response::builder()
                    .status(404)
                    .body(Vec::new())
                    .unwrap(),
            }
        })
        .setup(|app| {
            let dir = resolve_workspace_dir(app.handle());
            let store =
                Store::open(dir.clone()).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            let shared_store = Arc::new(Mutex::new(store));

            let node_engine = match tauri::async_runtime::block_on(NodeEngine::start_or_attach(
                app.handle(),
                &dir,
            )) {
                Ok(engine) => Some(Arc::new(engine)),
                Err(_) => {
                    spawn_local_bridge(shared_store.clone(), app.handle().clone());
                    None
                }
            };

            app.manage(AppState {
                store: shared_store,
                node_engine,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            api_dispatch,
            export_handoff_file,
            export_capture_png
        ])
        .build(tauri::generate_context!())
        .expect("Audit Studio Tauri 초기화 오류")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(state) = app_handle.try_state::<AppState>() {
                    if let Some(engine) = state.node_engine.as_ref() {
                        engine.shutdown();
                    }
                }
            }
        });
}
