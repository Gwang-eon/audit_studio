import React, { useMemo, useState } from 'react';
import { Checkbox, Code, Group, SimpleGrid, Stack, Text } from '@lucian-seo/lucian-ui/common';
import { Card, Disclosure, EmptyState, Tabs } from '@lucian-seo/lucian-ui/composed';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Box, Plus, Ruler, Send } from 'lucide-react';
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
  medium: '구조·토큰 이탈',
  low: '검토 후보',
};

const AUDIENCE_LABELS = {
  pm: '기획',
  design: '디자인',
  dev: '개발',
};

const DIM_TONE = {
  good: 'success',
  attention: 'warning',
  critical: 'danger',
  untested: 'neutral',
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
  selected,
  selectedElement,
  compareElement,
  activeRuleId,
  highlightSpec,
  selectedRuleIds,
  busy,
  onChangeTab,
  onChangeFilter,
  onToggleRule,
  onOpenBrief,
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

  const ux = run?.uxAnalysis || null;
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

  const rootCauseGroups = ux?.rootCauseGroups || [];
  const filteredGroups = useMemo(() => {
    if (filter === 'P0') return rootCauseGroups.filter(g => g.severity === 'P0' || g.severity === 'P1');
    if (filter === 'P2') return rootCauseGroups.filter(g => g.severity === 'P2');
    return rootCauseGroups;
  }, [rootCauseGroups, filter]);

  const waivedItems = useMemo(
    () =>
      (run?.findings || []).filter(
        f => f.status === 'waived' || f.triage === 'false-positive'
      ),
    [run?.findings]
  );

  const highGroupCount = rootCauseGroups.filter(g => g.severity === 'P0' || g.severity === 'P1').length;
  const minorGroupCount = rootCauseGroups.filter(g => g.severity === 'P2').length;
  const waivedCount = ux?.counts?.waivedCount ?? waivedItems.length;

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

  const tokenPass = tokenResults.filter(item => item.status === 'pass').length;
  const tokenFail = tokenResults.filter(item => item.status === 'fail').length;

  const modeTabs =
    mode === 'redline'
      ? [
          { value: 'redlines', label: t('tabRedlines') },
          { value: 'elements', label: t('tabElements') },
        ]
      : [
          { value: 'findings', label: '핵심 진단' },
          { value: 'structure', label: '구조 · 배치' },
          { value: 'checks', label: '검증 체크' },
        ];

  const activeTab = modeTabs.some(item => item.value === tab) ? tab : modeTabs[0].value;
  const selectedInScreenCount = rootCauseGroups.filter(g => selectedRuleIds?.has(g.ruleId)).length;

  const failedOrReviewChecks = (run?.checks || []).filter(
    c => c.source !== 'manual' && (c.status === 'fail' || c.status === 'review')
  );
  const passedChecks = (run?.checks || []).filter(
    c => c.source !== 'manual' && c.status === 'pass'
  );
  const notTestedPolicyChecks = (run?.checks || []).filter(
    c => c.source !== 'manual' && c.status === 'not-tested'
  );
  const manualChecks = (run?.checks || []).filter(c => c.source === 'manual');

  return (
    <aside className="inspector">
      <div className="inspector-heading">
        <Text as="h2" size="sm" weight="semibold">
          {mode === 'redline' ? '레드라인 스펙' : '화면 UX 진단'}
        </Text>
        {run && mode === 'audit' && (
          <Badge value={run.previewOf ? '미리보기' : run.verdict} />
        )}
      </div>

      {mode === 'audit' ? (
        <SimpleGrid columns={4} gap={0} className="stat-grid">
          <div className="stat-cell">
            <Text
              as="strong"
              size="lg"
              weight="semibold"
              tone={
                !ux?.healthScore
                  ? 'default'
                  : ux.healthScore >= 85
                    ? 'success'
                    : ux.healthScore >= 70
                      ? 'warning'
                      : 'danger'
              }
              numeric
            >
              {run && ux?.healthScore != null ? `${ux.healthScore}` : '—'}
            </Text>
            <Text size="xs" tone="muted">
              UX 지수
            </Text>
          </div>
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="danger" numeric>
              {run ? highGroupCount : '—'}
            </Text>
            <Text size="xs" tone="muted">
              핵심 이슈
            </Text>
          </div>
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="warning" numeric>
              {run ? minorGroupCount : '—'}
            </Text>
            <Text size="xs" tone="muted">
              개선 기회
            </Text>
          </div>
          <div className="stat-cell">
            <Text as="strong" size="lg" weight="semibold" tone="muted" numeric>
              {run ? waivedCount : '—'}
            </Text>
            <Text size="xs" tone="muted">
              제외·오탐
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
              {ux && (
                <div className="diagnosis-brief">
                  <Text as="p" size="xs" className="diagnosis-summary-text">
                    {ux.executiveSummary}
                  </Text>
                  <div className="diagnosis-dim-strip">
                    {(ux.dimensions || []).map(dim => (
                      <span
                        className={`dim-pill dim-pill-${dim.status}`}
                        key={dim.id}
                        title={`${dim.label}: ${dim.summary}`}
                      >
                        <StatusDot
                          label={dim.label}
                          tone={DIM_TONE[dim.status] || 'neutral'}
                          size="sm"
                        />
                        {dim.score !== null && <strong className="dim-pill-score">{dim.score}</strong>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <Group gap={1} wrap="wrap">
                {[
                  ['all', `전체 (${rootCauseGroups.length})`],
                  ['P0', `핵심 (${highGroupCount})`],
                  ['P2', `개선 (${minorGroupCount})`],
                ].map(([value, label]) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={filter === value ? 'solid' : 'outline'}
                    tone={filter === value ? 'accent' : 'neutral'}
                    aria-pressed={filter === value}
                    onClick={() => onChangeFilter(value)}
                  >
                    {label}
                  </Button>
                ))}
                {waivedCount > 0 && (
                  <Button
                    size="sm"
                    variant={showWaived ? 'solid' : 'ghost'}
                    tone="neutral"
                    onClick={() => setShowWaived(v => !v)}
                  >
                    {showWaived ? `오탐 숨기기 (${waivedCount})` : `오탐 보기 (${waivedCount})`}
                  </Button>
                )}
              </Group>

              {run.comparison?.comparable && comparisonItems.length > 0 && (
                <div className="regression-strip">
                  <Text as="strong" size="xs" weight="semibold">
                    직전 대비
                  </Text>
                  <Text size="xs" tone="muted">
                    해소 {diffCounts.resolved} · 신규 {diffCounts.new} · 남음 {diffCounts.remaining}
                  </Text>
                </div>
              )}

              {filteredGroups.map(group => {
                const isSelected = selectedRuleIds?.has(group.ruleId);
                const isHighlighted = highlightSpec?.id === group.id;
                const firstFinding = group.items?.[0];
                const isHeuristic = String(firstFinding?.id || '').startsWith('insight:');

                return (
                  <article
                    id={`finding-${group.id}`}
                    className={`root-cause-card ${isHighlighted ? 'is-highlighted' : ''}`}
                    key={group.id}
                  >
                    <div className="finding-tags">
                      <Checkbox
                        size="sm"
                        checked={Boolean(isSelected)}
                        onChange={() => onToggleRule?.(group.ruleId)}
                        aria-label={`${group.title} 개선 브리프에 포함`}
                      />
                      <Badge value={group.severity} shape="rounded" />
                      {group.confidence && (
                        <Code>{CONFIDENCE_LABELS[group.confidence] || group.confidence}</Code>
                      )}
                      {group.count > 1 && (
                        <span className="count-pill">{group.count}개 요소</span>
                      )}
                      {group.triage === 'confirmed' && (
                        <Text size="xs" weight="semibold" tone="danger">
                          정탐 확정
                        </Text>
                      )}
                      <span className="finding-source audience-mini-row">
                        {(group.audience || []).map(role => (
                          <span className="audience-chip" key={role}>
                            {AUDIENCE_LABELS[role] || role}
                          </span>
                        ))}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="root-cause-title-btn"
                      onClick={() => {
                        if (group.elementIds?.length) {
                          onHighlightSpec?.(
                            isHighlighted
                              ? null
                              : {
                                  id: group.id,
                                  ids: group.elementIds,
                                  label: group.title,
                                }
                          );
                          onSelectElement?.(group.elementIds[0]);
                        } else if (group.selector) {
                          jumpToSelector(group.selector);
                        }
                      }}
                    >
                      {group.title}
                    </button>

                    <dl className="insight-compact-dl">
                      <div>
                        <dt>영향</dt>
                        <dd>{group.impact}</dd>
                      </div>
                      <div>
                        <dt>개선</dt>
                        <dd>{group.action}</dd>
                      </div>
                      {group.actual && (
                        <div>
                          <dt>실측</dt>
                          <dd className="mono-dim">{group.actual}</dd>
                        </div>
                      )}
                    </dl>

                    <Group gap={1} wrap="wrap">
                      {!isHeuristic && firstFinding && group.triage !== 'confirmed' && (
                        <Button
                          size="sm"
                          variant="soft"
                          tone="danger"
                          disabled={!!busy}
                          onClick={() => onTriageFinding?.(firstFinding, 'confirmed', false)}
                        >
                          정탐 확정
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => {
                          if (!isHeuristic && firstFinding) {
                            onTriageFinding?.(firstFinding, 'false-positive', true);
                          } else {
                            onAddAllowlist?.({
                              ruleId: group.ruleId,
                              selector: '*',
                              reason: `의도된 설계 예외 (${group.title})`,
                            });
                          }
                        }}
                      >
                        오탐 · 예외 승인
                      </Button>
                    </Group>

                    <Disclosure
                      summary={`상세 근거 · 대상 요소 (${group.count})`}
                      plain
                    >
                      <div className="finding-details">
                        {group.expected && (
                          <Text size="xs" tone="muted">
                            기준: {group.expected}
                          </Text>
                        )}
                        <div className="selector-list">
                          {[...new Set((group.items || []).map(it => it.selector).filter(Boolean))]
                            .slice(0, 8)
                            .map((sel, i) => (
                              <button
                                key={`${sel}-${i}`}
                                type="button"
                                className="selector-button"
                                onClick={() => jumpToSelector(sel)}
                              >
                                {sel}
                              </button>
                            ))}
                        </div>
                        {!isHeuristic && firstFinding && (
                          <Group gap={1} wrap="wrap">
                            <Button
                              size="sm"
                              onClick={() => onOpenRemediateModal?.(firstFinding)}
                            >
                              보정 지시 수정
                            </Button>
                            {firstFinding.css && (
                              <Button
                                size="sm"
                                disabled={!!busy}
                                onClick={() => onPreviewCss(firstFinding.id)}
                              >
                                CSS 미리보기
                              </Button>
                            )}
                          </Group>
                        )}
                      </div>
                    </Disclosure>
                  </article>
                );
              })}

              {showWaived && waivedItems.length > 0 && (
                <div className="waived-block">
                  <Text as="h3" size="xs" weight="semibold" tone="muted">
                    오탐 · 예외 승인된 항목 ({waivedItems.length}건)
                  </Text>
                  {waivedItems.slice(0, 12).map(item => (
                    <div className="waived-row" key={item.id}>
                      <Text size="xs" tone="muted">
                        {item.title} · {item.triageReason || '예외 처리됨'}
                      </Text>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => onTriageFinding?.(item, 'confirmed', false)}
                      >
                        복원
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {!filteredGroups.length && (
                <Text as="p" size="xs" tone="muted">
                  이 필터에 해당하는 진단 항목이 없습니다. 상단 ‘구조 · 배치’와 ‘검증 체크’ 탭에서 수동 항목을 확인하세요.
                </Text>
              )}
            </>
          ) : activeTab === 'structure' ? (
            <>
              {ux?.zones?.length > 0 && (
                <section className="structure-section">
                  <Text as="h3" size="xs" weight="semibold">
                    화면 업무 구역 비중
                  </Text>
                  <div className="zone-list">
                    {ux.zones.map(zone => (
                      <div className="zone-item" key={zone.id}>
                        <div className="zone-item-head">
                          <Text size="xs" weight="medium">
                            {zone.label}
                          </Text>
                          <Text size="xs" tone="muted" numeric>
                            {zone.areaRatio}% · {zone.rect.width}×{zone.rect.height}
                          </Text>
                        </div>
                        <div className="zone-bar-track" aria-hidden="true">
                          <div
                            className={`zone-bar-fill zone-fill-${zone.role}`}
                            style={{ width: `${Math.min(100, Math.max(4, zone.areaRatio))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {ux?.inventory && (
                <section className="structure-section">
                  <Text as="h3" size="xs" weight="semibold">
                    컴포넌트 규격 실측 요약
                  </Text>
                  <dl className="kv-list">
                    <div className="kv-row">
                      <dt>제목 / 본문</dt>
                      <dd>
                        H1 {ux.inventory.h1Size ? `${ux.inventory.h1Size}px` : '없음'} / 본문{' '}
                        {ux.inventory.bodyFontSize ? `${ux.inventory.bodyFontSize}px` : '미측정'}
                      </dd>
                    </div>
                    <div className="kv-row">
                      <dt>강조 CTA</dt>
                      <dd>{ux.inventory.primaryCtaCount}개</dd>
                    </div>
                    <div className="kv-row">
                      <dt>버튼 높이</dt>
                      <dd>
                        {(ux.inventory.buttonHeights || [])
                          .slice(0, 4)
                          .map(b => `${b.height}px (${b.count})`)
                          .join(' · ') || '없음'}
                      </dd>
                    </div>
                    <div className="kv-row">
                      <dt>:root 토큰</dt>
                      <dd>{ux.inventory.cssVariableCount}개 CSS 변수</dd>
                    </div>
                  </dl>
                </section>
              )}

              {run.patternMatch && (
                <section className="structure-section">
                  <div className="finding-tags">
                    <Text as="h3" size="xs" weight="semibold">
                      업무 화면 패턴 · 공간 배치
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
                        size="sm"
                        variant="soft"
                        onClick={() => onOpenPatternOverride?.(run.patternMatch)}
                      >
                        프로젝트 패턴 규칙 보정
                      </Button>
                    </>
                  ) : (
                    <>
                      <Text size="xs" tone="muted">
                        업무 화면 패턴을 지정하면 헤더·검색·테이블·페이지네이션의 상대 배치 규칙까지 자동 검증합니다.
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
                              size="sm"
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
                </section>
              )}
            </>
          ) : activeTab === 'checks' ? (
            <>
              {failedOrReviewChecks.length > 0 && (
                <section className="structure-section">
                  <Text as="h3" size="xs" weight="semibold">
                    실패 · 검토 필요 ({failedOrReviewChecks.length})
                  </Text>
                  {failedOrReviewChecks.map((check, index) => (
                    <div className="check-row" key={`${check.id}-${index}`}>
                      <div>
                        <Text as="strong" size="xs" weight="semibold">
                          {check.name}
                        </Text>
                        {check.note && (
                          <Text as="p" size="xs" tone="muted">
                            {check.note}
                          </Text>
                        )}
                      </div>
                      <Badge value={check.status} />
                    </div>
                  ))}
                </section>
              )}

              <section className="structure-section">
                <Text as="h3" size="xs" weight="semibold">
                  수동 검수 체크리스트 ({manualChecks.length})
                </Text>
                <Text as="p" size="xs" tone="muted">
                  자동으로 확인할 수 없는 권한·오류 복구·키보드 흐름은 직접 확인 후 근거를 기록하세요.
                </Text>
                {manualChecks.map((check, index) => (
                  <div className="check-row" key={`${check.id}-${index}`}>
                    <div>
                      <Text as="strong" size="xs" weight="semibold">
                        {check.name}
                      </Text>
                      {check.note && (
                        <Text as="p" size="xs" tone="muted">
                          {check.note}
                        </Text>
                      )}
                    </div>
                    <Badge value={check.status} />
                    <Button size="sm" variant="ghost" onClick={() => onOpenReviewModal(check)}>
                      근거 기록
                    </Button>
                  </div>
                ))}
              </section>

              {passedChecks.length > 0 && (
                <Disclosure summary={`자동 검사 통과 (${passedChecks.length}건)`} plain>
                  <Stack gap={1}>
                    {passedChecks.map((check, index) => (
                      <div className="check-row" key={`pass-${check.id}-${index}`}>
                        <Text size="xs">{check.name}</Text>
                        <Badge value="pass" />
                      </div>
                    ))}
                  </Stack>
                </Disclosure>
              )}

              {notTestedPolicyChecks.length > 0 && (
                <Disclosure summary={`해당 요소 없음 · 미측정 규칙 (${notTestedPolicyChecks.length}건)`} plain>
                  <Stack gap={1}>
                    {notTestedPolicyChecks.map((check, index) => (
                      <div className="check-row" key={`nt-${check.id}-${index}`}>
                        <div>
                          <Text size="xs">{check.name}</Text>
                          {check.note && (
                            <Text as="p" size="xs" tone="muted">
                              {check.note}
                            </Text>
                          )}
                        </div>
                        <Badge value="not-tested" />
                      </div>
                    ))}
                  </Stack>
                </Disclosure>
              )}

              {run.comparison && (
                <section className="structure-section">
                  <div className="finding-tags">
                    <Text as="h3" size="xs" weight="semibold">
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
                </section>
              )}
            </>
          ) : activeTab === 'redlines' ? (
            <>
              <div className="regression-strip">
                <Text size="xs" tone="muted">
                  기준 토큰 <strong>{redlineAudit.baselineTokenCount}개</strong> (:root + 라이브러리)
                  {redlineAudit.summary.waivedSpacingCount > 0
                    ? ` · 예외 ${redlineAudit.summary.waivedSpacingCount}건`
                    : ''}
                </Text>
              </div>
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
                              {item.warning}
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
      {run && mode === 'audit' && (
        <div className="inspector-footer">
          <Button
            primary
            fullWidth
            iconStart={Send}
            onClick={() =>
              onOpenBrief?.(selectedInScreenCount > 0 ? 'selected' : 'screen')
            }
          >
            {selectedInScreenCount > 0
              ? `선택 항목 개선 브리프 전달 (${selectedInScreenCount}건)`
              : '현재 화면 개선 브리프 전달'}
          </Button>
        </div>
      )}
    </aside>
  );
}
