use crate::bridge::normalize_screenshot_url;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex as StdMutex;
use std::time::Duration;
use tauri::Manager;
use tokio::sync::Mutex as AsyncMutex;

pub const DEFAULT_PORT: u16 = 4318;
pub const MIN_NODE_MAJOR: u32 = 22;

pub struct NodeEngine {
    pub base_url: String,
    client: reqwest::Client,
    token: AsyncMutex<Option<String>>,
    child: StdMutex<Option<Child>>,
}

pub fn parse_node_major(version_output: &str) -> Option<u32> {
    let trimmed = version_output.trim().trim_start_matches('v');
    trimmed.split('.').next()?.parse::<u32>().ok()
}

fn configure_hidden_command(cmd: &mut Command) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = cmd;
    }
}

fn is_supported_node(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    let mut cmd = Command::new(path);
    cmd.arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    configure_hidden_command(&mut cmd);

    let Ok(output) = cmd.output() else {
        return false;
    };
    if !output.status.success() {
        return false;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    parse_node_major(&text)
        .map(|major| major >= MIN_NODE_MAJOR)
        .unwrap_or(false)
}

fn collect_nvm_node_candidates(base_dir: &Path, bin_subpath: &[&str]) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(base_dir) else {
        return Vec::new();
    };
    let mut dirs: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| p.is_dir())
        .collect();
    // Sort descending so newer Node versions (e.g. v22.x) are checked before older ones.
    dirs.sort_by(|a, b| b.file_name().cmp(&a.file_name()));
    dirs.into_iter()
        .map(|mut p| {
            for part in bin_subpath {
                p.push(part);
            }
            p
        })
        .collect()
}

/// Locates a Node.js >= 22 binary across PATH and common macOS/Windows/Linux install paths.
pub fn find_node_binary() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("AUDIT_STUDIO_NODE_BIN") {
        let p = PathBuf::from(explicit.trim());
        if is_supported_node(&p) {
            return Some(p);
        }
    }

    let mut candidates: Vec<PathBuf> = Vec::new();
    let exe_name = if cfg!(target_os = "windows") {
        "node.exe"
    } else {
        "node"
    };

    if let Some(path_env) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_env) {
            candidates.push(dir.join(exe_name));
        }
    }

    if cfg!(target_os = "windows") {
        candidates.push(PathBuf::from(r"C:\Program Files\nodejs\node.exe"));
        candidates.push(PathBuf::from(r"C:\Program Files (x86)\nodejs\node.exe"));
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(local_app_data);
            candidates.push(base.join(r"Programs\nodejs\node.exe"));
            candidates.extend(collect_nvm_node_candidates(&base.join("nvm"), &["node.exe"]));
        }
        if let Ok(app_data) = std::env::var("APPDATA") {
            let base = PathBuf::from(app_data);
            candidates.extend(collect_nvm_node_candidates(&base.join("nvm"), &["node.exe"]));
        }
        if let Ok(profile) = std::env::var("USERPROFILE") {
            let base = PathBuf::from(profile);
            candidates.push(base.join(r".volta\bin\node.exe"));
            candidates.push(base.join(r"scoop\apps\nodejs\current\node.exe"));
        }
    } else {
        candidates.push(PathBuf::from("/opt/homebrew/bin/node"));
        candidates.push(PathBuf::from("/usr/local/bin/node"));
        candidates.push(PathBuf::from("/usr/bin/node"));
        if let Ok(home) = std::env::var("HOME") {
            let base = PathBuf::from(home);
            candidates.push(base.join(".volta/bin/node"));
            candidates.push(base.join(".fnm/aliases/default/bin/node"));
            candidates.push(base.join(".asdf/shims/node"));
            candidates.extend(collect_nvm_node_candidates(
                &base.join(".nvm/versions/node"),
                &["bin", "node"],
            ));
        }
    }

    candidates.into_iter().find(|p| is_supported_node(p))
}

/// Locates `src/server.mjs` from bundled Tauri resources or local dev workspace.
pub fn find_backend_entry(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("backend").join("src").join("server.mjs"));
        candidates.push(res_dir.join("backend-dist").join("src").join("server.mjs"));
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("src").join("server.mjs"));
        candidates.push(cwd.join("backend-dist").join("src").join("server.mjs"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("src").join("server.mjs"));
        }
    }
    candidates.into_iter().find(|p| p.is_file())
}

