pub mod audit;
pub mod bridge;
pub mod capture;
pub mod models;
pub mod store;

use crate::audit::{build_handoff_markdown, validate_http_url};
use crate::bridge::{normalize_screenshot_url, spawn_local_bridge};
use crate::capture::find_system_browser;
use crate::models::{compute_run_verdict, resolve_effective_policy, RuleProfile};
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
        let name = body
            .get("name")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "프로젝트 이름이 필요합니다.".to_string())?;
        let base_url = body
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "대상 URL이 필요합니다.".to_string())?;
        validate_http_url(base_url)?;

        let profile_mode = body
            .get("profileMode")
            .and_then(|v| v.as_str())
            .unwrap_or("standalone");
        let profile_id = if profile_mode == "inherit" {
            body.get("profileId").cloned().unwrap_or(Value::Null)
        } else {
            Value::Null
        };

        let project = json!({
            "id": Uuid::new_v4().to_string(),
            "name": name,
            "baseUrl": base_url,
            "rootDir": body.get("rootDir").and_then(|v| v.as_str()).unwrap_or(""),
            "profileMode": profile_mode,
            "profileId": profile_id,
            "skillId": body.get("skillId").cloned().unwrap_or(Value::Null),
            "tokens": body.get("tokens").cloned().unwrap_or_else(|| json!([])),
            "patternRules": body.get("patternRules").cloned().unwrap_or_else(|| json!({})),
            "libraries": [],
            "screens": [],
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
                for key in ["name", "baseUrl", "rootDir", "profileMode", "profileId", "skillId", "tokens", "patternRules"] {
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

        if method == "GET" && action == Some("handoff") {
            let proj = store
                .find_project(project_id)
                .ok_or_else(|| "프로젝트를 찾을 수 없습니다.".to_string())?;
            let latest_run = store
                .runs
                .iter()
                .rev()
                .find(|r| r.get("projectId").and_then(|v| v.as_str()) == Some(project_id))
                .ok_or_else(|| "검수 기록이 없습니다.".to_string())?;
            let markdown = build_handoff_markdown(proj, latest_run);
            return Ok(json!({ "markdown": markdown }));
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

        if method == "PATCH" && action == Some("findings") {
            let finding_id = parts.get(2).copied().unwrap_or("");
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
            let mut updated = run.clone();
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
            let path_res = tauri::async_runtime::block_on(async {
                let store = state.store.lock().await;
                store.capture_png_path(&filename)
            });

            match path_res.and_then(|p| std::fs::read(p).map_err(|e| e.to_string())) {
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
            let store = Store::open(dir).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            let shared_store = Arc::new(Mutex::new(store));

            spawn_local_bridge(shared_store.clone(), app.handle().clone());
            app.manage(AppState {
                store: shared_store,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![api_dispatch])
        .run(tauri::generate_context!())
        .expect("Audit Studio Tauri 실행 오류");
}
