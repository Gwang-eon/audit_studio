import React from 'react';
import { Checkbox, Group, Text } from '@lucian-seo/lucian-ui/common';
import { EmptyState } from '@lucian-seo/lucian-ui/composed';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { Badge, Button } from '../../components/Primitives.jsx';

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

export function ProjectOverview({
  project,
  overview,
  loading,
  busy,
  selectedRuleIds,
  onToggleRule,
  onSelectAllRules,
  onOpenScreen,
  onCaptureAll,
  onOpenBrief,
}) {
  if (!project) {
    return (
      <div className="overview-shell">
        <EmptyState
          icon={Compass}
          title="프로젝트를 선택하세요"
          description="상단에서 검수할 프로젝트를 선택하면 전체 화면의 UX 진단 결과와 화면 간 일관성 편차를 한눈에 확인할 수 있습니다."
        />
      </div>
    );
  }

  if (loading && !overview) {
    return (
      <div className="overview-shell">
        <Text size="sm" tone="muted">
          프로젝트 전체 화면을 종합 분석하고 있습니다...
        </Text>
      </div>
    );
  }

  if (!overview || overview.summary.capturedScreens === 0) {
    return (
      <div className="overview-shell">
        <EmptyState
          icon={Compass}
          title="아직 수집된 화면이 없습니다"
          description="전체 화면을 수집하거나 개별 화면을 먼저 측정하면 프로젝트 전체의 UX 품질 지표, 반복 병목, 화면 간 일관성 분석을 제공합니다."
          action={
            <Button primary disabled={!!busy} onClick={onCaptureAll}>
              전체 화면 수집 시작
            </Button>
          }
        />
      </div>
    );
  }

  const { summary, dimensionSummary, crossScreenInsights, driftAlerts, priorityScreens } = overview;
  const allRuleIds = crossScreenInsights.map(item => item.ruleId);
  const selectedCount = allRuleIds.filter(id => selectedRuleIds.has(id)).length;

  return (
    <div className="overview-shell">
      <header className="overview-header">
        <div className="overview-title-block">
          <Text as="h2" size="lg" weight="semibold">
            {project.name} 종합 UX 진단
          </Text>
          <Text size="xs" tone="muted">
            {project.baseUrl} · {summary.capturedScreens}/{summary.totalScreens}개 화면 수집 완료
            {summary.avgHealth !== null ? ` · UX 평균 지수 ${summary.avgHealth}점` : ''}
          </Text>
        </div>

        <Group gap={2}>
          <Button
            iconStart={RefreshCw}
            disabled={!!busy}
            onClick={onCaptureAll}
          >
            전체 화면 재수집
          </Button>
          <Button
            primary
            iconStart={Send}
            onClick={() => onOpenBrief('all')}
          >
            {selectedCount > 0
              ? `개선 브리프 전달 (${selectedCount}건)`
              : '개선 브리프 전달'}
          </Button>
        </Group>
      </header>

      <section className="overview-dimensions" aria-label="6대 UX 영역 진단">
        {dimensionSummary.map(dim => (
          <div className={`dimension-cell dimension-${dim.status}`} key={dim.id}>
            <div className="dimension-head">
              <StatusDot
                label={dim.label}
                tone={DIM_TONE[dim.status] || 'neutral'}
                size="sm"
              />
              <Text as="strong" size="md" weight="semibold" numeric>
                {dim.score === null ? '—' : `${dim.score}`}
              </Text>
            </div>
            <Text size="xs" tone="muted">
              {dim.score === null
                ? '패턴 미지정'
                : dim.issueCount > 0
                  ? `감지 ${dim.issueCount}건`
                  : '양호'}
            </Text>
          </div>
        ))}
      </section>

      <div className="overview-grid">
        <section className="overview-section" aria-label="최우선 UX 개선 과제">
          <div className="section-bar">
            <div>
              <Text as="h3" size="sm" weight="semibold">
                최우선 UX 개선 과제
              </Text>
              <Text size="xs" tone="muted">
                여러 화면에 반복되거나 사용자 영향이 큰 원인을 묶었습니다. 전달할 항목을 선택하세요.
              </Text>
            </div>
            {crossScreenInsights.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  onSelectAllRules(selectedCount === allRuleIds.length ? [] : allRuleIds)
                }
              >
                {selectedCount === allRuleIds.length ? '선택 해제' : '전체 선택'}
              </Button>
            )}
          </div>

          {crossScreenInsights.length === 0 ? (
            <div className="overview-empty-row">
              <Sparkles size={16} />
              <Text size="sm">
                수집된 화면에서 자동·휴리스틱 UX 결함이 발견되지 않았습니다. 개별 화면에서 수동 체크리스트를 확인하세요.
              </Text>
            </div>
          ) : (
            <div className="insight-list">
              {crossScreenInsights.map(item => {
                const checked = selectedRuleIds.has(item.ruleId);
                return (
                  <article
                    className={`insight-row ${checked ? 'is-selected' : ''}`}
                    key={item.id}
                  >
                    <div className="insight-row-top">
                      <Checkbox
                        size="sm"
                        checked={checked}
                        onChange={() => onToggleRule(item.ruleId)}
                        aria-label={`${item.title} 브리프에 포함`}
                      />
                      <Badge value={item.severity} shape="rounded" />
                      <Text as="strong" size="sm" weight="semibold" className="insight-row-title">
                        {item.title}
                      </Text>
                      <span className="insight-meta-pill">
                        {item.screens.length}개 화면 · {item.totalOccurrences}건
                      </span>
                    </div>

                    <dl className="insight-dl">
                      <div>
                        <dt>사용자 영향</dt>
                        <dd>{item.impact}</dd>
                      </div>
                      <div>
                        <dt>권장 개선</dt>
                        <dd>{item.action}</dd>
                      </div>
                    </dl>

                    <div className="insight-row-foot">
                      <div className="audience-tags">
                        {(item.audience || []).map(role => (
                          <span className="audience-chip" key={role}>
                            {AUDIENCE_LABELS[role] || role}
                          </span>
                        ))}
                      </div>
                      <div className="screen-jump-chips">
                        {item.screens.slice(0, 4).map(sc => (
                          <button
                            type="button"
                            className="jump-chip"
                            key={`${item.id}-${sc.screenId}`}
                            onClick={() => onOpenScreen(sc.screenId)}
                          >
                            {sc.name}
                          </button>
                        ))}
                        {item.screens.length > 4 && (
                          <Text size="xs" tone="muted">
                            +{item.screens.length - 4}개 화면
                          </Text>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {driftAlerts.length > 0 && (
            <div className="drift-block">
              <div className="section-bar">
                <Text as="h3" size="sm" weight="semibold">
                  화면 간 디자인 일관성 편차
                </Text>
              </div>
              {driftAlerts.map(alert => (
                <div className="drift-row" key={alert.id}>
                  <AlertTriangle size={15} className="drift-icon" aria-hidden="true" />
                  <div className="drift-body">
                    <Text as="strong" size="sm" weight="semibold">
                      {alert.title}
                    </Text>
                    <Text as="p" size="xs" tone="muted">
                      {alert.impact} — {alert.action}
                    </Text>
                    <Text as="p" size="xs" className="drift-detail">
                      {alert.detail}
                    </Text>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overview-section" aria-label="화면별 우선순위 및 규격 비교">
          <div className="section-bar">
            <div>
              <Text as="h3" size="sm" weight="semibold">
                화면별 우선순위 · 규격 비교
              </Text>
              <Text size="xs" tone="muted">
                가장 시급한 화면부터 정렬했습니다. 행을 눌러 상세 진단을 확인하세요.
              </Text>
            </div>
          </div>

          <div className="screen-matrix">
            {priorityScreens.map(sc => {
              const btnSummary = (sc.inventory?.buttonHeights || [])
                .slice(0, 2)
                .map(b => `${b.height}px`)
                .join('·');
              return (
                <div className="matrix-row" key={sc.screenId}>
                  <div className="matrix-main">
                    <div className="matrix-title-line">
                      <Text as="strong" size="sm" weight="semibold" truncate>
                        {sc.name}
                      </Text>
                      <span className="matrix-score">
                        {sc.healthScore === null ? '미수집' : `${sc.healthScore}점`}
                      </span>
                    </div>
                    <Text as="p" size="xs" tone="muted" truncate>
                      {sc.topIssue}
                    </Text>
                    {sc.captured && (
                      <div className="matrix-specs">
                        <span>
                          {sc.viewport?.width}×{sc.viewport?.height}
                        </span>
                        {sc.inventory?.h1Size && <span>H1 {sc.inventory.h1Size}px</span>}
                        {btnSummary && <span>버튼 {btnSummary}</span>}
                        <span>핵심 {sc.counts.highPriorityGroups}건</span>
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="soft"
                    iconEnd={ArrowRight}
                    onClick={() => onOpenScreen(sc.screenId)}
                  >
                    진단
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
