# 캔버스, 좌표계 및 증거 수집 명세

버전: 0.2 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

이 문서의 동작 계약은 구현 목표이며 현재 기능 통과를 뜻하지 않는다. 사용자 확정 요구와 구체 설계 제안을 구분한다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 화면 크기와 표시 크기

대상 viewport는 캡처 조건이다. Studio 패널의 남은 너비는 표시 영역이다. 대상 1920×1080 화면을 작은 창에서 볼 때 fit은 이미지를 균일 축소하며 대상 앱을 다시 좁은 뷰포트로 렌더링하지 않는다. 100%는 대상 CSS px와 캔버스 표시 CSS px가 1:1인 모드다. 실제 디스플레이 물리 px와 혼동하지 않는다.

캔버스는 모든 캡처 가장자리 접근, fit/100%/줌/팬, 패널 접기·폭 조절, 키보드 이동, 선택 대상 맞춤, 레드라인/주석 표시를 제공한다. 스크롤·팬 한계를 이미지 경계에 고정해 주석이 접근 불가하게 되지 않도록 외곽 여유 영역을 둔다. 세부 여유 값은 UI 토큰으로 관리한다.

정보 패널은 사용자 요구에 따라 캔버스 위의 이동·접기 가능한 비모달 레이어로 둔다. 패널 열기/이동이 fit을 자동 재계산하지 않는다. 화면 폭 확보와 패널 아래 가림 문제를 구분하며 명시적 숨기기·이동·선택 대상 보기로 해결한다. 상태 저장·포커스·레이어·가림·출력과 CAN-T09~12는 [18 명세](18-floating-panels-and-canvas.md)에 정의한다.

## 2. 좌표 계약

계층: frame viewport CSS 좌표 → 상위 frame 변환 → 루트 viewport CSS 좌표 → capture tile 좌표 → Studio canvas CSS 좌표. 일반 문서 흐름의 document 좌표는 viewport 좌표+scroll offset으로 계산할 수 있지만 fixed/sticky/transform/내부 스크롤은 해당 컨텍스트를 보존한다.

평면 타일의 기본 변환은 `canvasPoint = pan + zoom × (targetPoint − tileOrigin)`이며 선택 역변환은 `targetPoint = tileOrigin + (canvasPoint − pan) / zoom`이다. 이 식은 같은 target 공간으로 정규화된 점에만 적용한다. DPR은 이미지 raster↔CSS 변환에만 사용하고 측정값에 중복 곱하지 않는다.

geometry는 rect 또는 quad, frameId, scrollContextId, transformMatrix, captureRevision을 갖는다. 회전·비축정렬 요소는 bounding rect의 간격을 실제 모서리 거리로 보고하지 않는다. 필요한 transform을 수집할 수 없으면 그 관계는 미검증이다.

Capture 0.2의 rect와 quad는 이미 `frame-viewport-css` 좌표다. 이 값에 element의 transformToFrame을 다시 곱하지 않는다. transformToFrame은 수집 원점 변환의 출처 설명에만 사용한다. frame.transformToParent는 child viewport→parent viewport 변환이며 루트까지 한 번씩 합성한다. scroll offset을 이미 viewport 좌표에 반영한 뒤 다시 차감하지 않는다. 3D perspective를 6원소 affine 행렬로 근사해 확정 측정하지 않는다. 지원하지 않는 변환 관계는 unverified다.

테스트 벡터: tileOrigin=(100,200), pan=(20,30), zoom=0.5, target=(140,240)이면 canvas=(40,50). 역변환은 원래 점을 복원해야 한다. 확대 후 표시선 두께가 달라도 수치는 바뀌지 않는다.

## 3. 레드라인 표시와 상호작용

선·선택 상자는 대상 좌표에 붙이고 라벨·핸들 크기는 Studio 표시 CSS px로 유지한다. 같은 라벨이 겹치면 우선순위·외곽 배치·목록 연결을 사용한다. 숫자·단위·기준/실측/차이를 읽을 수 있어야 한다.

요소 선택과 관계 선택을 구분한다. 요소를 고르면 슬롯·상태·매핑 근거, 관계를 고르면 양 끝 경계·축·기준·오차·측정 능력을 표시한다. 클릭은 현재 capture의 geometry만 hit-test한다. 과거 이미지에 최신 geometry를 적용하지 않는다.

주석은 captureId와 좌표, 선택적 instanceKey에 연결한다. 새 실행에서 자동 이동하려면 재매칭 근거가 필요하다. DOM 순번이 바뀌었다고 이전 주석을 다른 행에 붙이지 않는다.

## 4. 긴 문서·중첩 스크롤·가상 목록

