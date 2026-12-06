use crate::models::RuleProfile;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceMetadata {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default = "generate_token")]
    pub token: String,
    #[serde(default)]
    pub profiles: Vec<RuleProfile>,
    #[serde(default)]
    pub projects: Vec<Value>,
    #[serde(default)]
    pub skills: Vec<Value>,
    #[serde(default)]
    pub run_ids: Vec<String>,
    #[serde(default, skip_serializing)]
    pub runs: Option<Vec<Value>>,
}

fn default_version() -> u32 {
    2
}

fn generate_token() -> String {
    format!("aud_{}", Uuid::new_v4().simple())
}

pub struct Store {
    pub dir: PathBuf,
    pub version: u32,
    pub token: String,
    pub profiles: Vec<RuleProfile>,
    pub projects: Vec<Value>,
    pub skills: Vec<Value>,
    pub runs: Vec<Value>,
    persisted_runs: HashSet<String>,
}

fn write_atomic(file_path: &Path, content: &[u8]) -> Result<(), String> {
    let file_name = file_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("data");
    let tmp_path = file_path.with_file_name(format!("{}.{}.tmp", file_name, Uuid::new_v4()));
    fs::write(&tmp_path, content).map_err(|e| format!("임시 파일 저장 실패: {e}"))?;
    fs::rename(&tmp_path, file_path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("원자적 파일 교체 실패: {e}")
    })
}

impl Store {
    pub fn open(dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(dir.join("captures"))
            .map_err(|e| format!("captures 디렉터리 생성 실패: {e}"))?;
        fs::create_dir_all(dir.join("runs"))
            .map_err(|e| format!("runs 디렉터리 생성 실패: {e}"))?;

        let workspace_path = dir.join("workspace.json");
        if !workspace_path.exists() {
            let store = Self {
                dir,
                version: 2,
                token: generate_token(),
                profiles: Vec::new(),
                projects: Vec::new(),
                skills: Vec::new(),
                runs: Vec::new(),
                persisted_runs: HashSet::new(),
            };
            return Ok(store);
        }

        let raw = fs::read_to_string(&workspace_path)
            .map_err(|e| format!("workspace.json 읽기 실패: {e}"))?;
        let meta: WorkspaceMetadata = serde_json::from_str(&raw)
            .map_err(|e| format!("workspace.json 파싱 실패: {e}"))?;

        let mut runs = Vec::new();
        let mut persisted_runs = HashSet::new();

        if !meta.run_ids.is_empty() {
            for id in &meta.run_ids {
                let run_path = dir.join("runs").join(format!("{id}.json"));
                if run_path.exists() {
                    if let Ok(run_raw) = fs::read_to_string(&run_path) {
                        if let Ok(run_val) = serde_json::from_str::<Value>(&run_raw) {
                            runs.push(run_val);
                            persisted_runs.insert(id.clone());
                        }
                    }
                }
            }
        } else if let Some(legacy_runs) = meta.runs {
            runs.extend(legacy_runs);
        }

        Ok(Self {
            dir,
            version: meta.version.max(2),
            token: if meta.token.is_empty() {
                generate_token()
            } else {
                meta.token
            },
            profiles: meta.profiles,
            projects: meta.projects,
            skills: meta.skills,
            runs,
            persisted_runs,
        })
    }

