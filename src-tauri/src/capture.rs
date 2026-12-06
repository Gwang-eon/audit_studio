use crate::audit::validate_http_url;
use std::path::PathBuf;

/// Locates an installed system Chromium/Chrome/Edge binary for optional automated CDP capture.
pub fn find_system_browser() -> Option<PathBuf> {
    let candidates: &[&str] = if cfg!(target_os = "macos") {
        &[
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
            "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        ]
    } else if cfg!(target_os = "windows") {
        &[
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        ]
    } else {
        &[
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
        ]
    };

    candidates
        .iter()
        .map(PathBuf::from)
        .find(|path| path.exists())
}

/// Guards against self-audit Droste mirror loops on the local bridge port.
pub fn assert_not_self_audit(target_url: &str) -> Result<(), String> {
    let parsed = validate_http_url(target_url)?;
    let host = parsed.host_str().unwrap_or("");
    let port = parsed.port_or_known_default().unwrap_or(80);
    if matches!(host, "127.0.0.1" | "localhost") && port == 4318 {
        return Err("Audit Studio 자체 주소(127.0.0.1:4318)는 검수 대상으로 수집할 수 없습니다.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_self_audit_loop() {
        assert!(assert_not_self_audit("http://127.0.0.1:4318/").is_err());
        assert!(assert_not_self_audit("http://localhost:4318/app").is_err());
        assert!(assert_not_self_audit("http://127.0.0.1:3000/").is_ok());
    }
}
