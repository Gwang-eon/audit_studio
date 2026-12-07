use crate::audit::{assert_same_origin, evaluate_capture};
use crate::models::{compute_policy_key, resolve_effective_policy};
use crate::store::Store;
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::IntoResponse;
use axum::routing::{get, post};
use axum::{Json, Router};
use base64::Engine;
use chrono::Utc;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tower_http::cors::CorsLayer;
use uuid::Uuid;

#[derive(Clone)]
pub struct BridgeState {
    pub store: Arc<Mutex<Store>>,
    pub app: AppHandle,
}

/// Builds the platform-appropriate custom URI scheme URL for a captured PNG.
/// Windows WebView2 serves custom protocols at `http://<scheme>.localhost/`,
/// while macOS/Linux WebViews serve them at `<scheme>://localhost/`.
pub fn capture_screenshot_url(run_id: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("http://audit-capture.localhost/{run_id}.png")
    } else {
        format!("audit-capture://localhost/{run_id}.png")
    }
}

/// Normalizes a stored screenshot reference (from Node `/captures/`, macOS `audit-capture://`,
/// or Windows `http://audit-capture.localhost/`) to the current platform's Tauri protocol URL.
pub fn normalize_screenshot_url(raw: &str) -> String {
    let filename = raw
        .strip_prefix("audit-capture://localhost/")
        .or_else(|| raw.strip_prefix("http://audit-capture.localhost/"))
        .or_else(|| raw.strip_prefix("https://audit-capture.localhost/"))
        .or_else(|| raw.strip_prefix("/captures/"));

    if let Some(name) = filename {
        if name.ends_with(".png")
            && !name.contains('/')
            && !name.contains('\\')
            && !name.contains("..")
        {
            return if cfg!(target_os = "windows") {
                format!("http://audit-capture.localhost/{name}")
            } else {
                format!("audit-capture://localhost/{name}")
            };
        }
    }

    raw.to_string()
}

fn check_bearer(headers: &HeaderMap, expected_token: &str) -> Result<(), (StatusCode, Json<Value>)> {
    let auth = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if auth == format!("Bearer {expected_token}") {
        Ok(())
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "연결 키가 필요합니다." })),
        ))
    }
}

async fn list_bridge_projects(
    State(state): State<BridgeState>,
    headers: HeaderMap,
) -> impl IntoResponse {
    let store = state.store.lock().await;
    if let Err(err) = check_bearer(&headers, &store.token) {
        return err.into_response();
    }
    let list: Vec<Value> = store
        .projects
        .iter()
        .map(|p| {
            let effective = resolve_effective_policy(p, &store.profiles);
            json!({
                "id": p.get("id"),
                "name": p.get("name"),
                "baseUrl": p.get("baseUrl"),
                "tokens": effective.tokens,
                "policyKey": compute_policy_key(p, &store.profiles)
            })
        })
        .collect();
    (StatusCode::OK, Json(json!({ "projects": list }))).into_response()
}

