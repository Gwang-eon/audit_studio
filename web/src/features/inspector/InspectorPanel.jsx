import React, { useMemo, useState } from 'react';
import { Code, Group, SimpleGrid, Stack, Text } from '@lucian-seo/lucian-ui/common';
import { Card, Disclosure, EmptyState, Tabs } from '@lucian-seo/lucian-ui/composed';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Box, Plus, Ruler } from 'lucide-react';
import { Badge, Button } from '../../components/Primitives.jsx';
import { ElementDetails } from './ElementDetails.jsx';
import { analyzeRedlineSpec } from '../canvas/redline-audit.js';
import { createTranslator } from '../../i18n.js';

const COMPARISON_LABELS = {
  new: '신규',
  remaining: '남음',
  resolved: '해소 확인',
  'needs-review': '재확인 필요',
};

const CONFIDENCE_LABELS = {
  high: '확정 위반',
  medium: '토큰·배치 이탈',
  low: '검토 후보',
};

function getElementDepth(element, elements) {
  let depth = 0;
  let parent = element.parentId;
  while (parent && depth < 5) {
    depth += 1;
    parent = elements.find(item => item.id === parent)?.parentId;
  }
  return depth;
}

export function InspectorPanel({
  lang = 'ko',
  mode = 'audit',
  project,
  run,
  screen,
  tab,
  filter,
  counts,
  displayedFindings,
  selected,
  selectedElement,
  compareElement,
  activeRuleId,
  highlightSpec,
  busy,
  onChangeTab,
  onChangeFilter,
  onSelectElement,
  onHoverRule,
  onHighlightSpec,
  onRegisterTokenRule,
  onTriageFinding,
  onAddAllowlist,
  onOpenTemplates,
  onOpenRemediateModal,
  onApplyPattern,
  onOpenPatternOverride,
  onPreviewCss,
  onRegisterActionState,
  onOpenPinModal,
  onOpenReviewModal,
}) {
  const t = createTranslator(lang);
  const [diffFilter, setDiffFilter] = useState('all');
  const [showWaived, setShowWaived] = useState(false);
  const [gridUnit, setGridUnit] = useState(4);
  const [redlineSection, setRedlineSection] = useState('spacing');
  const tokenResults = run?.tokenResults || [];
  const redlineAudit = useMemo(
    () =>
      analyzeRedlineSpec(run?.elements || [], {
        gridUnit,
        cssVariables: run?.cssVariables || [],
        libraries: project?.libraries || [],
        allowlist: project?.allowlist || [],
      }),
    [run?.elements, run?.cssVariables, project?.libraries, project?.allowlist, gridUnit]
  );
  const waivedFindingsCount = (displayedFindings || []).filter(
    f => f.status === 'waived' || f.triage === 'false-positive'
  ).length;
  const visibleFindings = showWaived
    ? displayedFindings
    : (displayedFindings || []).filter(
        f => f.status !== 'waived' && f.triage !== 'false-positive'
      );
  const comparisonItems = run?.comparison?.items || [];
  const diffCounts = comparisonItems.reduce(
    (acc, item) => {
      acc[item.change] = (acc[item.change] || 0) + 1;
      return acc;
    },
    { resolved: 0, new: 0, remaining: 0, 'needs-review': 0 }
  );
  const filteredDiffItems =
    diffFilter === 'all'
      ? comparisonItems
      : comparisonItems.filter(item => item.change === diffFilter);
  const jumpToSelector = selector => {
    const target = (run?.elements || []).find(el => el.selector === selector);
    if (target) onSelectElement?.(target.id);
  };
  const tokenPass = tokenResults.filter(t => t.status === 'pass').length;
  const tokenFail = tokenResults.filter(t => t.status === 'fail').length;
  const tokenUntested = tokenResults.filter(t => t.status !== 'pass' && t.status !== 'fail').length;

  const modeTabs =
    mode === 'redline'
      ? [
          { value: 'redlines', label: t('tabRedlines') },
          { value: 'elements', label: t('tabElements') },
        ]
      : [
          { value: 'findings', label: t('tabFindings') },
          { value: 'checks', label: t('tabChecks') },
        ];

  const activeTab = modeTabs.some(item => item.value === tab) ? tab : modeTabs[0].value;

  return (
    <aside className="inspector">
      <div className="inspector-heading">
        <Text as="h2" size="sm" weight="semibold">
          {mode === 'redline' ? 'Redline Spec' : 'UX Audit'}
        </Text>
        <Text size="xs" tone="muted">
          {mode === 'redline' ? 'BOX & TOKENS' : 'EVIDENCE FIRST'}
        </Text>
      </div>

      {mode === 'audit' ? (
        <SimpleGrid columns={4} gap={0} className="stat-grid">
          {[
            ['P0', 'Blocker', 'danger'],
            ['P1', 'Major', 'warning'],
            ['P2', 'Minor', 'accent'],
          ].map(([key, label, tone]) => (
            <div className="stat-cell" key={key}>
              <Text as="strong" size="lg" weight="semibold" tone={tone} numeric>
                {run ? counts[key] : '—'}
              </Text>
              <Text size="xs" tone="muted">
                {key} {label}
              </Text>
            </div>
          ))}
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" numeric>
              {run ? run.checks.filter(item => item.status === 'not-tested').length : '—'}
            </Text>
            <Text size="xs" tone="muted">
              {t('untested')}
            </Text>
          </div>
        </SimpleGrid>
      ) : (
        <SimpleGrid columns={4} gap={0} className="stat-grid">
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="danger" numeric>
              {run ? redlineAudit.summary.offGridGroups : '—'}
            </Text>
            <Text size="xs" tone="muted">
              {gridUnit}px 이탈
            </Text>
          </div>
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="warning" numeric>
              {run ? redlineAudit.summary.typeScaleCount : '—'}
            </Text>
            <Text size="xs" tone="muted">
              타입 스케일
            </Text>
          </div>
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="accent" numeric>
              {run ? redlineAudit.summary.colorCount : '—'}
            </Text>
            <Text size="xs" tone="muted">
              실측 컬러
            </Text>
          </div>
          <div className="stat-cell">
            <Text
              as="strong"
              size="lg"
              weight="semibold"
              tone={tokenFail ? 'danger' : 'success'}
              numeric
            >
              {run ? `${tokenPass}/${tokenResults.length}` : '—'}
            </Text>
            <Text size="xs" tone="muted">
              토큰 기준
            </Text>
          </div>
        </SimpleGrid>
      )}

      <Tabs
        label={mode === 'redline' ? t('panelRedlineTitle') : t('panelAuditTitle')}
        variant="underline"
        size="sm"
        fitted
        value={activeTab}
        onValueChange={onChangeTab}
        className="inspector-tabs-root"
        tabs={modeTabs}
      >
        <div className="inspector-body">
          {!run ? (
            <div>
              <EmptyState
                icon={mode === 'redline' ? Ruler : Box}
                size="sm"
                title={t('beforeMeasure')}
                description={
                  mode === 'redline' ? t('beforeMeasureRedline') : t('beforeMeasureAudit')
                }
              />
              {mode === 'audit' && (
                <div className="evidence-legend">
                  <StatusDot label={t('legendFail')} tone="danger" size="sm" />
                  <StatusDot label={t('legendReview')} tone="warning" size="sm" />
                  <StatusDot label={t('legendUntested')} tone="neutral" size="sm" />
                </div>
              )}
            </div>
          ) : activeTab === 'findings' ? (
            <>
              <Group gap={1} wrap="wrap">
                {['all', 'P0', 'P1', 'P2'].map(value => (
                  <Button
                    key={value}
                    variant={filter === value ? 'solid' : 'outline'}
                    tone={filter === value ? 'accent' : 'neutral'}
                    aria-pressed={filter === value}
                    onClick={() => onChangeFilter(value)}
                  >
                    {value === 'all' ? '전체' : value}
                  </Button>
                ))}
                {waivedFindingsCount > 0 && (
                  <Button
                    size="sm"
                    variant={showWaived ? 'solid' : 'ghost'}
                    tone="neutral"
                    onClick={() => setShowWaived(v => !v)}
                  >
                    {showWaived
                      ? `오탐 숨기기 (${waivedFindingsCount})`
                      : `오탐 보기 (${waivedFindingsCount})`}
                  </Button>
                )}
              </Group>
              <Text as="p" size="xs" tone="muted">
                확정 위반·토큰/배치 이탈·검토 후보를 구분해 표시합니다. 오탐은 예외 승인해 다음 수집부터 제외할 수 있습니다.
              </Text>

              {run.comparison?.comparable && comparisonItems.length > 0 && (
                <Card variant="outlined" padding="sm" className="finding-card">
                  <div className="finding-tags">
                    <Text as="strong" size="xs" weight="semibold">
                      직전 검수 대비 회귀 요약
                    </Text>
                    <Text size="xs" tone="muted" className="finding-source">
                      해소 {diffCounts.resolved} · 신규 {diffCounts.new} · 남음 {diffCounts.remaining} · 재확인 {diffCounts['needs-review']}
                    </Text>
                  </div>
                </Card>
              )}

              {visibleFindings.map(finding => (
                <Card
                  id={`finding-${finding.id}`}
                  variant="outlined"
                  padding="sm"
                  className="finding-card"
                  key={finding.id}
                >
                  <div className="finding-tags">
                    <Badge value={finding.severity} shape="rounded" />
                    <Badge value={finding.status} />
                    {finding.confidence && (
                      <Code>{CONFIDENCE_LABELS[finding.confidence] || finding.confidence}</Code>
                    )}
                    {finding.triage === 'confirmed' && (
                      <Text size="xs" weight="semibold" tone="danger">
                        정탐 확정
                      </Text>
                    )}
                    <Text size="xs" tone="muted" className="finding-source">
                      {finding.source}
                    </Text>
                  </div>

                  <Text as="h3" size="sm" weight="semibold">
                    {finding.title}
                  </Text>

                  <button
                    type="button"
                    className="selector-button"
                    onClick={() => {
                      const el = run.elements.find(item => item.selector === finding.selector);
                      if (el) onSelectElement(el.id);
                    }}
                  >
                    {finding.selector}
                  </button>

                  <dl className="kv-list">
                    <div className="kv-row">
                      <dt>실측</dt>
                      <dd>{finding.actual}</dd>
                    </div>
                    <div className="kv-row">
                      <dt>기준</dt>
                      <dd>{finding.expected}</dd>
                    </div>
                  </dl>

                  {finding.remediationNote && (
                    <div className="gap-result">
                      <Text as="strong" size="xs" weight="semibold">
                        보정 지시
                      </Text>
                      <Text as="p" size="xs">
                        {finding.remediationNote}
                      </Text>
                    </div>
                  )}

                  <Group gap={1} wrap="wrap">
                    {finding.triage !== 'confirmed' && (
                      <Button
                        size="sm"
                        variant="soft"
                        tone="danger"
                        disabled={!!busy}
                        onClick={() => onTriageFinding?.(finding, 'confirmed', false)}
                      >
                        정탐 확정
                      </Button>
                    )}
                    {finding.triage !== 'false-positive' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => onTriageFinding?.(finding, 'false-positive', true)}
                      >
                        오탐 · 예외 승인
                      </Button>
                    )}
                  </Group>

                  <Disclosure summary="개선 방향 · 보정" plain>
                    <div className="finding-details">
                      <Code block>{finding.remediationNote || finding.suggestion}</Code>
                      <Button onClick={() => onOpenRemediateModal?.(finding)}>
                        보정 지시 작성·수정
                      </Button>
                      {finding.helpUrl && (
                        <a href={finding.helpUrl} target="_blank" rel="noreferrer">
                          검수 기준 보기 ↗
                        </a>
                      )}
                      {finding.css && (
                        <Button disabled={!!busy} onClick={() => onPreviewCss(finding.id)}>
                          CSS 미리보기 · 선택 자동화
                        </Button>
                      )}
                    </div>
                  </Disclosure>
                </Card>
              ))}

              {!visibleFindings.length && (
                <Text as="p" size="xs" tone="muted">
                  {waivedFindingsCount > 0
                    ? `활성 이슈가 없습니다 (오탐·예외 승인 ${waivedFindingsCount}건).`
                    : '이 필터에 해당하는 검수 의견이 없습니다. 미검증 항목은 체크리스트에서 확인하세요.'}
                </Text>
              )}
            </>
          ) : activeTab === 'checks' ? (
            <>
              {run.patternMatch && (
                <Card variant="outlined" padding="sm" className="finding-card">
                  <div className="finding-tags">
                    <Text as="strong" size="xs" weight="semibold">
                      화면 패턴 매칭
                    </Text>
                    <span className="finding-source">
                      <Badge value={run.patternMatch.assigned ? run.patternMatch.status : 'not-tested'} />
                    </span>
                  </div>

                  {run.patternMatch.assigned ? (
                    <>
                      <Text size="sm" weight="semibold">
                        {run.patternMatch.label}
                        {run.patternMatch.hasOverride ? ' · 보정됨' : ''}
                      </Text>
                      {run.patternMatch.projectNote && (
                        <Text size="xs" tone="muted">
                          {run.patternMatch.projectNote}
                        </Text>
                      )}
                      <div className="token-qa-list">
                        {(run.patternMatch.slots || []).map(slot => (
                          <div className="finding-tags" key={slot.id}>
                            <Text size="xs">
                              {slot.label}
                              {slot.excluded ? ' (예외)' : ` (${slot.matchedCount})`}
                            </Text>
                            <span className="finding-source">
                              <Badge value={slot.status} />
                            </span>
                          </div>
                        ))}
                      </div>
                      {(run.patternMatch.layoutChecks || []).length > 0 && (
                        <div className="token-qa-list">
                          <Text as="strong" size="xs" weight="semibold">
                            요소별 공간 배치 규칙
                          </Text>
                          {run.patternMatch.layoutChecks.map(lc => (
                            <div className="finding-tags" key={lc.id}>
                              <Text size="xs">{lc.label}</Text>
                              <span className="finding-source">
                                <Badge value={lc.status} />
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <Button
                        variant="soft"
                        onClick={() => onOpenPatternOverride?.(run.patternMatch)}
                      >
                        프로젝트 패턴 규칙 보정
                      </Button>
                    </>
                  ) : (
                    <>
                      <Text size="xs" tone="muted">
                        아직 화면 패턴이 지정되지 않았습니다. DOM 구조 기반 추천 패턴을 선택하거나 왼쪽 패널에서 지정하세요.
                      </Text>
                      {(run.patternMatch.candidates || []).map(cand => (
                        <div className="finding-tags" key={cand.patternId}>
                          <div>
                            <Text as="strong" size="xs" weight="semibold">
                              {cand.label}
                            </Text>
                            <Text as="div" size="xs" tone="muted">
                              {cand.reasons.join(' · ')}
                            </Text>
                          </div>
                          <span className="finding-source">
                            <Button
                              variant="soft"
                              tone="accent"
                              onClick={() => onApplyPattern?.(screen.id, cand.patternId)}
                            >
                              적용
                            </Button>
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </Card>
              )}

              <Text as="p" size="xs" tone="muted">
                자동 검사는 일부 접근성·레이아웃 기준만 다룹니다. 수동 항목에 근거를 기록해 판정을 확정하세요.
              </Text>
              {run.checks.map((check, index) => (
                <div className="check-row" key={`${check.id}-${index}`}>
                  <div>
                    <Text as="strong" size="xs" weight="semibold">
                      {check.name}
                    </Text>
                    <Text size="xs" tone="muted">
                      {check.source || 'system'}
                    </Text>
                    {check.note && (
                      <Text as="p" size="xs" tone="muted">
                        {check.note}
                      </Text>
                    )}
                  </div>
                  <Badge value={check.status} />
                  {check.source === 'manual' && (
                    <Button variant="ghost" onClick={() => onOpenReviewModal(check)}>
                      근거 기록
                    </Button>
                  )}
                </div>
              ))}

              {run.comparison && (
                <Card variant="outlined" padding="sm" className="finding-card">
                  <div className="finding-tags">
                    <Text as="strong" size="xs" weight="semibold">
                      이전 검수와 회귀 비교
                    </Text>
                    <Text size="xs" tone="muted" className="finding-source">
                      {run.comparison.comparable ? `${comparisonItems.length}건` : '비교 불가'}
                    </Text>
                  </div>
                  <Text as="p" size="xs" tone="muted">
                    {run.comparison.reason || '동일 URL·상태·뷰포트·정책 기준 비교 결과입니다.'}
                  </Text>
                  {run.comparison.comparable && comparisonItems.length > 0 && (
                    <>
                      <Group gap={1} wrap="wrap">
                        {[
                          ['all', `전체 (${comparisonItems.length})`],
                          ['new', `신규 (${diffCounts.new})`],
                          ['resolved', `해소 (${diffCounts.resolved})`],
                          ['needs-review', `재확인 (${diffCounts['needs-review']})`],
                          ['remaining', `남음 (${diffCounts.remaining})`],
                        ].map(([key, label]) => (
                          <Button
                            key={key}
                            size="sm"
                            variant={diffFilter === key ? 'solid' : 'outline'}
                            tone={diffFilter === key ? 'accent' : 'neutral'}
                            onClick={() => setDiffFilter(key)}
                          >
                            {label}
                          </Button>
                        ))}
                      </Group>
                      <Stack gap={1}>
                        {filteredDiffItems.map((item, index) => (
                          <div className="finding-tags" key={`${item.ruleId}-${item.selector}-${index}`}>
                            <Text as="span" size="xs">
                              <strong>{COMPARISON_LABELS[item.change] || item.change}</strong> ·{' '}
                              <Code>{item.ruleId}</Code> · {item.selector}
                            </Text>
                            {(run.elements || []).some(el => el.selector === item.selector) && (
                              <span className="finding-source">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => jumpToSelector(item.selector)}
                                >
                                  위치
                                </Button>
                              </span>
                            )}
                          </div>
                        ))}
                      </Stack>
                    </>
                  )}
                </Card>
              )}
            </>
          ) : activeTab === 'redlines' ? (
            <>
              <Card variant="outlined" padding="sm">
                <Text size="xs" tone="muted">
                  기준 토큰 <strong>{redlineAudit.baselineTokenCount}개</strong> (:root CSS 변수 + 등록 라이브러리) 대조 중
                  {redlineAudit.summary.waivedSpacingCount > 0
                    ? ` · 예외 승인 ${redlineAudit.summary.waivedSpacingCount}건 제외`
                    : ''}
                </Text>
              </Card>
              <Group gap={1} wrap="wrap">
                {[
                  ['spacing', `스페이싱 (${redlineAudit.spacingIssues.length})`],
                  ['typography', `타이포 (${redlineAudit.typography.length})`],
                  ['colors', `컬러 (${redlineAudit.colors.length})`],
                  ['tokens', `토큰 기준 (${tokenResults.length})`],
                ].map(([key, label]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={redlineSection === key ? 'solid' : 'outline'}
                    tone={redlineSection === key ? 'accent' : 'neutral'}
                    onClick={() => {
                      setRedlineSection(key);
                      onHighlightSpec?.(null);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </Group>

              {redlineSection === 'spacing' && (
                <>
                  <div className="finding-tags">
                    <Text as="span" size="xs" tone="muted">
                      {gridUnit}px 그리드에서 0.5px 이상 벗어난 padding/gap/margin
                    </Text>
                    <Group gap={1} className="finding-source">
                      {[4, 8].map(unit => (
                        <Button
                          key={unit}
                          size="sm"
                          variant={gridUnit === unit ? 'solid' : 'outline'}
                          tone={gridUnit === unit ? 'accent' : 'neutral'}
                          onClick={() => setGridUnit(unit)}
                        >
                          {unit}px
                        </Button>
                      ))}
                    </Group>
                  </div>
                  {redlineAudit.spacingIssues.length > 0 ? (
                    <Stack gap={2}>
                      {redlineAudit.spacingIssues.map(issue => {
                        const isActive = highlightSpec?.id === issue.id;
                        return (
                          <Card
                            key={issue.id}
                            variant="outlined"
                            padding="sm"
                            selected={isActive}
                            className="token-qa-card"
                            onClick={() =>
                              onHighlightSpec?.(
                                isActive
                                  ? null
                                  : {
                                      id: issue.id,
                                      ids: issue.elementIds,
                                      label: `${issue.property}: ${issue.actual}`,
                                    }
                              )
                            }
                          >
                            <div className="finding-tags">
                              <Text as="strong" size="xs" weight="semibold">
                                {issue.property}: {issue.actual}
                              </Text>
                              <span className="finding-source">
                                <Badge value="review" />
                              </span>
                            </div>
                            <Text size="xs" tone="muted">
                              권장 {issue.nearestToken ? `${issue.nearestToken} (${issue.nearestPx}px)` : `${gridUnit}px 배수 (${issue.nearestPx}px)`} (
                              {issue.deltaPx > 0 ? `+${issue.deltaPx}` : issue.deltaPx}px) ·{' '}
                              {issue.elementIds.length}개 요소
                            </Text>
                            <div className="finding-tags">
                              <Code>{issue.sampleSelector}</Code>
                              <button
                                type="button"
                                className="inline-rule-btn finding-source"
                                onClick={e => {
                                  e.stopPropagation();
                                  onAddAllowlist?.({
                                    ruleId: issue.ruleId,
                                    selector: '*',
                                    reason: `의도된 스페이싱 값 (${issue.property}: ${issue.actual})`,
                                  });
                                }}
                              >
                                예외 승인
                              </button>
                            </div>
                          </Card>
                        );
                      })}
                    </Stack>
                  ) : (
                    <Card variant="outlined" padding="sm">
                      <Text size="xs" tone="success" weight="semibold">
                        {gridUnit}px 스페이싱 그리드 이탈 요소가 없습니다.
                      </Text>
                    </Card>
                  )}
                </>
              )}

              {redlineSection === 'typography' && (
                <>
                  <Text as="p" size="xs" tone="muted">
                    화면에서 실측된 폰트 크기·행간·굵기 조합입니다. 클릭 시 해당 텍스트가 캔버스에 강조됩니다.
                  </Text>
                  <Stack gap={2}>
                    {redlineAudit.typography.map(item => {
                      const isActive = highlightSpec?.id === item.id;
                      return (
                        <Card
                          key={item.id}
                          variant="outlined"
                          padding="sm"
                          selected={isActive}
                          className="token-qa-card"
                          onClick={() =>
                            onHighlightSpec?.(
                              isActive
                                ? null
                                : { id: item.id, ids: item.elementIds, label: item.fontSize }
                            )
                          }
                        >
                          <div className="finding-tags">
                            <Text as="strong" size="xs" weight="semibold">
                              {item.fontSize} / {item.lineHeight} · w{item.fontWeight}
                            </Text>
                            <Text size="xs" tone="muted" className="finding-source">
                              {item.elementIds.length}곳
                            </Text>
                          </div>
                          {item.fontFamily && (
                            <Text size="xs" tone="muted">
                              {item.fontFamily}
                              {item.lineHeightRatio ? ` · 행간 비율 ${item.lineHeightRatio}x` : ''}
                            </Text>
                          )}
                          {item.warning && (
                            <Text size="xs" tone="warning" weight="semibold">
                              ⚠ {item.warning}
                            </Text>
                          )}
                        </Card>
                      );
                    })}
                  </Stack>
                </>
              )}

              {redlineSection === 'colors' && (
                <>
                  <Text as="p" size="xs" tone="muted">
                    실측 텍스트·배경 컬러 팔레트입니다. 스와치 클릭 시 해당 색상을 쓰는 모든 요소가 강조됩니다.
                  </Text>
                  <Stack gap={2}>
                    {redlineAudit.colors.map(item => {
                      const isActive = highlightSpec?.id === item.id;
                      return (
                        <Card
                          key={item.id}
                          variant="outlined"
                          padding="sm"
                          selected={isActive}
                          className="token-qa-card"
                          onClick={() =>
                            onHighlightSpec?.(
                              isActive
                                ? null
                                : { id: item.id, ids: item.elementIds, label: item.hex }
                            )
                          }
                        >
                          <div className="finding-tags">
                            <span className="swatch-row">
                              <span
                                className="color-chip color-chip-lg"
                                style={{ backgroundColor: item.raw }}
                                aria-hidden="true"
                              />
                              <Text as="strong" size="xs" weight="semibold">
                                {item.hex}
                              </Text>
                            </span>
                            <Text size="xs" tone="muted" className="finding-source">
                              {item.matchedToken ? `${item.matchedToken} · ` : '비토큰 · '}
                              {item.kind === 'text' ? '텍스트' : '배경'} · {item.elementIds.length}곳
                            </Text>
                          </div>
                        </Card>
                      );
                    })}
                  </Stack>
                </>
              )}

              {redlineSection === 'tokens' && (
                <>
                  <Text as="p" size="xs" tone="muted">
                    토큰 항목에 마우스를 올리면 캔버스에 실측±오차 레드라인이 강조됩니다. 요소 탭에서 속성을 원클릭으로 기준으로 추가할 수도 있습니다.
                  </Text>
                  {tokenResults.length > 0 ? (
                    <Stack gap={2}>
                      {tokenResults.map(token => {
                        const failCount = (token.matches || []).filter(m => !m.pass).length;
                        const sample =
                          (token.matches || []).find(m => !m.pass) || (token.matches || [])[0];
                        const isActive = activeRuleId === token.id;
                        return (
                          <Card
                            key={token.id}
                            variant="outlined"
                            padding="sm"
                            selected={isActive}
                            className="token-qa-card"
                            onMouseEnter={() => onHoverRule?.(token.id)}
                            onMouseLeave={() => onHoverRule?.('')}
                            onClick={() => onHoverRule?.(isActive ? '' : token.id)}
                          >
                            <div className="finding-tags">
                              <Text as="strong" size="xs" weight="semibold">
                                {token.name}
                              </Text>
                              <span className="finding-source">
                                <Badge value={token.status} />
                              </span>
                            </div>
                            <Code>{token.selector}</Code>
                            <dl className="kv-list">
                              <div className="kv-row">
                                <dt>기준</dt>
                                <dd>
                                  {token.property}: <strong>{token.expected}</strong> (±{token.tolerance}px)
                                </dd>
                              </div>
                              <div className="kv-row">
                                <dt>실측</dt>
                                <dd>
                                  {sample
                                    ? `${sample.actual} (${token.matches.length}개 매칭${
                                        failCount ? `, ${failCount}건 오차` : ''
                                      })`
                                    : token.reason || '매칭 요소 없음'}
                                </dd>
                              </div>
                            </dl>
                          </Card>
                        );
                      })}
                    </Stack>
                  ) : (
                    <EmptyState
                      icon={Ruler}
                      size="sm"
                      title="등록된 레드라인 토큰이 없습니다"
                      description="프리셋을 불러오거나 요소 탭의 +기준 버튼으로 실측 속성을 바로 등록하세요."
                      actions={
                        <Button primary iconStart={Plus} onClick={onOpenTemplates}>
                          검증 템플릿 선택
                        </Button>
                      }
                    />
                  )}
                  {tokenResults.length > 0 && (
                    <Button variant="soft" tone="accent" iconStart={Plus} onClick={onOpenTemplates}>
                      레드라인 기준 추가 · 프리셋 관리
                    </Button>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <Text as="p" size="xs" tone="muted">
                캔버스에서 요소를 호버하면 간격·패딩을 즉시 확인하고, 클릭 후 다른 요소를 호버하면 두 요소 간 거리를 측정합니다.
              </Text>
              {selectedElement && (
                <ElementDetails
                  element={selectedElement}
                  compare={compareElement}
                  onPin={onOpenPinModal}
                  onRegisterTokenRule={onRegisterTokenRule}
                />
              )}
              <div className="element-tree">
                {run.elements.map(element => (
                  <button
                    type="button"
                    className={selected === element.id ? 'active' : ''}
                    key={element.id}
                    style={{ paddingLeft: 12 + getElementDepth(element, run.elements) * 12 }}
                    onClick={event => onSelectElement(element.id, event.shiftKey)}
                  >
                    <Code>{element.role || element.tag}</Code>
                    <span>{element.name || element.component || element.selector}</span>
                  </button>
                ))}
              </div>

              {run.actions.length > 0 && (
                <div className="actions-list">
                  <Text as="h3" size="sm" weight="semibold">
                    발견한 메뉴·탭 상태
                  </Text>
                  <Text as="p" size="xs" tone="muted">
                    앱에서 직접 상태를 연 뒤 확장으로 수집하거나, 이 동작을 선택 자동화 상태로 등록하세요.
                  </Text>
                  {run.actions.map((action, index) => (
                    <Button
                      key={index}
                      fullWidth
                      iconStart={Plus}
                      onClick={() => onRegisterActionState(action, screen)}
                    >
                      {action.name || action.selector}
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Tabs>
    </aside>
  );
}
