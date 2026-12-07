import React, { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@lucian-seo/lucian-ui/composed';
import { Text } from '@lucian-seo/lucian-ui/common';
import { ArrowRight, Link2, Plus, Scan } from 'lucide-react';
import { formatDate, formatNumber } from '../../api/client.js';
import { Button } from '../../components/Primitives.jsx';
import { createTranslator } from '../../i18n.js';
import {
  AutoLayoutRedlines,
  InteractiveRedlineGuides,
  TokenRuleGuides,
} from './RedlineGuides.jsx';

const DEVTOOLS_BREAKPOINTS = [
  { label: 'Mobile S', width: 375, height: 812 },
  { label: 'Mobile', width: 390, height: 844 },
  { label: 'Tablet', width: 768, height: 1024 },
  { label: 'Laptop', width: 1280, height: 900 },
  { label: 'Desktop', width: 1440, height: 1000 },
  { label: 'Wide', width: 1920, height: 1080 },
];

function PixelRuler({ viewportWidth, scale }) {
  const step = scale < 0.5 ? 200 : 100;
  const ticks = [];
  for (let px = 0; px <= viewportWidth; px += step) {
    ticks.push(px);
  }
  return (
    <div
      className="devtools-ruler"
      style={{ width: viewportWidth * scale }}
      aria-hidden="true"
    >
      {ticks.map(px => (
        <span
          key={px}
          className="devtools-ruler-tick"
          style={{ left: px * scale }}
        >
          {px}
        </span>
      ))}
    </div>
  );
}

export function CaptureCanvas({
  mode = 'audit',
  run,
  scale,
  requested,
  capturedViewports = new Set(),
  overlay,
  selected,
  compare,
  activeRuleId,
  highlightSpec = null,
  onSelectElement,
  onFindingClick,
  onSelectViewport,
}) {
  const [hoveredId, setHoveredId] = useState('');
  const [diffMode, setDiffMode] = useState('off');
  const [diffRatio, setDiffRatio] = useState(50);
  const [showZones, setShowZones] = useState(false);
  const previousScreenshot = run.comparison?.previousScreenshot || '';
  const zones = run.uxAnalysis?.zones || [];

  useEffect(() => {
    setDiffMode('off');
    setDiffRatio(50);
  }, [run.id, previousScreenshot]);

  // Render larger outer containers first and smaller inner elements last
  // so hovering/clicking always targets the exact innermost UI element.
  const sortedElements = useMemo(
    () =>
      [...(run.elements || [])]
        .filter(el => el.rect && el.rect.width > 0 && el.rect.height > 0)
        .sort(
          (a, b) =>
            b.rect.width * b.rect.height - a.rect.width * a.rect.height
        ),
    [run.elements]
  );

  const highlightedElements = useMemo(() => {
    if (!highlightSpec?.ids?.length) return [];
    const idSet = new Set(highlightSpec.ids);
    return (run.elements || []).filter(el => idSet.has(el.id) && el.rect);
  }, [highlightSpec, run.elements]);

  const hovered = hoveredId ? run.elements.find(el => el.id === hoveredId) : null;
  const bounds = run.screenshotBounds || {
    x: 0,
    y: 0,
    width: run.viewport.width,
    height: run.document.height,
  };

  const toLocalRect = rect => ({
    x: rect.x - bounds.x,
    y: rect.y - bounds.y,
    width: rect.width,
    height: rect.height,
  });

  const deviceLabel =
    run.viewport.width <= 600
      ? '모바일'
      : run.viewport.width <= 900
        ? '태블릿'
        : '데스크톱';

  const needsRecapture =
    requested.width !== run.viewport.width || requested.height !== run.viewport.height;

  const statusText = needsRecapture
    ? '선택한 뷰포트로 재수집 필요'
    : run.captureTruncated
      ? '부분 캡처 · 미수집 영역 있음'
      : run.previewOf
        ? 'CSS 미리보기'
        : '캡처';

  return (
    <div className="devtools-stage-wrap">
      <div className="devtools-width-bar" role="group" aria-label="브라우저 너비 프리셋">
        {DEVTOOLS_BREAKPOINTS.map(bp => {
          const active =
            run.viewport.width === bp.width && run.viewport.height === bp.height;
          const hasSaved = capturedViewports.has(`${bp.width}x${bp.height}`);
          return (
            <button
              key={bp.width}
              type="button"
              className={`devtools-bp ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={`${bp.label} (${bp.width} × ${bp.height})${
                hasSaved ? ' · 캡처됨 (클릭 시 즉시 전환)' : ' · 클릭 시 자동 수집'
              }`}
              onClick={() => onSelectViewport?.(bp.width, bp.height, false)}
            >
              {hasSaved && <span className="devtools-bp-dot" aria-hidden="true" />}
              <span>{bp.label}</span>
              <span className="devtools-bp-px">{bp.width}px</span>
            </button>
          );
        })}
        <button
          type="button"
          className="devtools-bp"
          title="현재 선택된 뷰포트 크기로 화면을 새로 수집합니다"
          onClick={() => onSelectViewport?.(requested.width, requested.height, true)}
        >
          재수집
        </button>

        {mode === 'audit' && zones.length > 0 && (
          <button
            type="button"
            className={`devtools-bp ${showZones ? 'active' : ''}`}
            aria-pressed={showZones}
            title="화면의 업무 구역(GNB · 헤더 · 탭 · 툴바 · 테이블)과 점유 비중을 표시합니다"
            onClick={() => setShowZones(v => !v)}
          >
            구역 맵 ({zones.length})
          </button>
        )}

        {previousScreenshot && (
          <div className="devtools-compare-bar" role="group" aria-label="이전 캡처 시각 비교">
            {[
              ['off', '현재만'],
              ['split', '분할 비교'],
              ['overlay', '겹침 비교'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`devtools-bp ${diffMode === value ? 'active' : ''}`}
                aria-pressed={diffMode === value}
                onClick={() => setDiffMode(value)}
              >
                {label}
              </button>
            ))}
            {diffMode !== 'off' && (
              <label className="devtools-compare-slider">
                <span className="sr-only">이전 캡처 비율</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={diffRatio}
                  aria-label="이전 캡처 비교 비율"
                  onChange={e => setDiffRatio(Number(e.target.value))}
                />
                <span>{diffRatio}%</span>
              </label>
            )}
          </div>
        )}
      </div>

      <div className="target-stage">
        <div className="target-sheet" style={{ width: run.viewport.width * scale }}>
          <div
            className="target-caption"
            title={`대상 문서 ${run.document.width} × ${run.document.height}; 캡처 범위 ${bounds.width} × ${bounds.height}${
              run.captureTruncated ? '; 문서 일부 미수집' : ''
            }`}
          >
            <span>
              {deviceLabel} · 실제 {run.viewport.width} × {run.viewport.height} ·{' '}
              {Math.round(scale * 100)}%
            </span>
            <span>
              {statusText} · {formatDate(run.capturedAt)}
            </span>
          </div>

          <PixelRuler viewportWidth={run.viewport.width} scale={scale} />

          <div
            className="target-viewport"
            style={{
              width: run.viewport.width * scale,
              height: run.viewport.height * scale,
            }}
            aria-label="대상 앱 뷰포트"
            role="region"
            tabIndex={0}
          >
            <div className="capture-frame" style={{ width: bounds.width * scale }}>
              <img src={run.screenshot || run.screenshotUrl} alt={`${run.title} 실제 화면 캡처`} />
              {previousScreenshot && diffMode === 'split' && (
                <>
                  <div
                    className="compare-split-before"
                    style={{ clipPath: `inset(0 ${100 - diffRatio}% 0 0)` }}
                    aria-hidden="true"
                  >
                    <img src={previousScreenshot} alt="" />
                  </div>
                  <div
                    className="compare-split-divider"
                    style={{ left: `${diffRatio}%` }}
                    aria-hidden="true"
                  />
                  <span className="compare-tag compare-tag-before" aria-hidden="true">
                    BEFORE
                  </span>
                  <span className="compare-tag compare-tag-after" aria-hidden="true">
                    AFTER
                  </span>
                </>
              )}
              {previousScreenshot && diffMode === 'overlay' && (
                <img
                  className="compare-overlay-before"
                  style={{ opacity: diffRatio / 100 }}
                  src={previousScreenshot}
                  alt=""
                  aria-hidden="true"
                />
              )}
              <svg
                className="capture-overlay"
                viewBox={`0 0 ${bounds.width} ${bounds.height}`}
                preserveAspectRatio="none"
                aria-label="요소 위치와 레드라인"
              >
                <g
                  className="element-hitboxes"
                  onMouseLeave={() => setHoveredId('')}
                >
                  {sortedElements.map(element => (
                    <rect
                      key={element.id}
                      {...toLocalRect(element.rect)}
                      fill="transparent"
                      onMouseEnter={() => setHoveredId(element.id)}
                      onClick={event => {
                        event.stopPropagation();
                        onSelectElement(element.id, event.shiftKey);
                      }}
                    >
                      <title>
                        {element.tag}: {element.name || element.selector}
                      </title>
                    </rect>
                  ))}
                </g>

                {mode === 'audit' && showZones && zones.length > 0 && (
                  <g className="zone-map-overlay" aria-hidden="true">
                    {zones.map(zone => {
                      const lr = toLocalRect(zone.rect);
                      const tagLabel = `${zone.label} · ${zone.areaRatio}%`;
                      const tagW = Math.min(lr.width, Math.max(96, tagLabel.length * 7.2 + 16));
                      return (
                        <g key={`zone-${zone.id}`} className={`zone-box zone-role-${zone.role}`}>
                          <rect x={lr.x} y={lr.y} width={lr.width} height={lr.height} rx={4} />
                          <rect
                            className="zone-label-bg"
                            x={lr.x + 4}
                            y={Math.max(4, lr.y + 4)}
                            width={tagW}
                            height={22}
                            rx={4}
                          />
                          <text
                            className="zone-label-text"
                            x={lr.x + 11}
                            y={Math.max(4, lr.y + 4) + 15}
                          >
                            {tagLabel}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}

                {overlay && highlightedElements.length > 0 && (
                  <g className="redline-highlight-group">
                    {highlightedElements.map(el => {
                      const lr = toLocalRect(el.rect);
                      return (
                        <g key={`hl-${el.id}`}>
                          <rect className="redline-highlight-box" {...lr} />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* REDLINE MODE: Blueprint spacing, hover box-model, token spec guides */}
                {mode === 'redline' &&
                  overlay &&
                  !activeRuleId &&
                  !highlightedElements.length &&
                  !selected &&
                  !hovered && (
                    <AutoLayoutRedlines elements={run.elements} bounds={bounds} />
                  )}

                {mode === 'redline' && overlay && activeRuleId && (
                  <TokenRuleGuides
                    token={(run.tokenResults || []).find(token => token.id === activeRuleId)}
                    elements={run.elements}
                    bounds={bounds}
                  />
                )}

                {mode === 'redline' && overlay && (
                  <InteractiveRedlineGuides
                    selected={selected}
                    hovered={hovered}
                    compare={compare}
                    elements={run.elements}
                    bounds={bounds}
                  />
                )}

                {/* AUDIT MODE: Synchronized root-cause insight markers (1:1 with Inspector) */}
                {mode === 'audit' &&
                  overlay &&
                  (run.uxAnalysis?.rootCauseGroups?.length
                    ? run.uxAnalysis.rootCauseGroups.filter(g => g.rect)
                    : (run.findings || []).filter(
                        f => f.rect && f.status !== 'waived' && f.triage !== 'false-positive'
                      )
                  ).map((item, index) => (
                    <g
                      key={item.id}
                      className={`redline ${(item.severity || 'P2').toLowerCase()}`}
                      onClick={event => {
                        event.stopPropagation();
                        onFindingClick(item);
                      }}
                    >
                      <rect {...toLocalRect(item.rect)} />
                      <rect
                        className="redline-label"
                        x={item.rect.x - bounds.x}
                        y={Math.max(0, item.rect.y - bounds.y - 18)}
                        width={item.count > 1 ? 74 : 52}
                        height={18}
                      />
                      <text
                        x={item.rect.x - bounds.x + 4}
                        y={Math.max(13, item.rect.y - bounds.y - 4)}
                      >
                        {index + 1} {item.severity || 'P2'}
                        {item.count > 1 ? ` ×${item.count}` : ''}
                      </text>
                    </g>
                  ))}

                {[selected, compare].filter(Boolean).map((element, index) => (
                  <g
                    className={`selection ${index ? 'comparison' : ''}`.trim()}
                    key={element.id}
                  >
                    <rect {...toLocalRect(element.rect)} />
                    <text
                      x={Math.max(4, element.rect.x - bounds.x + 4)}
                      y={Math.max(13, element.rect.y - bounds.y - 4)}
                    >
                      {formatNumber(element.rect.width)} × {formatNumber(element.rect.height)}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptyCanvas({ lang = 'ko', project, onOpenModal }) {
  const t = createTranslator(lang);
  return (
    <div className="empty-canvas-wrap">
      <EmptyState
        icon={Scan}
        size="lg"
        title={project ? t('emptyTitleHasProject') : t('emptyTitleNoProject')}
        description={project ? t('emptyDescHasProject') : t('emptyDescNoProject')}
        actions={
          <Button
            primary
            size="md"
            iconStart={project ? Link2 : Plus}
            iconEnd={ArrowRight}
            onClick={() => onOpenModal(project ? 'connection' : 'project')}
          >
            {project ? t('emptyCtaCaptureHow') : t('emptyCtaConnect')}
          </Button>
        }
      />
      <div className="empty-features">
        <Text size="xs" tone="muted">
          01 <strong>{t('step1Connect')}</strong>
        </Text>
        <Text size="xs" tone="muted">
          02 <strong>{t('step2Measure')}</strong>
        </Text>
        <Text size="xs" tone="muted">
          03 <strong>{t('step3Improve')}</strong>
        </Text>
      </div>
    </div>
  );
}