| 대상 | 수집 전략 | 표시·검증 |
| --- | --- | --- |
| 일반 긴 문서 | 타일·구간 캡처 | 구간 원점·겹침·누락 영역, 동일 revision 여부 |
| 내부 스크롤 패널 | 패널별 scrollContext와 위치별 캡처 | 페이지 스크롤과 분리된 범위 표시 |
| fixed/sticky | 구간별 실제 위치·고정 여부 | 반복 노출을 임의 병합하여 존재하지 않는 이미지로 만들지 않음 |
| 모달·드로어·팝오버 | 열린 상태 별도 capture | trigger·logicalOwner·레이어·포커스 증거 |
| 가상 목록 | 렌더된 레코드 키·총량 출처·탐색 구간 | 모든 데이터 수집과 현재 DOM 수집 구분 |
| iframe/Shadow DOM | 수집기 권한별 frame 경계 | 미접근 영역·정밀 측정 제한 표시 |

최대 이미지 크기 제한에 걸리면 타일 출력 또는 명시적인 부분 캡처로 처리한다. 임의로 하단을 자르고 full이라고 표시하지 않는다. 여러 시각에 캡처한 타일은 단일 시각 증거라고 합성하지 않는다.

## 5. 캡처 안정성과 정제

렌더 준비 신호·font readiness·이미지 상태·변경 revision을 기록한다. 시간 제한 내 안정화 실패는 unstable이며 확정 수치 판정의 사용 여부를 규칙 정책이 결정한다. 모션 검사와 정적 검사에는 서로 다른 안정화 정책을 사용한다.

민감 영역은 저장/전송 전에 정제한다. 정제 후 텍스트 길이·레이아웃이 바뀌면 원본 측정과 정제 이미지가 다를 수 있으므로 파생 관계를 명시한다. 원본 geometry와 비식별화된 fixture의 geometry를 같은 것으로 간주하지 않는다.

수집 경계에서 원문을 정제하고 서버가 payload와 artifact를 재검사한다. `redacted=true`는 송신자의 선언일 뿐 정제 통과 증거가 아니다. 정책 버전·검사 결과·마스킹 영역은 후속 artifact 계약에 포함한다. 마스킹된 영역의 색상·글리프·문구 검사는 unverified로 남기며 변경되지 않은 geometry 검사만 적용할 수 있다. 서버가 원문을 먼저 영속 저장한 후 정제하는 순서를 허용하지 않는다.

[이미지 manifest 초안](contracts/evidence-image.schema.json)은 context·바이트 hash·raster 크기·CSS bounds/scale·정제·수집 출처를 연결한다. 서버는 실제 PNG 디코딩·byte/pixel 상한과 크기 대응을 검사하고 verified 상태는 신뢰된 검사 결과로만 저장한다. client가 verified를 적었다는 이유로 승인하지 않는다. pending/rejected 증거는 공개 보고서의 검증 근거로 사용하지 않는다. 이 schema와 해시는 실제 캡처의 진실성·마스킹 품질을 자체 보장하지 않는다.

## 6. 내보내기

PNG는 전체 또는 선택 범위를 명시하고 큰 결과는 타일 manifest와 함께 제공한다. Markdown은 검수 요약·조건·범위·기준·이슈·미검증·증거 링크를 포함한다. JSON은 같은 정보를 기계 판독 가능한 schemaVersion으로 제공한다. 필터된 보고서에도 전체 판정과 표시 필터를 남긴다.

내보내기는 frozen revision을 사용한다. 출력 중 실시간 캡처가 와도 내용이 섞이지 않는다. 보고서의 이미지·측정·주석은 같은 capture에 연결되어야 한다. 파일 실패·취소·부분 성공을 표시하고 생성 요청만으로 완료 처리하지 않는다.

## 7. 수용 테스트

CAN-T01: 1920/1440/1280 대상에서 Studio 패널 열기/닫기 전후 대상 geometry 불변.
CAN-T02: 25/50/100/200% 줌과 팬 후 선택 좌표 역변환; 허용 수치 오차는 0.1 CSS px 이하(계산 테스트 목표).
CAN-T03: DPR 1/2에서 같은 CSS 거리; 이미지 위치 오차는 해당 캡처 해상도에 맞게 평가.
CAN-T04: 긴 문서 끝·모든 가장자리·부모/자식 스크롤·레이어 접근 및 미수집 범위 표시.
CAN-T05: 가상 목록 100,000개 중 렌더된 일부만 있으면 전체 통과 금지.
CAN-T06: live revision 변경 중 과거 증거 고정·주석·내보내기의 정합성.
CAN-T07: 레드라인 라벨·키보드 조작·스크롤 포커스·패널 비율의 사람 검토.
CAN-T08: 타일 누락·capture 한도·정제 영역·transform 미지원 시 그 상태를 보고.