    pub fn save(&mut self, dirty_run_id: Option<&str>) -> Result<(), String> {
        for run in &self.runs {
            if let Some(id) = run.get("id").and_then(|v| v.as_str()) {
                let is_dirty = dirty_run_id == Some(id) || !self.persisted_runs.contains(id);
                if is_dirty {
                    let payload = serde_json::to_vec_pretty(run)
                        .map_err(|e| format!("run 직렬화 실패: {e}"))?;
                    write_atomic(&self.dir.join("runs").join(format!("{id}.json")), &payload)?;
                    self.persisted_runs.insert(id.to_string());
                }
            }
        }

        let run_ids: Vec<String> = self
            .runs
            .iter()
            .filter_map(|r| r.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .collect();

        let meta = WorkspaceMetadata {
            version: 2,
            token: self.token.clone(),
            profiles: self.profiles.clone(),
            projects: self.projects.clone(),
            skills: self.skills.clone(),
            run_ids,
            runs: None,
        };

        let meta_bytes =
            serde_json::to_vec_pretty(&meta).map_err(|e| format!("workspace 직렬화 실패: {e}"))?;
        write_atomic(&self.dir.join("workspace.json"), &meta_bytes)
    }

    pub fn save_capture_png(&self, run_id: &str, bytes: &[u8]) -> Result<PathBuf, String> {
        validate_png(bytes)?;
        let path = self.dir.join("captures").join(format!("{run_id}.png"));
        write_atomic(&path, bytes)?;
        Ok(path)
    }

    pub fn capture_png_path(&self, filename: &str) -> Result<PathBuf, String> {
        if !filename.ends_with(".png")
            || filename.contains('/')
            || filename.contains('\\')
            || filename.contains("..")
        {
            return Err("허용되지 않은 캡처 파일 경로입니다.".into());
        }
        Ok(self.dir.join("captures").join(filename))
    }

    pub fn find_project(&self, id: &str) -> Option<&Value> {
        self.projects
            .iter()
            .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn find_project_mut(&mut self, id: &str) -> Option<&mut Value> {
        self.projects
            .iter_mut()
            .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn find_run(&self, id: &str) -> Option<&Value> {
        self.runs
            .iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn find_run_mut(&mut self, id: &str) -> Option<&mut Value> {
        self.runs
            .iter_mut()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(id))
    }
}

/// Strict PNG header + decode validation matching `src/capture-validation.mjs`.
pub fn validate_png(bytes: &[u8]) -> Result<(u32, u32), String> {
    if bytes.len() < 24 || bytes.len() > 18_000_000 {
        return Err("PNG 파일 크기가 허용 범위를 벗어났습니다.".into());
    }
    const PNG_MAGIC: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    if &bytes[0..8] != PNG_MAGIC {
        return Err("유효한 PNG 시그니처가 아닙니다.".into());
    }
    let decoder = png::Decoder::new(bytes);
    let reader = decoder
        .read_info()
        .map_err(|e| format!("PNG 헤더 디코딩 실패: {e}"))?;
    let info = reader.info();
    if info.width == 0 || info.height == 0 || info.width > 16384 || info.height > 16384 {
        return Err("PNG 해상도가 허용 범위를 벗어났습니다.".into());
    }
    Ok((info.width, info.height))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn store_roundtrip_and_split_run_persistence() {
        let tmp = std::env::temp_dir().join(format!("audit_studio_test_{}", Uuid::new_v4()));
        {
            let mut store = Store::open(tmp.clone()).unwrap();
            store.profiles.push(RuleProfile {
                id: "prof_1".into(),
                name: "Standard".into(),
                description: "Shared".into(),
                libraries: vec!["@lucian-seo/lucian-ui".into()],
                tokens: vec![],
                pattern_rules: serde_json::Map::new(),
                skill_path: None,
                created_at: "2026-01-01T00:00:00Z".into(),
                updated_at: "2026-01-01T00:00:00Z".into(),
            });
            store.runs.push(serde_json::json!({
                "id": "run_1",
                "projectId": "proj_1",
                "checks": [],
                "findings": []
            }));
            store.save(Some("run_1")).unwrap();
        }

        let reloaded = Store::open(tmp.clone()).unwrap();
        assert_eq!(reloaded.version, 2);
        assert_eq!(reloaded.profiles.len(), 1);
        assert_eq!(reloaded.profiles[0].id, "prof_1");
        assert_eq!(reloaded.runs.len(), 1);
        assert_eq!(reloaded.runs[0]["id"], "run_1");
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn rejects_invalid_png_and_path_traversal() {
        assert!(validate_png(b"not-a-png-file-at-all-123456").is_err());
        let tmp = std::env::temp_dir().join(format!("audit_studio_sec_{}", Uuid::new_v4()));
        let store = Store::open(tmp.clone()).unwrap();
        assert!(store.capture_png_path("../workspace.json").is_err());
        assert!(store.capture_png_path("valid-run.png").is_ok());
        let _ = fs::remove_dir_all(&tmp);
    }
}
