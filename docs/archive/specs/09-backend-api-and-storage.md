# 백엔드 서비스, API 및 저장 구조 명세

버전: 0.2 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

동작·검증 계약의 제안이며 구현 통과 기록이 아니다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 책임 분리

프런트엔드는 선택·화면·캔버스·근거·진행 상황 표시를 담당한다. 백엔드는 인증·프로젝트 경계, 기준 해석, 범위, 작업, 결과·증거·이슈 이력의 권위 있는 원본이다. 수집기는 대상 환경에 접근하고 측정 증거를 만든다. 규칙 엔진은 DOM 연결 수명주기나 UI 상태를 직접 소유하지 않는다.

모듈 제안: ProjectRegistry, BaselineRegistry, ScopeService, ConnectorSessions, CaptureIngestion, RuleRunner, ReviewQueue, ResultService, IssueService, EvidenceStore, EventLog, ExportService. 실제 파일 분할은 구현 단계에서 정하되 계약을 모듈 간 공유한다.

## 2. API 공통 계약

아래 `/api/v1`은 신규 제안이며 현재 `/api`와 동일하다고 가정하지 않는다. 모든 프로젝트 자원은 server-side 소유·권한 검사를 한다. 인증 세션의 프로젝트를 payload의 projectId로 바꿀 수 없다.

응답은 `{data, meta:{schemaVersion, revision, requestId}}`, 오류는 `{error:{code,message,retryable,details},requestId}`. details는 민감 원문을 포함하지 않는다. 400 형식, 401 인증, 403 권한, 404 자원, 409 revision/기준 충돌, 422 의미 검증, 429 용량/빈도, 503 실행기 불가를 구분한다.

PATCH에는 If-Match/revision, 생성·작업 요청에는 Idempotency-Key를 사용한다. 같은 키·같은 요청은 같은 결과를 반환하고 같은 키·다른 body는 충돌이다. 목록은 cursor pagination과 명시적 filter/sort를 사용한다.

프로젝트 자원 표의 경로는 `/api/v1` 상대 경로다. collection에는 GET/POST, 수정은 `/:resourceId`의 PATCH를 사용한다. 멱등 키 범위는 principal+project+method+canonical path다. 저장한 body digest가 다른 재사용은 409, 처리 중 중복은 같은 jobId/상태를 반환한다. 첫 공개의 보존 기간 제안은 완료 후 24시간이며 클라이언트 재시도 기한과 함께 명시한다. 만료 뒤에도 Run 등의 domain ID 유일성으로 중복 부작용을 막는다. 인증·권한 확인은 멱등 캐시 조회 전 수행한다.

공유 DesignSystemVersion은 publisher namespace와 가시성(public/workspace/private)을 가진다. 읽을 수 있다는 이유로 수정 권한이 생기지 않는다. 등록·승격·프로젝트 채택 권한을 분리하고, 다른 프로젝트의 비공개 원본으로 새 Binding을 만들 수 없다. 로컬 단일 사용자 모드도 프로젝트 참조 검증을 생략하지 않는다. 다중 사용자 배포의 역할별 권한표·인증 프로토콜은 R4 진입 전에 확정·검증한다.

로컬 trusted-host bootstrap과 공유 서버 인증은 별도 배포 profile이다. 현 코드의 Origin 없는 `/api/state` token 반환을 공유 서버에 그대로 배포하지 않는다. 공유 profile은 read·artifact·bootstrap에도 principal 인증과 resource ACL을 요구한다. 현재 발견은 profile 부적합이며 원격 침입이 재현됐다는 의미가 아니다(ADV-09).

## 3. 자원과 작업

| 경로 | 메서드 | 입력·결과 계약 |
| --- | --- | --- |
| /projects | GET/POST | 유형·이름·저장소 참조; backend에 baseUrl 강제 없음 |
| /projects/:p | GET/PATCH | revision 검사; 보관과 삭제 별도 |
| /projects/:p/apps 또는 services | GET/POST/PATCH 대상 ID | 앱/서비스 소유 범위·환경 참조 검증 |
| /projects/:p/environments | GET/POST/PATCH 대상 ID | origin·authProfileRef·build 조건 |
| /design-systems/versions | GET/POST | namespace/version/digest·출처·schema 검사 |
| /projects/:p/bindings | GET/POST/PATCH 대상 ID | scope·시스템·override; 충돌 상세 반환 |
| /projects/:p/baselines | GET/POST | draft 생성, 별도 /:b/approve로 잠금 |
| /projects/:p/scopes | GET/POST | 사례·예상 검사·제외를 새 범위 버전으로 저장 |
| /projects/:p/sessions | POST | 대상·환경·adapter·요구 능력; handshake 결과 |
| /projects/:p/sessions/:s/actions | POST | observe/pause/resume/reconnect/close, 현재 epoch |
| /projects/:p/sessions/:s/events | POST | 수집기 이벤트·sequence·revision; 중복 처리 |
| /projects/:p/captures | POST | schema+의미+권한+정제 검사 후 captureId |
| /projects/:p/runs | GET/POST | scope/baseline/plan/buildRefs; 202 jobId |
| /projects/:p/jobs/:j | GET | 단계·진행·부분 결과·오류·현재성 |
| /projects/:p/jobs/:j/cancel | POST | 멱등 취소, 실행 중 수집·LLM에도 전달 |
| /projects/:p/issues/:i/transitions | POST | fromRevision·event·evidence; 허용 전이 검증 |
| /projects/:p/candidates/:c/reviews | POST | pending 후보 수락/기각, revision·사유·근거; 수락 시 이슈 연결 |
| /projects/:p/events | GET | SSE cursor; eventId·순서·재동기화 계약 |
| /projects/:p/reports | POST | frozen evaluationRevision·format·표시 필터 |
| /projects/:p/artifacts/:id | GET | 프로젝트별 접근 검사·정제본 전달 |

