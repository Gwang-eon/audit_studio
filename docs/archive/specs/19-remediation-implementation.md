# 해결안 적용과 검증 범위

개정일: 2026-12-05 / 상태: 부분 구현, 전체 제품 수용·공개 전

[문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md) · [적대적 검증](16-adversarial-assessment.md) · [캔버스 계약](18-floating-panels-and-canvas.md)

## 1. 수정 범위와 수용하지 않은 결과

수집·판정 경계의 반례와 이동·접기 패널을 수정했다. 이후 사용자가 지적한 상단 과다 점유와 잘못된 모바일 검증 대상을 추가 교정했다. Studio 자체를 390×844로 줄여 검사한 기록은 대상 앱의 모바일 검수 증거가 아니다. 해당 이미지·결과는 `output/playwright/rejected-header-layout/`에 보존했다. 기존 AGENTS.md와 참조 HTML은 변경하지 않았다.

## 2. 실제 코드 반영

| 영역 | 반영 내용 | 제한 |
| --- | --- | --- |
| 수집 입력 | 요소·viewport·배율의 유한값/범위·중복 ID·측정 개수 검사 | 전체 Capture 0.2와 revision/정제 계약 통합 전 |
| 규칙 판정 | 서버 등록 expected/tolerance로 재계산; 누락 규칙 미검증, 중복/미등록 거부; 디코딩 중 정책 변경 시 거부 | collector actual 자체의 진실성은 보장하지 않음 |
| 이미지 | pngjs 전체 디코딩·CRC·48M 픽셀/18MB 제한·5초 worker 제한·동시 2개·raster/bounds 정합·SHA256 | 이미지/DOM 시간 일치·가상 목록 완전성·마스킹 미검증 |
| 판정·재검증 | unknown/incomplete/stale 보수 집계; project/context 비교; 안정 키·변경 근거·관련 측정 없는 소실은 needs-review | 환경 지문·변경 근거의 전체 수집/UI 입력 아직 미구현 |
| 라이브러리 | canonical package root·파일 열기/크기/동일 파일 확인, 외부 CSS symlink 거부 | 별도 외부 root 허용 흐름 미구현; 악성 호스트 OS 방어 주장 아님 |
| 배포 | local 외 profile 시작 거부 | 공유 서버 인증·ACL 구현 아님 |
| 패널 | canvas 안 레이어, 이동·크기·접기·닫기·전체 숨김/복원·위치 복구·키보드·프로젝트별 위치 저장 | 자동 가림 감지·pan 되돌리기·다중 모니터 검증 전 |
| 작업실 | 52px 상단+44px 작업 바; 대상 viewport와 표시 배율 분리; 긴 캡처 내부 스크롤 | 현재 캡처 뷰이며 대상 앱 직접 조작/스트림 아님; 수집 상한 4000×12000 CSS px 초과는 부분 캡처 표시 |

코드: [입력/이미지 검사](../../src/capture-validation.mjs), [서버](../../src/server.mjs), [판정·비교](../../src/store.mjs), [패널](../../web/src/FloatingPanel.jsx), [작업실](../../web/src/main.jsx).

## 3. 실행 증거

- `npm run build`: 성공. 실행 가능 번들 생성 증거이며 UI 품질 승인 아님.
- `npm test`: 22건 통과. [경계 회귀](../../tests/boundaries.test.mjs) 포함.
- `node docs/specs/contracts/adversarial_current.mjs`: 13건 통과. [수정 후 기록](evidence/adversarial-after-remediation.json). 이전 10실패/3통과 기록은 보존한다.
- ADV-09 기준 변경: 로컬 bootstrap 반환을 제거하는 대신 shared profile 시작을 거부한다. 다중 사용자 서비스 인증이 완성됐다고 해석하지 않는다.
- `npm run test:e2e`: Chromium 145.0.7632.6에서 합성 업무 fixture의 실제 수집·UI 조작 통과. [측정 원시값](../../output/playwright/remediation-ui.json).
- 최초 모바일 검사에서 PNG가 viewport 높이에 잘려 저장 bounds와 불일치했다. screenshot 호출의 문서 전체 캡처 옵션을 수정한 후 PNG 390×1307, 실제 viewport 390×844, 스크롤 끝 463+844=1307을 확인했다.

| 관측 | 실제 값 | 의미 |
| --- | --- | --- |
| Studio 1440×1000 | 상단 96px, 캔버스 904px/90.4% | 전역 바 두 줄 외 공간을 캔버스에 배정 |
| Studio 1280×900 | 상단 96px, 캔버스 804px/89.3%, 툴바 overflow 없음 | 데스크톱 창 크기별 공간 확인 |
| 대상 모바일 | UI 요청/저장 viewport 390×844, 표시 100%=390×844 | Studio 폭 1440 유지, 대상 브라우저만 변경 |
| 실제 반응형 배치 | desktop nav 숨김/mobile menu 표시; 카드 x=16 동일, y=171.78→341.77 | 데스크톱 이미지 축소가 아닌 CSS 재배치 |
| 긴 문서 | PNG/문서 높이 1307, viewport 높이 844, scrollTop 끝 463 | 수집 범위 안의 하단 접근 가능 |
| 패널/배율 | 이동·접기·전체 숨김·입력·위치 복원·100/200% overlay 크기 확인 | 기능 회귀 증거, 전체 사용성 승인 아님 |

화면 근거: [데스크톱 1440](../../output/playwright/visual-review/compact-desktop-1440.png), [데스크톱 1280](../../output/playwright/visual-review/compact-desktop-1280.png), [모바일 대상과 패널](../../output/playwright/visual-review/mobile-target-panels.png), [패널 숨김](../../output/playwright/visual-review/mobile-target-full.png), [문서 하단](../../output/playwright/visual-review/mobile-target-bottom.png).

## 4. 수용 범위와 남은 증거

위 수치는 합성 업무 화면과 해당 Chromium 버전에서 얻었다. 실제 모바일 Safari·touch·인증된 외부 업무 화면의 결과로 확대하지 않는다. [브라우저 검사](../../scripts/smoke.mjs)의 결과와 스크린샷을 사용하며, 단순 이미지 축소나 Studio 창 축소는 대체 증거가 아니다.

실제 고객 프로젝트, 28개 패턴·128종 전체 규칙, 실시간 revision/성능, 공유 배포·권한, 전수 시각/사용성 검증은 남아 있다. 합성 fixture에서 통과한 기능만 좁게 보고하고 R1 전체 공개 완료로 표시하지 않는다.
