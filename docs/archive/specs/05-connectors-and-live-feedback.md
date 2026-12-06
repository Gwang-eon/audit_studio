# 연결 수집기와 실시간 피드백 프로토콜

버전: 0.2 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

이 문서의 동작 계약은 구현 목표이며 현재 기능 통과를 뜻하지 않는다. 사용자 확정 요구와 구체 설계 제안을 구분한다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 실시간의 정의

실시간 피드백은 사용자가 화면을 변경했을 때 현재 관찰 세션에서 변경을 감지하고, 관련 검사를 갱신하며, 그 결과가 어느 화면 revision의 것인지 표시하는 기능이다. 모든 화면·상태를 동시에 계속 검사한다는 뜻은 아니다.

세 경로를 분리한다: 현재 화면의 빠른 규칙 검사, 명시적으로 선택한 상태·업무 흐름 재생, 무거운 접근성·픽셀·LLM/전체 범위 검사. 연결 성공이나 결과 스트림 수신만으로 실시간 검수 성공이라고 표시하지 않는다.

| 요구 ID | 구현 의무 | 검증 연결 |
| --- | --- | --- |
| LIVE-01 | 변경의 영향 범위를 무효화하고 일관된 증거로 재검사 | LIVE-T01, T06, T07, T09 |
| LIVE-02 | 현재 화면과 다른 context·epoch·revision의 결과를 현재 판정에서 분리 | LIVE-T02, T03, T08 |
| LIVE-03 | 권한·연결 손실을 표시하고 커서 복구 또는 새 기준 캡처 수행 | LIVE-T04 |
| LIVE-04 | 큐·자원 상한과 측정 가능한 피드백 지연을 관리 | LIVE-T05, T10 |

## 2. 어댑터와 능력 협상

| 어댑터 | 사용 범위 | 제약과 대체 경로 |
| --- | --- | --- |
| 브라우저 확장 | 사용자가 연결한 현재 탭의 DOM·기하·스타일, 지원 범위의 이미지 | 권한·탭 상태·캡처 빈도 제한을 협상. 불가능하면 수동 캡처 또는 geometry-only 명시 |
| 대상 앱 개발용 연결기 | 개발자가 설치·활성화한 앱의 route/HMR/상태·준비 신호 | 선택적 통합. 앱에 설치하지 않아도 다른 경로 제공 |
| 브라우저 자동화 | 별도 브라우저의 시나리오·뷰포트·재현 가능한 캡처 | 사용자가 조작 중인 탭을 빼앗지 않음. Playwright는 선택 구현체 |
| 저장소/빌드 연결기 | 파일·토큰·라이브러리·빌드 변경 | 소스 변경 신호만으로 렌더링 변경 완료를 추정하지 않음 |
| API 시나리오 연결기 | 서비스 계약·응답·UI 오류 상태 연계 | 허용된 환경·요청 시나리오만 수행, 개인정보 정제 |

handshake에는 adapterVersion, capabilities, origin, sessionId/epoch, project/app/environment, baselineId, minCaptureInterval, maxPayload/geometry, frameAccess, screenshotMode를 교환한다. 클라이언트가 요구한 능력이 없으면 degraded/unsupported 이유를 반환한다.

현재 extension의 activeTab 일회성 수집 구조는 이 지속 관찰 프로토콜을 구현한 상태가 아니다. 확장 수명주기·권한 변화·탭 종료 테스트가 필요하다.

## 3. 세션 상태기계

`disconnected → connecting → observing → paused / reconnecting / permission-required / error → closed`

observing 안의 각 revision은 `dirty → stabilizing → capturing → checking → current` 또는 `unstable / superseded / error`다. 세션 연결 상태와 검사 상태를 다른 배지로 표시한다.

정지하면 새 변경 처리를 중지하고 현재 결과에 정지 시각을 표시한다. 재개하면 이전 결과를 현재로 복원하지 않고 전체 기준 캡처부터 시작한다. 재연결은 epoch를 올리고 기존 이벤트를 섞지 않는다. 종료하면 observer·타이머·포트·임시 세션 파일을 정리한다.

## 4. 변경부터 피드백까지