fn normalize_run_value(val: &mut Value) {
    let Some(obj) = val.as_object_mut() else {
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

impl NodeEngine {
    async fn probe_token(client: &reqwest::Client, base_url: &str) -> Option<String> {
        let resp = client
            .get(format!("{base_url}/api/state"))
            .timeout(Duration::from_millis(800))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let val: Value = resp.json().await.ok()?;
        val.get("token")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(String::from)
    }

    pub async fn start_or_attach(
        app: &tauri::AppHandle,
        data_dir: &Path,
    ) -> Result<Self, String> {
        let base_url = format!("http://127.0.0.1:{DEFAULT_PORT}");
        let client = reqwest::Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|e| format!("HTTP 클라이언트 초기화 실패: {e}"))?;

        // Reuse an already-running local Audit Studio Node server if present.
        if let Some(token) = Self::probe_token(&client, &base_url).await {
            return Ok(Self {
                base_url,
                client,
                token: AsyncMutex::new(Some(token)),
                child: StdMutex::new(None),
            });
        }

        let node_bin = find_node_binary()
            .ok_or_else(|| "Node.js 22 이상 실행 파일을 찾지 못했습니다.".to_string())?;
        let entry = find_backend_entry(app)
            .ok_or_else(|| "내장 Node 백엔드(src/server.mjs)를 찾지 못했습니다.".to_string())?;

        let mut cmd = Command::new(&node_bin);
        cmd.arg(&entry)
            .env("PORT", DEFAULT_PORT.to_string())
            .env("AUDIT_STUDIO_DATA", data_dir)
            .env("AUDIT_STUDIO_PROFILE", "local")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        configure_hidden_command(&mut cmd);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Node 백엔드 실행 실패: {e}"))?;

        for _ in 0..40 {
            if let Ok(Some(status)) = child.try_wait() {
                return Err(format!("Node 백엔드가 조기 종료되었습니다 ({status})."));
            }
            if let Some(token) = Self::probe_token(&client, &base_url).await {
                return Ok(Self {
                    base_url,
                    client,
                    token: AsyncMutex::new(Some(token)),
                    child: StdMutex::new(Some(child)),
                });
            }
            tokio::time::sleep(Duration::from_millis(150)).await;
        }

        let _ = child.kill();
        let _ = child.wait();
        Err("Node 백엔드 응답 대기 시간이 초과되었습니다.".into())
    }

    async fn ensure_token(&self) -> Result<String, String> {
        {
            let guard = self.token.lock().await;
            if let Some(t) = guard.as_ref() {
                return Ok(t.clone());
            }
        }
        let fetched = Self::probe_token(&self.client, &self.base_url)
            .await
            .ok_or_else(|| "로컬 백엔드 인증 토큰을 가져오지 못했습니다.".to_string())?;
        let mut guard = self.token.lock().await;
        *guard = Some(fetched.clone());
        Ok(fetched)
    }

    pub async fn dispatch(
        &self,
        method: &str,
        path: &str,
        body: Option<Value>,
    ) -> Result<Value, String> {
        let http_method = reqwest::Method::from_bytes(method.as_bytes())
            .map_err(|_| format!("지원하지 않는 HTTP 메서드입니다: {method}"))?;
        let url = format!("{}{}", self.base_url, path);
        let mut req = self.client.request(http_method.clone(), &url);

        if http_method != reqwest::Method::GET {
            let token = self.ensure_token().await?;
            req = req
                .header("X-Audit-Token", token)
                .json(&body.unwrap_or_else(|| json!({})));
        }

        let resp = req
            .send()
            .await
            .map_err(|e| format!("로컬 백엔드 통신 실패: {e}"))?;
        let status = resp.status();
        let content_type = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_lowercase();
        let text = resp
            .text()
            .await
            .map_err(|e| format!("백엔드 응답 읽기 실패: {e}"))?;

        if !status.is_success() {
            if let Ok(err_val) = serde_json::from_str::<Value>(&text) {
                if let Some(msg) = err_val.get("error").and_then(|v| v.as_str()) {
                    return Err(msg.to_string());
                }
            }
            return Err(format!("요청에 실패했습니다 (HTTP {}).", status.as_u16()));
        }

        if content_type.contains("application/json") {
            let mut val: Value = serde_json::from_str(&text)
                .map_err(|e| format!("백엔드 JSON 파싱 실패: {e}"))?;
            let pathname = path.split('?').next().unwrap_or(path);
            if pathname == "/api/state" {
                if let Some(tok) = val.get("token").and_then(|v| v.as_str()) {
                    let mut guard = self.token.lock().await;
                    *guard = Some(tok.to_string());
                }
                if let Some(obj) = val.as_object_mut() {
                    obj.insert("runtime".into(), json!("tauri"));
                    obj.insert("engineMode".into(), json!("node-sidecar"));
                }
            } else if pathname.starts_with("/api/runs/") {
                normalize_run_value(&mut val);
            }
            Ok(val)
        } else {
            Ok(json!({ "markdown": text }))
        }
    }

    pub async fn fetch_handoff_raw(
        &self,
        project_id: &str,
        format: &str,
        run_id: Option<&str>,
    ) -> Result<String, String> {
        let mut url = format!(
            "{}/api/projects/{}/handoff?format={}",
            self.base_url, project_id, format
        );
        if let Some(rid) = run_id.filter(|s| !s.is_empty()) {
            url.push_str("&runId=");
            url.push_str(rid);
        }
        let resp = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("내보내기 조회 실패: {e}"))?;
        let status = resp.status();
        let text = resp
            .text()
            .await
            .map_err(|e| format!("내보내기 응답 읽기 실패: {e}"))?;
        if !status.is_success() {
            if let Ok(err_val) = serde_json::from_str::<Value>(&text) {
                if let Some(msg) = err_val.get("error").and_then(|v| v.as_str()) {
                    return Err(msg.to_string());
                }
            }
            return Err(format!("내보내기 실패 (HTTP {}).", status.as_u16()));
        }
        Ok(text)
    }

    pub async fn fetch_capture_png(&self, filename: &str) -> Result<Vec<u8>, String> {
        let url = format!("{}/captures/{}", self.base_url, filename);
        let resp = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("캡처 이미지 조회 실패: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("캡처 이미지를 찾을 수 없습니다 ({filename})."));
        }
        resp.bytes()
            .await
            .map(|b| b.to_vec())
            .map_err(|e| format!("캡처 이미지 읽기 실패: {e}"))
    }

    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_node_major_versions() {
        assert_eq!(parse_node_major("v22.17.0\n"), Some(22));
        assert_eq!(parse_node_major("v20.11.1"), Some(20));
        assert_eq!(parse_node_major("invalid"), None);
    }
}
