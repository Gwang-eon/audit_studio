import React, { useMemo } from 'react';
import { formatNumber } from '../../api/client.js';

function parsePx(value) {
  if (!value || typeof value !== 'string') return 0;
  const n = parseFloat(value);
  return Number.isFinite(n) && value.trim().endsWith('px') ? n : 0;
}

function toLocal(rect, bounds) {
  return {
    x: rect.x - bounds.x,
    y: rect.y - bounds.y,
    width: rect.width,
    height: rect.height,
  };
}

function DimensionPill({ x, y, text, className = '' }) {
  const width = Math.max(28, text.length * 6.5 + 10);
  const height = 16;
  return (
    <g className={`redline-pill ${className}`.trim()}>
      <rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={3} />
      <text x={x} y={y + 3.5} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

function HorizontalLine({ x1, x2, y, label, className = '', showPill = true, extY1, extY2 }) {
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  if (right - left < 1) return null;
  const mid = (left + right) / 2;
  const topY = extY1 ?? y - 6;
  const botY = extY2 ?? y + 6;
  return (
    <g className={`redline-measure ${className}`.trim()}>
      <line className="redline-proj" x1={left} y1={topY} x2={left} y2={botY} />
      <line className="redline-proj" x1={right} y1={topY} x2={right} y2={botY} />
      <line x1={left} y1={y} x2={right} y2={y} />
      {showPill && <DimensionPill x={mid} y={y - 11} text={label} className={className} />}
    </g>
  );
}

function VerticalLine({ x, y1, y2, label, className = '', showPill = true, extX1, extX2 }) {
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  if (bottom - top < 1) return null;
  const mid = (top + bottom) / 2;
  const leftX = extX1 ?? x - 6;
  const rightX = extX2 ?? x + 6;
  return (
    <g className={`redline-measure ${className}`.trim()}>
      <line className="redline-proj" x1={leftX} y1={top} x2={rightX} y2={top} />
      <line className="redline-proj" x1={leftX} y1={bottom} x2={rightX} y2={bottom} />
      <line x1={x} y1={top} x2={x} y2={bottom} />
      {showPill && <DimensionPill x={x + 24} y={mid} text={label} className={className} />}
    </g>
  );
}

/**
 * Always-on redline blueprint layer:
 * Automatically measures actual spacing between adjacent sibling elements
 * and draws crisp redline gap ticks + px pills across the captured screen.
 */
export function AutoLayoutRedlines({ elements, bounds }) {
  const gaps = useMemo(() => {
    const byParent = new Map();
    for (const el of elements) {
      if (!el.rect || el.rect.width < 8 || el.rect.height < 8) continue;
      const key = el.parentId || '__root__';
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(el);
    }

    const result = [];
    const seen = new Set();

    for (const group of byParent.values()) {
      if (group.length < 2) continue;

      // Sort by visual reading order (top-to-bottom, left-to-right)
      const sorted = [...group].sort((a, b) =>
        Math.abs(a.rect.y - b.rect.y) < 12 ? a.rect.x - b.rect.x : a.rect.y - b.rect.y
      );

      for (let i = 0; i < sorted.length - 1; i++) {
        const a = toLocal(sorted[i].rect, bounds);
        const b = toLocal(sorted[i + 1].rect, bounds);

        // Same row -> horizontal gap
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        const hGap = b.x - (a.x + a.width);
        if (overlapY > 4 && hGap >= 2 && hGap <= 160) {
          const y = Math.max(a.y, b.y) + overlapY / 2;
          const bucket = `h:${Math.round((a.x + a.width) / 10)}:${Math.round(y / 14)}`;
          if (!seen.has(bucket)) {
            seen.add(bucket);
            result.push({
              id: `auto-h-${i}-${sorted[i].id}`,
              dir: 'h',
              x1: a.x + a.width,
              x2: b.x,
              y,
              value: hGap,
              band: { x: a.x + a.width, y: Math.max(a.y, b.y), width: hGap, height: overlapY },
            });
          }
          continue;
        }

        // Stacked vertically -> vertical gap
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const vGap = b.y - (a.y + a.height);
        if (overlapX > 8 && vGap >= 2 && vGap <= 160) {
          const x = Math.max(a.x, b.x) + overlapX / 2;
          const bucket = `v:${Math.round(x / 20)}:${Math.round((a.y + a.height) / 10)}`;
          if (!seen.has(bucket)) {
            seen.add(bucket);
            result.push({
              id: `auto-v-${i}-${sorted[i].id}`,
              dir: 'v',
              x,
              y1: a.y + a.height,
              y2: b.y,
              value: vGap,
              band: { x: Math.max(a.x, b.x), y: a.y + a.height, width: overlapX, height: vGap },
            });
          }
        }
      }
    }

    return result.slice(0, 60);
  }, [elements, bounds]);

  return (
    <g className="auto-redlines">
      {gaps.map(g => (
        <g key={g.id}>
          <rect className="auto-gap-band" {...g.band} />
          {g.dir === 'h' ? (
            <HorizontalLine
              x1={g.x1}
              x2={g.x2}
              y={g.y}
              extY1={g.band.y - 10}
              extY2={g.band.y + g.band.height + 10}
              label={`${formatNumber(g.value)}px`}
              className="auto-guide"
            />
          ) : (
            <VerticalLine
              x={g.x}
              y1={g.y1}
              y2={g.y2}
              extX1={g.band.x - 10}
              extX2={g.band.x + g.band.width + 10}
              label={`${formatNumber(g.value)}px`}
              className="auto-guide"
            />
          )}
        </g>
      ))}
    </g>
  );
}

/**
 * Zeplin / Figma Dev Mode style live inspection:
 * - On hover (or selection): draws element box-model padding bands, WxH dimension pill,
 *   and redline distances to nearest sibling/parent edges in all 4 directions.
 * - When an element is selected AND another is hovered/compared: draws exact inter-element
 *   horizontal/vertical spacing + alignment extension lines.
 */
export function InteractiveRedlineGuides({ selected, hovered, compare, elements, bounds }) {
  const primary = selected || hovered;
  const secondary = selected ? (compare || (hovered && hovered.id !== selected.id ? hovered : null)) : null;

  if (!primary?.rect) return null;

  const a = toLocal(primary.rect, bounds);
  const styles = primary.styles || {};
  const pt = parsePx(styles['padding-top']);
  const pr = parsePx(styles['padding-right']);
  const pb = parsePx(styles['padding-bottom']);
  const pl = parsePx(styles['padding-left']);

  // Case 1: Measure distance between two elements (selected -> hovered/compare)
  if (secondary?.rect) {
    const b = toLocal(secondary.rect, bounds);
    const guides = [];

    // Horizontal distance
    if (a.x + a.width < b.x) {
      const gap = b.x - (a.x + a.width);
      const y = a.y + a.height / 2;
      guides.push(
        <g key="dist-hr">
          <line className="redline-ext" x1={b.x} y1={Math.min(y, b.y)} x2={b.x} y2={Math.max(y, b.y + b.height)} />
          <HorizontalLine x1={a.x + a.width} x2={b.x} y={y} label={`${formatNumber(gap)}px`} className="compare-guide" />
        </g>
      );
    } else if (b.x + b.width < a.x) {
      const gap = a.x - (b.x + b.width);
      const y = a.y + a.height / 2;
      guides.push(
        <g key="dist-hl">
          <line className="redline-ext" x1={b.x + b.width} y1={Math.min(y, b.y)} x2={b.x + b.width} y2={Math.max(y, b.y + b.height)} />
          <HorizontalLine x1={b.x + b.width} x2={a.x} y={y} label={`${formatNumber(gap)}px`} className="compare-guide" />
        </g>
      );
    }

    // Vertical distance
    if (a.y + a.height < b.y) {
      const gap = b.y - (a.y + a.height);
      const x = a.x + a.width / 2;
      guides.push(
        <g key="dist-vb">
          <line className="redline-ext" x1={Math.min(x, b.x)} y1={b.y} x2={Math.max(x, b.x + b.width)} y2={b.y} />
          <VerticalLine x={x} y1={a.y + a.height} y2={b.y} label={`${formatNumber(gap)}px`} className="compare-guide" />
        </g>
      );
    } else if (b.y + b.height < a.y) {
      const gap = a.y - (b.y + b.height);
      const x = a.x + a.width / 2;
      guides.push(
        <g key="dist-vt">
          <line className="redline-ext" x1={Math.min(x, b.x)} y1={b.y + b.height} x2={Math.max(x, b.x + b.width)} y2={b.y + b.height} />
          <VerticalLine x={x} y1={b.y + b.height} y2={a.y} label={`${formatNumber(gap)}px`} className="compare-guide" />
        </g>
      );
    }

    return (
      <g className="spacing-guides">
        <rect className="hover-outline" {...b} />
        {guides}
      </g>
    );
  }

  // Case 2: Single element hover/selection -> Box model padding + nearest edges in 4 directions
  const siblings = elements.filter(
    el => el.id !== primary.id && el.parentId === primary.parentId && el.rect
  );
  const parent = elements.find(el => el.id === primary.parentId && el.rect);
  const p = parent ? toLocal(parent.rect, bounds) : { x: 0, y: 0, width: bounds.width, height: bounds.height };

  // Find closest edge in each direction (either sibling or parent edge)
  let topTarget = p.y;
  let bottomTarget = p.y + p.height;
  let leftTarget = p.x;
  let rightTarget = p.x + p.width;

  for (const sib of siblings) {
    const s = toLocal(sib.rect, bounds);
    const overlapX = Math.min(a.x + a.width, s.x + s.width) - Math.max(a.x, s.x);
    const overlapY = Math.min(a.y + a.height, s.y + s.height) - Math.max(a.y, s.y);

    if (overlapX > 2) {
      if (s.y + s.height <= a.y + 0.5 && s.y + s.height > topTarget) topTarget = s.y + s.height;
      if (s.y >= a.y + a.height - 0.5 && s.y < bottomTarget) bottomTarget = s.y;
    }
    if (overlapY > 2) {
      if (s.x + s.width <= a.x + 0.5 && s.x + s.width > leftTarget) leftTarget = s.x + s.width;
      if (s.x >= a.x + a.width - 0.5 && s.x < rightTarget) rightTarget = s.x;
    }
  }

  const topGap = a.y - topTarget;
  const bottomGap = bottomTarget - (a.y + a.height);
  const leftGap = a.x - leftTarget;
  const rightGap = rightTarget - (a.x + a.width);

  return (
    <g className="spacing-guides">
      {/* Padding box-model shading */}
      {pt > 0 && <rect className="box-padding" x={a.x} y={a.y} width={a.width} height={Math.min(pt, a.height)} />}
      {pb > 0 && <rect className="box-padding" x={a.x} y={Math.max(a.y, a.y + a.height - pb)} width={a.width} height={Math.min(pb, a.height)} />}
      {pl > 0 && <rect className="box-padding" x={a.x} y={a.y + pt} width={Math.min(pl, a.width)} height={Math.max(0, a.height - pt - pb)} />}
      {pr > 0 && <rect className="box-padding" x={Math.max(a.x, a.x + a.width - pr)} y={a.y + pt} width={Math.min(pr, a.width)} height={Math.max(0, a.height - pt - pb)} />}

      {/* Hover outline + WxH size badge when hovering without click */}
      {!selected && (
        <g className="hover-box">
          <rect className="hover-outline" {...a} />
          <DimensionPill
            x={a.x + a.width / 2}
            y={a.y + a.height + 12}
            text={`${formatNumber(a.width)} × ${formatNumber(a.height)}`}
            className="size-guide"
          />
        </g>
      )}

      {/* 4-direction redline distances to nearest sibling or parent edge */}
      {topGap >= 1 && (
        <VerticalLine x={a.x + a.width / 2} y1={topTarget} y2={a.y} label={`${formatNumber(topGap)}`} className="parent-guide" />
      )}
      {bottomGap >= 1 && (
        <VerticalLine x={a.x + a.width / 2} y1={a.y + a.height} y2={bottomTarget} label={`${formatNumber(bottomGap)}`} className="parent-guide" />
      )}
      {leftGap >= 1 && (
        <HorizontalLine x1={leftTarget} x2={a.x} y={a.y + a.height / 2} label={`${formatNumber(leftGap)}`} className="parent-guide" />
      )}
      {rightGap >= 1 && (
        <HorizontalLine x1={a.x + a.width} x2={rightTarget} y={a.y + a.height / 2} label={`${formatNumber(rightGap)}`} className="parent-guide" />
      )}
    </g>
  );
}

/**
 * Draws visual redline bands & measurement lines for the hovered/active token rule.
 */
export function TokenRuleGuides({ token, elements, bounds }) {
  if (!token) return null;
  const prop = token.property;

  return (
    <g className="token-rule-guides">
      {(token.matches || [])
        .filter(match => match.rect)
        .map((match, idx) => {
          const r = toLocal(match.rect, bounds);
          const statusClass = match.pass ? 'pass' : 'fail';
          const numericActual = parseFloat(match.actual);
          const numericExpected = parseFloat(token.expected);
          const diff =
            Number.isFinite(numericActual) && Number.isFinite(numericExpected)
              ? Math.round((numericActual - numericExpected) * 10) / 10
              : null;
          const deltaText =
            !match.pass && diff !== null && diff !== 0
              ? ` (${diff > 0 ? '+' : ''}${diff}px)`
              : '';
          const pillText = `${match.actual}${deltaText}`;
          const visuals = [];

          if (prop.startsWith('padding-') && Number.isFinite(numericActual) && numericActual > 0) {
            const band =
              prop === 'padding-left'
                ? { x: r.x, y: r.y, width: numericActual, height: r.height }
                : prop === 'padding-right'
                  ? { x: r.x + r.width - numericActual, y: r.y, width: numericActual, height: r.height }
                  : prop === 'padding-top'
                    ? { x: r.x, y: r.y, width: r.width, height: numericActual }
                    : { x: r.x, y: r.y + r.height - numericActual, width: r.width, height: numericActual };
            visuals.push(<rect key="pad-band" className={`token-band ${statusClass}`} {...band} />);
          }

          if (prop === 'gap' || prop === 'row-gap' || prop === 'column-gap') {
            const containerEl = elements.find(el => el.selector === match.selector);
            const children = containerEl
              ? elements.filter(el => el.parentId === containerEl.id && el.rect).map(el => toLocal(el.rect, bounds))
              : [];

            for (let i = 0; i < children.length - 1 && i < 12; i++) {
              const prev = children[i];
              const next = children[i + 1];
              const hGap = next.x - (prev.x + prev.width);
              const vGap = next.y - (prev.y + prev.height);

              if (hGap >= 1 && prop !== 'row-gap') {
                const bandY = Math.max(prev.y, next.y);
                const bandH = Math.max(12, Math.min(prev.y + prev.height, next.y + next.height) - bandY);
                visuals.push(
                  <g key={`hgap-${i}`}>
                    <rect className={`token-band ${statusClass}`} x={prev.x + prev.width} y={bandY} width={hGap} height={bandH} />
                    <HorizontalLine x1={prev.x + prev.width} x2={next.x} y={bandY + bandH / 2} label={`${formatNumber(hGap)}px`} className={`token-guide ${statusClass}`} />
                  </g>
                );
              } else if (vGap >= 1 && prop !== 'column-gap') {
                const bandX = Math.max(prev.x, next.x);
                const bandW = Math.max(12, Math.min(prev.x + prev.width, next.x + next.width) - bandX);
                visuals.push(
                  <g key={`vgap-${i}`}>
                    <rect className={`token-band ${statusClass}`} x={bandX} y={prev.y + prev.height} width={bandW} height={vGap} />
                    <VerticalLine x={bandX + bandW / 2} y1={prev.y + prev.height} y2={next.y} label={`${formatNumber(vGap)}px`} className={`token-guide ${statusClass}`} />
                  </g>
                );
              }
            }
          }

          if (prop === 'height' || prop === 'min-height' || prop === 'line-height') {
            visuals.push(
              <VerticalLine key="caliper-h" x={r.x + r.width + 10} y1={r.y} y2={r.y + r.height} label={pillText} className={`token-guide ${statusClass}`} />
            );
          } else if (prop === 'width') {
            visuals.push(
              <HorizontalLine key="caliper-w" x1={r.x} x2={r.x + r.width} y={r.y - 8} label={pillText} className={`token-guide ${statusClass}`} />
            );
          }

          return (
            <g key={`${token.id}-${idx}`} className={`token-overlay ${statusClass}`}>
              <rect {...r} />
              {visuals}
              {!['height', 'min-height', 'line-height', 'width'].includes(prop) && (
                <DimensionPill
                  x={r.x + Math.min(r.width / 2, 70)}
                  y={Math.max(12, r.y - 12)}
                  text={pillText}
                  className={`token-guide ${statusClass}`}
                />
              )}
            </g>
          );
        })}
    </g>
  );
}