1. 사용자 연결과 능력 협상 후 초기 baseline 캡처로 대상 구조를 등록한다.
2. DOM 추가/삭제·관련 attribute·텍스트, 크기 변화, route/탭 상태, 폰트·이미지 로드, viewport/scroll, 테마·밀도, 빌드·토큰 변경을 변경 신호로 수집한다.
3. observer 자체가 모든 시각 변화를 포착한다고 가정하지 않는다. 앱 신호·제한적 재확인·명시적 재수집을 보완 경로로 둔다. 검수 오버레이가 일으킨 변화를 제외하여 피드백 루프를 방지한다.
4. 신호를 묶어 dirty 범위를 계산한다. 요소 변화는 관련 부모/형제 관계까지, 전역 토큰·서체·뷰포트 변화는 적용 범위를 넓혀 무효화한다. 영향 분석 불확실 시 전체 현재 화면을 dirty로 둔다.
5. 안정화 신호와 한정 시간 안의 기하 변화 여부를 확인한다. 끊임없는 애니메이션은 무조건 대기하지 않고 관찰 범위를 제한하거나 unstable로 남긴다.
6. 같은 revision의 DOM·geometry·이미지를 취득한다. 수집 전후 revision이 달라지면 재시도하거나 해당 묶음을 사용 불가로 표시한다.
7. 빠른 검사를 먼저 실행하고 결과 패치를 전송한다. LLM·픽셀 분석은 별도 큐로 보내며 화면 갱신을 막지 않는다.
8. UI는 context·epoch·revision·baseline 일치 확인 후 현재 결과에 반영한다. 선택·포커스·검토 중 카드 상태는 보존한다.

## 5. 메시지 계약

모든 메시지에 protocolVersion, eventId, projectId, appId/serviceId, environmentId, sessionId, epoch, sequence, revision, baselineId, occurredAt, type, payload를 둔다. sequence는 epoch 내부 단조 증가 정수다. 시각만으로 순서를 결정하지 않는다.

수집기의 송신 sequence와 서버의 SSE 커서는 서로 다른 번호다. 수집기 sequence의 범위는 `(sessionId, epoch, producerId)`이며 producerId를 envelope에 포함한다. 서버는 수집 이벤트·검사 worker 결과를 받아 별도 영속 eventCursor를 발급한다. SSE의 `id`는 이 커서이고 재접속은 `Last-Event-ID`로 요청한다. worker가 수집기의 sequence를 임의 증가시키지 않는다. revision은 해당 관찰 세션의 화면 변경 순서이며 검사 완료 순서와 무관하다.

| type | payload 핵심 | 처리 |
| --- | --- | --- |
| session.ready | capabilities, effectiveLimits | 관찰 가능 범위 표시 |
| target.changed | reasons, affectedKeys, fullInvalidation | 기존 관련 결과를 stale로 전환 |
| capture.ready | captureId, coverage, stability | 동일 revision 증거 참조 |
| checks.patch | runId, upsert[], invalidated[], completedObligations[] | 결과 추가/갱신. 누락 항목을 삭제로 해석하지 않음 |
| review.completed | reviewId, candidateIds, evidenceRevision | 늦은 LLM 결과는 현재성 검증 |
| baseline.changed | nextBaselineId | 새 epoch/재검사 경로; 과거 결과 유지 |
| session.degraded | reason, retryable, lastSuccessfulRevision | 최신이 아님을 명시 |
| session.closed | reason | 자원 해제·재연결 선택 |

전송 구현 제안: 수집기→API는 인증된 HTTP 메시지, API→Studio는 SSE 결과 스트림. 양방향 명령은 HTTP로 보내며 WebSocket 채택은 동일 계약의 대안이다. 로컬 앱이라는 이유로 인증·프로젝트 경계를 생략하지 않는다.

## 6. 순서·중복·재연결·과부하

- eventId 중복은 멱등 처리한다. sequence gap은 재동기화 요청을 발생시킨다.
- revision 42를 화면에 반영한 뒤 41의 완료가 와도 현재 결과를 덮지 않는다. 과거 이력으로 보존할지는 보존 정책에 따른다.
- 연결 복구는 마지막 이벤트 커서부터 재생한다. 서버 보존 창 밖이면 `RESYNC_REQUIRED`를 반환하고 새 snapshot을 가져온다.
- 앱의 빠른 변경에는 최신 revision 우선 병합을 사용한다. 버려진 작업을 성공으로 세지 않고 superseded로 표시한다.
- pending 큐·최대 동시 실행·메모리 상한을 두고 한계 시 빈도 감소/수동 수집 전환을 표시한다. 이벤트 전량을 무한 축적하지 않는다.
- 캡처 중 route·역할·환경이 바뀌면 해당 캡처를 중단하거나 이전 context로만 보존한다.
- CSS 미리보기는 별도 session/previewOf를 사용한다. 원본 앱 관찰 이벤트와 섞이지 않는다.

