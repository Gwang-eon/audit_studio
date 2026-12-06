import React from 'react';
import { formatNumber } from '../../api/client.js';

function DimensionPill({ x, y, text, className = '' }) {
  const width = Math.max(38, text.length * 6.8 + 12);
  const height = 18;
  return (
    <g className={`redline-pill ${className}`.trim()}>
      <rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={3} />
      <text x={x} y={y + 4} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

function HorizontalMeasure({ x1, x2, y, label, className = '' }) {
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  if (right - left < 1) return null;
  const mid = (left + right) / 2;
  return (
    <g className={`redline-measure ${className}`.trim()}>
      <line x1={left} y1={y} x2={right} y2={y} />
      <line x1={left} y1={y - 4} x2={left} y2={y + 4} />
      <line x1={right} y1={y - 4} x2={right} y2={y + 4} />
      <DimensionPill x={mid} y={y - 12} text={label} className={className} />
    </g>
  );
}

function VerticalMeasure({ x, y1, y2, label, className = '' }) {
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  if (bottom - top < 1) return null;
  const mid = (top + bottom) / 2;
  return (
    <g className={`redline-measure ${className}`.trim()}>
      <line x1={x} y1={top} x2={x} y2={bottom} />
      <line x1={x - 4} y1={top} x2={x + 4} y2={top} />
      <line x1={x - 4} y1={bottom} x2={x + 4} y2={bottom} />
      <DimensionPill x={x + 28} y={mid} text={label} className={className} />
    </g>
  );
}

/**
 * Draws spacing guides between:
 * 1) selected element and its parent container (top/right/bottom/left distance)
 * 2) selected element and Shift-clicked comparison element (horizontal/vertical gap)
 */
export function SelectionSpacingGuides({ selected, compare, elements, bounds }) {
  if (!selected) return null;

  const toLocal = rect => ({
    x: rect.x - bounds.x,
    y: rect.y - bounds.y,
    width: rect.width,
    height: rect.height,
  });

  const a = toLocal(selected.rect);

  if (compare) {
    const b = toLocal(compare.rect);
    const guides = [];

    // Horizontal gap
    if (a.x + a.width < b.x) {
      const gap = b.x - (a.x + a.width);
      const y = Math.max(a.y, b.y) + Math.min(a.height, b.height) / 2;
      const safeY = Number.isFinite(y) ? y : a.y + a.height / 2;
      guides.push(
        <HorizontalMeasure
          key="cmp-h-r"
          x1={a.x + a.width}
          x2={b.x}
          y={safeY}
          label={`${formatNumber(gap)}px`}
          className="compare-guide"
        />
      );
    } else if (b.x + b.width < a.x) {
      const gap = a.x - (b.x + b.width);
      const y = Math.max(a.y, b.y) + Math.min(a.height, b.height) / 2;
      const safeY = Number.isFinite(y) ? y : a.y + a.height / 2;
      guides.push(
        <HorizontalMeasure
          key="cmp-h-l"
          x1={b.x + b.width}
          x2={a.x}
          y={safeY}
          label={`${formatNumber(gap)}px`}
          className="compare-guide"
        />
      );
    }

    // Vertical gap
    if (a.y + a.height < b.y) {
      const gap = b.y - (a.y + a.height);
      const x = a.x + a.width / 2;
      guides.push(
        <VerticalMeasure
          key="cmp-v-b"
          x={x}
          y1={a.y + a.height}
          y2={b.y}
          label={`${formatNumber(gap)}px`}
          className="compare-guide"
        />
      );
    } else if (b.y + b.height < a.y) {
      const gap = a.y - (b.y + b.height);
      const x = a.x + a.width / 2;
      guides.push(
        <VerticalMeasure
          key="cmp-v-t"
          x={x}
          y1={b.y + b.height}
          y2={a.y}
          label={`${formatNumber(gap)}px`}
          className="compare-guide"
        />
      );
    }

    return <g className="spacing-guides">{guides}</g>;
  }

  // Single selection: show distances to parent box
  const parent = elements.find(item => item.id === selected.parentId);
  if (!parent?.rect) return null;
  const p = toLocal(parent.rect);

  const topGap = a.y - p.y;
  const bottomGap = p.y + p.height - (a.y + a.height);
  const leftGap = a.x - p.x;
  const rightGap = p.x + p.width - (a.x + a.width);

  return (
    <g className="spacing-guides">
      {topGap >= 1 && (
        <VerticalMeasure
          x={a.x + a.width / 2}
          y1={p.y}
          y2={a.y}
          label={`${formatNumber(topGap)}px`}
          className="parent-guide"
        />
      )}
      {bottomGap >= 1 && (
        <VerticalMeasure
          x={a.x + a.width / 2}
          y1={a.y + a.height}
          y2={p.y + p.height}
          label={`${formatNumber(bottomGap)}px`}
          className="parent-guide"
        />
      )}
      {leftGap >= 1 && (
        <HorizontalMeasure
          x1={p.x}
          x2={a.x}
          y={a.y + a.height / 2}
          label={`${formatNumber(leftGap)}px`}
          className="parent-guide"
        />
      )}
      {rightGap >= 1 && (
        <HorizontalMeasure
          x1={a.x + a.width}
          x2={p.x + p.width}
          y={a.y + a.height / 2}
          label={`${formatNumber(rightGap)}px`}
          className="parent-guide"
        />
      )}
    </g>
  );
}

/**
 * Draws visual redline bands & measurement lines for the hovered/active token rule:
 * - gap / row-gap / column-gap: shaded gap strips between consecutive child elements
 * - padding-*: shaded padding band on the corresponding edge
 * - width / height / min-height / line-height: caliper dimension lines
 */
export function TokenRuleGuides({ token, elements, bounds }) {
  if (!token) return null;

  const toLocal = rect => ({
    x: rect.x - bounds.x,
    y: rect.y - bounds.y,
    width: rect.width,
    height: rect.height,
  });

  const prop = token.property;

  return (
    <g className="token-rule-guides">
      {(token.matches || [])
        .filter(match => match.rect)
        .map((match, idx) => {
          const r = toLocal(match.rect);
          const statusClass = match.pass ? 'pass' : 'fail';
          const numericActual = parseFloat(match.actual);
          const pillText = `${match.actual} (기준 ${token.expected})`;

          const visuals = [];

          // 1. Padding bands
          if (prop.startsWith('padding-') && Number.isFinite(numericActual) && numericActual > 0) {
            const band =
              prop === 'padding-left'
                ? { x: r.x, y: r.y, width: numericActual, height: r.height }
                : prop === 'padding-right'
                  ? { x: r.x + r.width - numericActual, y: r.y, width: numericActual, height: r.height }
                  : prop === 'padding-top'
                    ? { x: r.x, y: r.y, width: r.width, height: numericActual }
                    : { x: r.x, y: r.y + r.height - numericActual, width: r.width, height: numericActual };

            visuals.push(
              <rect key="pad-band" className={`token-band ${statusClass}`} {...band} />
            );
          }

          // 2. Gap bands between consecutive direct children
          if (prop === 'gap' || prop === 'row-gap' || prop === 'column-gap') {
            const containerEl = elements.find(el => el.selector === match.selector);
            const children = containerEl
              ? elements
                  .filter(el => el.parentId === containerEl.id && el.rect)
                  .map(el => toLocal(el.rect))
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
                    <rect
                      className={`token-band ${statusClass}`}
                      x={prev.x + prev.width}
                      y={bandY}
                      width={hGap}
                      height={bandH}
                    />
                    <HorizontalMeasure
                      x1={prev.x + prev.width}
                      x2={next.x}
                      y={bandY + bandH / 2}
                      label={`${formatNumber(hGap)}px`}
                      className={`token-guide ${statusClass}`}
                    />
                  </g>
                );
              } else if (vGap >= 1 && prop !== 'column-gap') {
                const bandX = Math.max(prev.x, next.x);
                const bandW = Math.max(12, Math.min(prev.x + prev.width, next.x + next.width) - bandX);
                visuals.push(
                  <g key={`vgap-${i}`}>
                    <rect
                      className={`token-band ${statusClass}`}
                      x={bandX}
                      y={prev.y + prev.height}
                      width={bandW}
                      height={vGap}
                    />
                    <VerticalMeasure
                      x={bandX + bandW / 2}
                      y1={prev.y + prev.height}
                      y2={next.y}
                      label={`${formatNumber(vGap)}px`}
                      className={`token-guide ${statusClass}`}
                    />
                  </g>
                );
              }
            }
          }

          // 3. Height / Width caliper lines
          if (prop === 'height' || prop === 'min-height' || prop === 'line-height') {
            visuals.push(
              <VerticalMeasure
                key="caliper-h"
                x={r.x + r.width + 10}
                y1={r.y}
                y2={r.y + r.height}
                label={pillText}
                className={`token-guide ${statusClass}`}
              />
            );
          } else if (prop === 'width') {
            visuals.push(
              <HorizontalMeasure
                key="caliper-w"
                x1={r.x}
                x2={r.x + r.width}
                y={r.y - 8}
                label={pillText}
                className={`token-guide ${statusClass}`}
              />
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