원본 비밀·임의 파일 경로·임의 코드 실행·비허용 host 요청을 제공하는 범용 endpoint는 만들지 않는다. 실제 localhost 접근은 그 localhost가 있는 사용자/CI의 수집기에서 수행한다.

SSE `id`는 서버 eventCursor다. eventId는 중복 식별, 수집기 sequence는 producer별 순서이며 세 값을 혼용하지 않는다(05 §5~6). API 전체 OpenAPI와 오류 body fixture는 아직 작성되지 않았다. 해당 공개 범위의 모든 endpoint 계약을 완성하기 전 API 동결·외부 공개를 선언하지 않는다.

## 4. 작업 상태와 복구

`queued → running → succeeded / partial / failed / cancelled / superseded`. 단계는 connect/stabilize/capture/validate/measure/review/export다. 완료된 단계·artifact·checkpoint를 영속화하고 프로세스 종료 후 pending 작업을 재분류한다.

worker lease·heartbeat·attempt를 기록하고 lease 만료 시 중복 실행을 방지하는 획득 절차를 사용한다. 재시도는 멱등 단계만 자동 수행한다. 상태 재현 중 사용자 업무 변경은 임의 재시도하지 않는다. 부분 성공은 화면·검사별 완료/실패를 보존한다.

첫 구현의 동시성은 프로젝트·세션별 제어로 시작할 수 있으나 프로세스 Map만을 작업 원본으로 삼지 않는다. 실시간 최신 우선 큐와 배치 계획 큐를 분리하여 긴 배치가 현재 화면 피드백을 무기한 막지 않게 한다.

## 5. 저장 제안과 트랜잭션 경계

로컬 첫 구현 후보는 SQLite 메타데이터+파일 artifact 저장이다. 제품 선택은 아직 확정하지 않는다. 요구 계약은 원자적 갱신, 복구 가능한 job state, 버전 참조 무결성, 프로젝트 격리다.

capture 수신은 임시 저장→크기/해시/schema/정제 검증→artifact 확정→메타데이터 commit 순서다. commit 전 실패 파일은 고아 정리 대상으로 표시한다. 결과 저장과 event 발행은 outbox 또는 동등한 방식으로 일관성을 지킨다. ‘성공 이벤트만 있고 결과 없음’을 허용하지 않는다.

임시 저장은 정제된 입력만 대상으로 한다. 이미지 signature만 보지 않고 검증된 디코더로 유효성·실제 raster 크기·decoded pixel 상한을 검사한다. viewport/CSS bounds는 양수 유한수, 좌표·DPR/rasterScale은 명시적 계약을 따른다. 이미지와 수집 결과의 context/revision·크기 대응이 맞지 않으면 거부한다. 수집된 check status를 그대로 저장하지 않고 승인 baseline으로 서버 판정을 생성한다. 현재 실패와 해결 모델은 [16 검증](16-adversarial-assessment.md)에 있다.

공유 hash 파일도 project ACL을 통과해야 하며 다른 프로젝트의 파일 존재 여부를 노출하지 않는다. 이미지·DOM·로그는 보존 정책별로 삭제 가능하고 삭제된 근거의 이슈에는 unavailable 이유가 남는다. DB migration 전 snapshot과 rollback 절차를 마련한다.

## 6. 실행 환경과 데이터 보호

origin/path 허용 범위, 로컬 프로젝트 폴더 접근, 세션 파일 권한을 등록된 환경에 제한한다. 로그인 cookie와 API token은 secret reference로 분리하며 내보내기·LLM 입력에 넣지 않는다. 화면 텍스트·접근성 이름·URL·오류·로그·이미지의 정제 정책을 적용한다.

local-only는 외부 증거 전송을 막는다. 완전한 망 분리 배포는 폰트·설치·모델·업데이트·외부 리소스까지 별도 검증한다. 백엔드 요청 검수의 대상은 명시된 서비스·메서드·시나리오이며 변경성 요청은 테스트 데이터/허용 절차가 있어야 한다.

## 7. 수용 테스트

API-T01: 모든 scoped endpoint에서 다른 프로젝트 ID·artifact·session 접근 거부.
API-T02: 같은 idempotency 요청 중복 생성 0건; 다른 body 충돌.
API-T03: If-Match 충돌 시 변경 보존·자동 덮어쓰기 없음.
API-T04: capture 저장/결과 저장/event 발행 각 지점에서 프로세스 종료 후 복구.
API-T05: 배치·live 동시 실행, 취소·lease 만료·재시도에서 중복/유실 표시.
API-T06: secret·민감 텍스트가 보고서·오류 로그·LLM 입력에 없음.
API-T07: 백엔드 단독/복합·여러 앱·환경·서로 다른 DS 기준을 동시에 유지.
API-T08: artifact 한도·디스크 부족·잘못된 payload·미지원 버전의 명시적 오류.