복구는 두 경우를 구분한다. Studio의 SSE만 끊기고 수집 세션은 살아 있으면 같은 epoch의 서버 커서를 재생한다. 수집기 관찰 연속성이 끊기거나 서버가 그 연속성을 입증하지 못하면 epoch를 증가시키고 전체 기준 캡처를 요구한다. 이전 epoch의 이벤트 재생은 이력 복원에만 사용한다. 세션 상태기계의 ‘재연결은 epoch 증가’는 후자를 의미한다.

수집기 이벤트 수신 시 서버는 context 권한 → epoch 일치 → eventId 중복 → producer별 sequence 연속성 → payload 계약 순서로 확인한다. sequence gap 뒤 결과를 current로 확정하지 않고 재전송을 요청한다. 재전송이 불가능하면 새 epoch로 전환한다. 멱등 재전송은 최초 수신의 응답을 돌려주며 같은 eventId에 다른 payload가 오면 충돌로 거부한다.

## 7. 현재성과 범위

`freshness = current / stale / unknown / frozen`. 검토자가 과거 근거를 고정하면 frozen을 표시하고 현재 화면의 새 결함 수와 구분한다. 이전 실행의 통과는 역사적 통과이며 현재 화면이 바뀐 순간 관련 결과는 stale이다.

이미지를 새로 얻지 못하고 DOM만 갱신되면 새 기하를 오래된 이미지에 겹쳐 그리지 않는다. 이전 이미지 고정+새 결과 목록, 또는 geometry-only 모드를 명시한다. 사용자가 ‘증거로 확정’할 때 이미지와 기하가 동기화된 capture를 요구한다.

현재 탭의 실시간 검사로 숨은 메뉴·오류·다른 역할까지 검수했다고 표시하지 않는다. 배치 계획은 별도 Run으로 수행하며 결과 freshness와 전체 coverage를 연결한다.

## 8. 지연·비용 수용 목표 제안

아래 수치는 성능 결과가 아니라 첫 파일럿 수용 목표다. 어댑터·OS·하드웨어·화면 크기·요소 수·활성 규칙 수를 테스트 보고서에 고정한다.

| 구간 | 파일럿 목표 | 측정 |
| --- | --- | --- |
| 신호 수신→stale 표시 | p95 300ms 이하 | 단조 시계 기준 수신·렌더 시간 |
| 안정화 완료→빠른 규칙 표시 | p95 2초 이하 | 현재 화면 1,000개 이하 측정 대상·100개 이하 규칙의 기준 fixture |
| 연결 손실 표시 | 설정 heartbeat 5초, 3회 미수신 이내 | 탭 종료·서버 중단·네트워크 단절 각각 |
| LLM 검토 | 별도 진행 상태·취소·시간/비용 한도 | 빠른 검사와 독립; 2초 보장 대상 아님 |

debounce 초기 제안 200ms, 안정화 대기 상한 2초. 캡처 제한이 더 느리면 effectiveLimits를 따르고 목표 미충족 이유를 보고한다. 장시간 변화가 계속되는 화면에는 ‘안정 대기 중’만 반복하지 말고 부분 측정·미검증 범위를 보여준다.

시계가 다른 프로세스의 monotonic timestamp를 직접 빼지 않는다. 클라이언트의 신호 수신→표시 구간과 서버 내부 단계 지연을 각각 측정하고 correlation ID로 묶는다. 안정화 완료→표시의 전체 구간은 수집기/Studio의 공통 관찰 경로 또는 계측 브리지로 측정하며 측정 방법·오차를 기록한다. [R2 계획](releases/R2-live-beta.md)의 부하 실험과 별도로 어댑터 캡처 제한을 보고한다.

## 9. 필수 테스트

LIVE-T01: 간격 변경→dirty→재측정→새 수치·규칙 근거 표시.
LIVE-T02: 오래 걸린 revision N이 N+1 뒤에 완료되어도 N+1 유지.
LIVE-T03: 프로젝트·앱·환경 전환 중 이전 이벤트가 도착해도 교차 반영 0건.
LIVE-T04: 확장 권한 만료·탭 종료·서버 재시작 후 stale 표시와 새 epoch 재동기화.
LIVE-T05: 초당 다수 변경·무한 애니메이션에서 큐 상한·취소·최신 상태 유지.
LIVE-T06: 폰트·전역 토큰 변경이 영향 요소 전체를 무효화; 단순 DOM mutation 부재도 처리.
LIVE-T07: 이미지 1장과 DOM 2번째 revision을 섞으면 거부.
LIVE-T08: 빠른 검사 후 LLM 실패가 기존 측정 결과를 삭제하지 않음.
LIVE-T09: 오버레이 변화가 다시 수집을 일으키는 자기 루프가 없음.
LIVE-T10: 반복 100회 지연의 p50/p95/max와 오류율 기록; 미달을 완료로 보고하지 않음.
