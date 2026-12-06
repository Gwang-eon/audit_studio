# 규칙 엔진, 디자인 템플릿 및 LLM 스킬 계약

버전: 0.1 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

동작·검증 계약의 제안이며 구현 통과 기록이 아니다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 실행 책임

정량 엔진은 승인 규칙과 실제 증거를 비교한다. LLM은 구조·패턴 매핑 후보, 정보 위계·문구·업무 흐름 검토, 개선 제안을 생성한다. 사람은 불확실한 매핑·정성 판단·기준 승격을 검토한다. LLM이 없거나 실패해도 측정·범위·이슈 관리가 작동해야 한다.

## 2. 템플릿 패키지

필수 메타데이터: templateId/namespace/version/digest, source/license, supportedCapabilities, componentDefinitionRefs, patternRefs, tokenSources, ruleRefs, skillRefs, fixtures, expectedResults, compatibility, migrationNotes.

템플릿은 스타일만 복제하는 자료가 아니다. 컨테이너 anatomy, 필수 슬롯·상태, 레드라인, 동작·접근성·검사 방법, 정상·결함 사례를 포함한다. 각 규칙은 공통 역할을 실제 라이브러리 컴포넌트에 연결하는 adapter mapping을 갖는다.

등록 → 형식 검사 → 출처/충돌 검토 → 프로젝트·앱 scope에 적용 → fixture 검증 → 승인 baseline 생성 순서다. 미등록 토큰·순환 alias·지원 불가 규칙·다른 프로젝트 참조를 검출한다. 패키지 등록이 임의 npm script나 외부 코드를 실행시키지 않는다.

패키지 파일은 lexical 경로 비교만 하지 않고 승인된 package/workspace root의 real path와 대조한다. pnpm/workspace symlink처럼 필요한 외부 경로는 명시적 source root로 등록하고, 임의 symlink를 따라 읽지 않는다. 검사 후 경로 교체 경쟁과 파일 크기/개수 제한도 importer의 수용 조건이다. 전체 CSS의 첫 변수 선언만 추출한 값은 theme/selector별 조건을 잃을 수 있으므로 확정 baseline으로 자동 승격하지 않는다.

## 3. Lucian과 외부 자료

첫 묶음은 Lucian이다. KRDS는 별도 디자인 시스템/업무 패턴 템플릿 후보이고, 기존 레퍼런스의 예시 숫자는 Lucian에 자동 상속하지 않는다. 프로젝트가 KRDS를 선택하면 그 버전·적용 범위를 기준으로 한다. 디자인 시스템 두 개가 공존할 경우 scope를 구체적으로 지정한다.

DesignMotion 공개 소개에서 참고한 의도·위계·상태 완결성·폼·피드백·반응형 검토 관점은 독립적으로 작성할 스킬의 후보다. 유료 내부 스킬 원문·실제 성능·정밀 측정 능력을 확인한 것으로 간주하지 않는다. 외부 리소스의 사용·배포 조건과 출처는 패키지 manifest에 보존한다.

## 4. 검사 실행 순서

1. baseline 잠금·권한·입력 schema·capture 현재성 확인.
2. when 적용 조건을 true/false/unknown으로 평가. unknown은 해당 없음이 아님.
3. 필요한 측정 능력·범위·슬롯 매핑 확인. 부족하면 unverified+reason.
4. 기대값을 승인된 토큰/식에서 계산. 같은 DOM의 실제값으로 기대값을 만들지 않음.
5. 실측과 비교하여 pass/fail 또는 candidate 기록. 실패 증거·rule source·오차 보존.
6. 영향 범위·재실행 키를 붙여 결과 저장. issue는 별도 생명주기로 연결.

수집기의 expected/tolerance/status/pass 필드는 엔진 판정의 권위가 아니다. 서버가 잠근 baseline에서 기대값·오차·적용 조건을 가져와 actual과 비교한다. 원시 actual도 거짓일 수 있으므로 출처와 검증 수준을 기록한다. 외부 assertion을 보관하면 엔진 결과와 분리한다. 수치 기준과 측정은 유한수·허용 단위만 허용하고 NaN/Infinity/음수 tolerance를 거부한다. [결과 schema](contracts/check-result.schema.json)는 수치 중심 부분집합이며 서버 worker·권한·참조 검사를 대체하지 않는다.

수치 비교는 단위 변환 뒤 허용 오차를 적용하고 UI 표시 반올림 전에 판정한다. 글리프·경계·색상·실제 클릭 영역 등 측정 방법이 다른 규칙은 한 숫자로 대체하지 않는다. source-token 검사는 computed value 일치만으로 통과시키지 않는다.

## 5. LLM 입출력

입력 묶음: requestId, project/app/screen/state, captureRevision, baselineId, selectedSkillVersion, 필요한 이미지 crop·요소 요약, 관련 승인 규칙, 업무 목적·재현 단계, 허용된 출력 범위. 전체 DOM·세션·소스 전체를 기본 전송하지 않는다.

출력 항목: candidateId, category, title, targetRefs, evidenceRefs, violatedRuleRef 또는 heuristicRef, reasoning, uncertainty, suggestion, requiresHumanReview. 실제 수치를 인용하면 measurement ID를 붙인다. 숫자·위치를 생성해 측정 근거처럼 제시하면 검증 실패다.

출력 검증기는 스키마, 프로젝트/증거 참조, 존재하는 위치, 기준 버전, 현재성, 금지된 명령 실행 요구를 확인한다. 출력은 candidate이며 모델 자기 신뢰도만으로 fail/pass/해결을 확정하지 않는다. 페이지 텍스트·스킬 첨부문서는 데이터와 실행 지시 권한을 분리한다.

## 6. 작업 실행 정책

빠른 측정과 별도 큐를 사용한다. 요청별 deadline, 토큰/비용 상한, 최대 동시 수, 취소·재시도·멱등 키를 둔다. 같은 증거·baseline·skill/model 설정이 동일하면 캐시 가능하지만 근거 digest가 달라지면 무효화한다.

증거가 stale로 바뀌어도 과거 검토를 보존할 수 있으나 현재 화면 결과로 자동 승격하지 않는다. provider 교체 시 출력 계약은 유지하고 모델·프롬프트·스킬 버전을 기록한다. local-only 프로젝트는 외부 호출 경로를 비활성화하고 호출 실패로 대체하지 않는다.

CLI/MCP는 읽기·후보 작성·재검증 요청 권한을 분리한다. 대상 소스 수정은 별도 권한/작업으로 기록한다. 자동 수정을 지원하기 전까지 ‘개선안 생성’과 ‘수정 반영’을 UI에서 구분한다.

## 7. 평가

RULE-T01: when=false와 unknown 구분; missing slot·token cycle·부분 캡처 처리.
RULE-T02: 동일 실측값이 다른 baseline에서 다른 결과를 내되 출처 보존.
RULE-T03: 승인 예외·필수 정책 충돌이 조용히 사라지지 않음.
LLM-T01: 존재하지 않는 evidenceRef·다른 프로젝트 위치·조작된 페이지 지시를 거부.
LLM-T02: 오래된 revision 응답·timeout·비용 초과·취소가 빠른 검사 결과에 영향 없음.
LLM-T03: 정답이 알려진 정성 사례를 사람 평가와 대조; 정밀도·누락·근거 적합성·비용 보고.
LLM-T04: provider 교체와 local-only 모드에서 계약·정책 유지.

모델 제공자·호출 SDK·품질 임계값은 미결정이다. 정답 세트에서 실제 측정한 뒤 수용 기준을 잠근다.