async fn receive_bridge_capture(
    State(state): State<BridgeState>,
    headers: HeaderMap,
    Json(input): Json<Value>,
) -> impl IntoResponse {
    let mut store = state.store.lock().await;
    if let Err(err) = check_bearer(&headers, &store.token) {
        return err.into_response();
    }

    let project_id = match input.get("projectId").and_then(|v| v.as_str()) {
        Some(id) => id.to_string(),
        None => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "projectId가 필요합니다." })),
            )
                .into_response();
        }
    };

    let project_clone = match store.find_project(&project_id) {
        Some(p) => p.clone(),
        None => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "프로젝트를 찾을 수 없습니다." })),
            )
                .into_response();
        }
    };

    let expected_key = compute_policy_key(&project_clone, &store.profiles);
    if input.get("policyKey").and_then(|v| v.as_str()) != Some(expected_key.as_str()) {
        return (
            StatusCode::CONFLICT,
            Json(json!({
                "error": "검수 기준이 변경되었습니다. 확장에서 프로젝트를 다시 불러온 뒤 수집하세요."
            })),
        )
            .into_response();
    }

    let snapshot = match input.get("snapshot") {
        Some(s) if s.is_object() => s,
        _ => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "화면 수집 데이터가 올바르지 않습니다." })),
            )
                .into_response();
        }
    };

    let snap_url = snapshot.get("url").and_then(|v| v.as_str()).unwrap_or("");
    let base_url = project_clone
        .get("baseUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if let Err(msg) = assert_same_origin(snap_url, base_url) {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": msg }))).into_response();
    }

    let raw_b64 = input
        .get("screenshot")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim_start_matches("data:image/png;base64,");
    let png_bytes = match base64::engine::general_purpose::STANDARD.decode(raw_b64) {
        Ok(bytes) => bytes,
        Err(_) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "유효한 PNG 스크린샷이 필요합니다." })),
            )
                .into_response();
        }
    };

    let run_id = Uuid::new_v4().to_string();
    if let Err(msg) = store.save_capture_png(&run_id, &png_bytes) {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": msg }))).into_response();
    }

    // Ensure screen entry exists on project (matching url + stateLabel)
    let state_label = input
        .get("stateLabel")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let screen_id = {
        let proj = store.find_project_mut(&project_id).unwrap();
        let screens = proj
            .as_object_mut()
            .unwrap()
            .entry("screens")
            .or_insert_with(|| json!([]))
            .as_array_mut()
            .unwrap();

        if let Some(existing) = screens.iter().find(|s| {
            s.get("url").and_then(|v| v.as_str()) == Some(snap_url)
                && s.get("stateLabel").and_then(|v| v.as_str()).unwrap_or("") == state_label
        }) {
            existing
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string()
        } else {
            let new_id = Uuid::new_v4().to_string();
            let name = input
                .get("name")
                .and_then(|v| v.as_str())
                .or_else(|| snapshot.get("title").and_then(|v| v.as_str()))
                .unwrap_or(snap_url);
            screens.push(json!({
                "id": new_id,
                "url": snap_url,
                "name": name,
                "stateLabel": state_label,
                "patternId": "",
                "steps": [],
                "status": "not-tested",
                "lastRunId": Value::Null
            }));
            new_id
        }
    };

    let axe = input
        .get("axe")
        .cloned()
        .unwrap_or_else(|| json!({ "error": "접근성 검사 결과 없음" }));
    let screenshot_url = capture_screenshot_url(&run_id);
    let run = evaluate_capture(
        &project_clone,
        &store.profiles,
        &screen_id,
        snapshot,
        &axe,
        "extension",
        &run_id,
        &screenshot_url,
    );
    let verdict = run
        .get("verdict")
        .and_then(|v| v.as_str())
        .unwrap_or("REVIEW")
        .to_string();

    store.runs.push(run);
    if let Some(proj) = store.find_project_mut(&project_id) {
        if let Some(obj) = proj.as_object_mut() {
            obj.insert("connectedAt".into(), json!(Utc::now().to_rfc3339()));
            obj.insert("lastAdapter".into(), json!("extension"));
            if let Some(screens) = obj.get_mut("screens").and_then(|v| v.as_array_mut()) {
                if let Some(screen_obj) = screens
                    .iter_mut()
                    .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(screen_id.as_str()))
                    .and_then(|s| s.as_object_mut())
                {
                    screen_obj.insert("lastRunId".into(), json!(run_id));
                    screen_obj.insert("status".into(), json!(verdict));
                }
            }
        }
    }
    if let Err(msg) = store.save(Some(&run_id)) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": msg })),
        )
            .into_response();
    }

    let _ = state.app.emit(
        "capture-received",
        json!({ "id": run_id, "projectId": project_id, "screenId": screen_id, "verdict": verdict }),
    );

    (
        StatusCode::OK,
        Json(json!({ "id": run_id, "verdict": verdict, "screenId": screen_id })),
    )
        .into_response()
}

/// Starts the local-only `127.0.0.1:4318` bridge for the Chrome/Edge extension.
pub fn spawn_local_bridge(store: Arc<Mutex<Store>>, app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let cors = CorsLayer::new()
            .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
            .allow_headers([
                axum::http::header::CONTENT_TYPE,
                axum::http::header::AUTHORIZATION,
            ])
            .allow_origin(tower_http::cors::AllowOrigin::predicate(
                |origin: &HeaderValue, _| {
                    origin
                        .to_str()
                        .map(|s| s.starts_with("chrome-extension://") || s.starts_with("edge-extension://"))
                        .unwrap_or(false)
                },
            ));

        let router = Router::new()
            .route("/api/bridge/projects", get(list_bridge_projects))
            .route("/api/bridge/capture", post(receive_bridge_capture))
            .layer(cors)
            .with_state(BridgeState { store, app });

        let addr = SocketAddr::from(([127, 0, 0, 1], 4318));
        if let Ok(listener) = tokio::net::TcpListener::bind(addr).await {
            let _ = axum::serve(listener, router).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_cross_platform_capture_urls() {
        let expected = capture_screenshot_url("run-123");
        assert_eq!(normalize_screenshot_url("/captures/run-123.png"), expected);
        assert_eq!(
            normalize_screenshot_url("audit-capture://localhost/run-123.png"),
            expected
        );
        assert_eq!(
            normalize_screenshot_url("http://audit-capture.localhost/run-123.png"),
            expected
        );
        // Rejects path traversal attempts without rewriting them into protocol URLs.
        assert_eq!(
            normalize_screenshot_url("/captures/../secret.png"),
            "/captures/../secret.png"
        );
    }
}
