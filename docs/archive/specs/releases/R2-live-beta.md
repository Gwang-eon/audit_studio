# R2 — 현재 화면 실시간 검수 제한 베타

상태: planned / 공개 대상: 검증된 환경의 파일럿 사용자 / 선행: R1 accepted

[공개 계획](../14-release-roadmap.md) · [실시간 계약](../05-connectors-and-live-feedback.md)

## 사용자에게 여는 범위

관찰 시작/중지·변경 감지·증분 검사·stale 표시·결과 고정·재연결을 제공한다. 빠른 정량 검사와 과거 증거 비교를 먼저 제공하며 전체 숨은 상태를 실시간 검수한다고 표시하지 않는다. 관찰 가능한 DOM 앱·adapter·browser 조합을 지원 manifest에 제한한다.

## 작업 카드

| ID·담당 역할 | 입력·선행 | 산출물 | 수용 조건 |
| --- | --- | --- | --- |
| R2-01 연결/백엔드 | 05/09, R1 세션 | event envelope schema·producer sequence·epoch·영속 SSE cursor | 중복·역순·gap·서버/수집기/SSE 단절별 기대 상태와 fixture |
| R2-02 연결 | R2-01 | observer·전역 변화 감지·안정화·revision 일관 캡처 | LIVE-T01/06/07/09; observer 자가 루프·혼합 이미지 없음 |
| R2-03 엔진/백엔드 | R2-01/02 | 영향 무효화·우선 큐·취소·lease·backpressure | LIVE-T02/05, API-T05; 상한과 오래된 결과 거부 |
| R2-04 프런트엔드 | 승인 live 상태 시안·R2-03 | current/stale/frozen·권한/연결 상실 UI, 선택 보존 | LIVE-T03/04, UI-T05, CAN-T06; 포커스·스크롤·고정 근거 유지 |
| R2-05 QA/운영 | 통합 build·고정 성능 fixture | 지연·부하·자원·복구·회수 보고서 | LIVE-T01~10, 모든 R1 핵심 회귀 통과 |

실제 담당자는 미배정이다. schema/프로토콜이 먼저이며 현재 앱의 polling을 live 완료로 취급하지 않는다.

## 측정·수용 계획

05의 초기 목표(p95 stale 300ms, 안정화 이후 빠른 결과 2초)를 고정 환경·1,000개 이하 요소·100개 이하 규칙에서 측정한다. 정상 변경 100회 이상, 과부하·폰트 교체·테마·route·scroll·무한 애니메이션을 별도 묶음으로 기록한다. 목표가 불가능한 adapter는 지원 제한 또는 목표 개정 사유를 공개 전 검토한다.

클라이언트와 서버의 단조 시계는 직접 빼지 않는다. 클라이언트에서 관찰한 시작/표시 end-to-end와 서버 내부 구간을 각각 기록하고 correlation ID로 연결한다. 네트워크 시각 동기 오차를 성능 결과로 오인하지 않는다.

초기 부하 fixture 제안: 30분 연속 10 changes/sec, 30초 burst 100 changes/sec. 처리 큐는 session별 대기 최신 revision 1개+실행 중 1개로 병합하는 안을 검증한다. 버린 중간 변경은 superseded다. 기초 메모리·peak·종료 후 잔존과 worker 수·이벤트 보존량을 기록하고 절대 상한은 테스트 환경에 맞춰 착수 전에 고정한다. 상한이 미정이면 용량 gate를 통과할 수 없다.

## 차단·단계 회수

이전 epoch/context 결과 혼입은 즉시 관찰을 중지한다. 지연/자원 목표 위반은 live capability를 비활성화하고 R1 수동 검수로 복귀한다. 기존 증거와 이슈를 삭제하지 않으며 마지막 결과는 stale로 남긴다. R2 공개에는 UI 시각·키보드 검토도 다시 필요하다. 현재 성능·장시간·실프로젝트 검증 결과는 없다.

ADV-02의 stale PASS 처리를 실제 엔진에서 해소해야 한다. [17의 의존 범위별 무효화](../17-alternative-design-and-validation.md)는 성능 최적화 후보이며 첫 R2 gate를 대신하지 않는다. 보수적 무효화가 동작한 뒤 누락이 늘지 않는지 별도로 검증한다.
