# Audit Studio Architecture

## Overview

Audit Studio는 실행 중인 로컬 웹 앱을 연결해 실제 화면을 수집하고, DOM 구조·접근성·레드라인 규칙을 검수한 뒤 코딩 에이전트(LLM)용 개선 요청(Markdown/JSON)을 생성하는 로컬 도구입니다.

## System Boundaries

1. **Local-only Server (`127.0.0.1:4318`)**
   - `Host` 및 `Origin` 헤더를 검증해 외부 출처 요청을 차단합니다.
   - 상태 변경 요청(`POST`, `PATCH`, `DELETE`)과 확장 브리지(`/api/bridge/*`)는 `X-Audit-Token` 인증을 요구합니다.
   - 공유 서버 배포(`AUDIT_STUDIO_PROFILE !== 'local'`)는 명시적으로 차단합니다.

2. **Server-side Truth**
   - 브라우저 확장이나 Playwright가 보낸 스냅샷은 신뢰하지 않고 서버에서 PNG 무결성(`pngjs` 디코딩, CRC, DPR/바운드 일치, 픽셀/용량 상한), 스냅샷 좌표 유한성, 등록된 토큰 규칙을 재검증합니다.
   - 미검증(`not-tested`), 오류, 오래된(`stale`) 항목은 절대 `PASS`로 집계하지 않습니다.

## Module Layout

### Backend (`src/`)
- `src/server.mjs`: HTTP 서버 초기화, 보안 헤더/인증 미들웨어, 정적 자산 서빙, 라우터 연결.
- `src/routes/`: 도메인별 HTTP 핸들러
  - `projects.mjs`: 프로젝트 등록/수정, 소스 스캔, 라이브러리 등록/해제, 화면 등록, 탐색/수집/로그인 작업, 핸드오프 내보내기.
  - `runs.mjs`: 실행 조회, 수동 체크리스트 근거 기록, 수동 검수 핀 등록, CSS 미리보기 캡처.
  - `bridge.mjs`: Chrome/Edge 확장 연동(`/api/bridge/projects`, `/api/bridge/capture`).
  - `http-utils.mjs`: JSON 응답, 바디 파싱, 상태 코드 에러 헬퍼.
- `src/store.mjs`: 파일 기반 영속 저장소.
  - 메타데이터(프로젝트, 스킬, 실행 인덱스)는 `.audit-studio/workspace.json`에 원자적 저장.
  - 대용량 실행 상세 데이터(DOM 요소, findings, checks)는 `.audit-studio/runs/<runId>.json`으로 개별 저장.
  - 기존 단일 `workspace.json`에 저장된 레거시 실행 데이터도 자동 호환·마이그레이션.
- `src/audit.mjs`: 자동/수동 검사 결과 합성, 회귀 비교, Markdown/JSON 핸드오프 생성.
- `src/capture-validation.mjs`: 스냅샷 검증, 토큰 서버 재판정, Worker 기반 PNG 검증.
- `src/browser.mjs`: 선택적 Playwright 어댑터(탐색, 뷰포트별 캡처, CSS 미리보기, 로그인 브라우저).
- `src/inspect-dom.mjs`: 브라우저 내부 실행용 DOM/스타일/토큰/타겟 크기 측정기.
- `src/library.mjs`, `src/project.mjs`: 로컬 프로젝트 `package.json`, `node_modules` 타입/CSS 토큰, 소스 `import` 정적 스캐너.

### Frontend (`web/src/`)
- `api/client.js`: API 요청 및 인증 토큰 관리.
- `components/`: `TopBar`, `WorkBar`, `FloatingPanel`, `Dialog`, `Button`, `Badge`, `Icon`.
- `features/canvas/`: `CaptureCanvas` (실제 대상 뷰포트와 표시 배율 분리, SVG 히트박스/레드라인 오버레이).
- `features/screens/`: `ScreenSidebar` (프로젝트 카드, 설정 네비게이션, 화면 검색/목록, 자동 탐색).
- `features/inspector/`: `InspectorPanel`, `FindingsTab`, `ElementsTab`, `ChecksTab`.
- `features/modals/`: `SettingsModal` 및 각 설정 폼(`ProjectModal`, `ConnectionModal`, `LibrariesModal`, `SkillsModal`, `TokensModal`, `ScreenModal`, `ExportModal`, `ReviewModal`, `PinModal`).
- `styles/`: `tokens.css`, `base.css`, `layout.css`, `canvas.css`, `panels.css`, `modals.css`.

### Extension (`extension/`)
- `activeTab` 권한으로 사용자가 열어 둔 현재 탭의 스크린샷, DOM, `axe-core` 결과를 `/api/bridge/capture`로 전송합니다.
