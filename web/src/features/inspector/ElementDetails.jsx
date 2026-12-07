import React from 'react';
import { Code, SimpleGrid, Text } from '@lucian-seo/lucian-ui/common';
import { Card } from '@lucian-seo/lucian-ui/composed';
import { Plus } from 'lucide-react';
import { formatNumber } from '../../api/client.js';
import { Button } from '../../components/Primitives.jsx';
import { REGISTERABLE_TOKEN_PROPS, rgbToHex } from '../canvas/redline-audit.js';

function pxNum(value) {
  if (!value || typeof value !== 'string') return '0';
  const n = parseFloat(value);
  if (!Number.isFinite(n) || n === 0) return '0';
  return String(Math.round(n * 10) / 10);
}

function BoxModelDiagram({ styles = {}, rect }) {
  const mt = pxNum(styles['margin-top']);
  const mr = pxNum(styles['margin-right']);
  const mb = pxNum(styles['margin-bottom']);
  const ml = pxNum(styles['margin-left']);
  const bt = pxNum(styles['border-top-width']);
  const br = pxNum(styles['border-right-width']);
  const bb = pxNum(styles['border-bottom-width']);
  const bl = pxNum(styles['border-left-width']);
  const pt = pxNum(styles['padding-top']);
  const pr = pxNum(styles['padding-right']);
  const pb = pxNum(styles['padding-bottom']);
  const pl = pxNum(styles['padding-left']);

  return (
    <div className="box-model" aria-label="CSS 박스 모델">
      <div className="bm-layer bm-margin">
        <span className="bm-label">margin</span>
        <span className="bm-top">{mt}</span>
        <span className="bm-right">{mr}</span>
        <span className="bm-bottom">{mb}</span>
        <span className="bm-left">{ml}</span>
        <div className="bm-layer bm-border">
          <span className="bm-label">border</span>
          <span className="bm-top">{bt}</span>
          <span className="bm-right">{br}</span>
          <span className="bm-bottom">{bb}</span>
          <span className="bm-left">{bl}</span>
          <div className="bm-layer bm-padding">
            <span className="bm-label">padding</span>
            <span className="bm-top">{pt}</span>
            <span className="bm-right">{pr}</span>
            <span className="bm-bottom">{pb}</span>
            <span className="bm-left">{pl}</span>
            <div className="bm-content">
              {formatNumber(rect.width)} × {formatNumber(rect.height)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ElementDetails({ element, compare, onPin, onRegisterTokenRule }) {
  const rect = element.rect;
  const compareRect = compare?.rect;
  const horizontal = compareRect
    ? Math.max(
        0,
        Math.max(rect.x, compareRect.x) -
          Math.min(rect.x + rect.width, compareRect.x + compareRect.width)
      )
    : 0;
  const vertical = compareRect
    ? Math.max(
        0,
        Math.max(rect.y, compareRect.y) -
          Math.min(rect.y + rect.height, compareRect.y + compareRect.height)
      )
    : 0;

  return (
    <Card variant="outlined" padding="sm" className="element-detail">
      <div className="finding-tags">
        <Text size="xs" weight="medium" tone="accent">
          선택 요소
        </Text>
        <Code>{element.tag}</Code>
      </div>

      <Text as="strong" size="sm" weight="semibold">
        {element.name || element.selector}
      </Text>
      <Code>{element.selector}</Code>

      <SimpleGrid columns={4} gap={1} className="measure-grid">
        <span>
          W <b>{formatNumber(rect.width)}</b>
        </span>
        <span>
          H <b>{formatNumber(rect.height)}</b>
        </span>
        <span>
          X <b>{formatNumber(rect.x)}</b>
        </span>
        <span>
          Y <b>{formatNumber(rect.y)}</b>
        </span>
      </SimpleGrid>

      <BoxModelDiagram styles={element.styles} rect={rect} />

      {compareRect && (
        <div className="gap-result">
          <Text as="div" size="xs">
            비교: {compare.name || compare.tag}
          </Text>
          <Text as="strong" size="xs" weight="semibold">
            가로 {formatNumber(horizontal)}px · 세로 {formatNumber(vertical)}px
          </Text>
          <Text as="div" size="xs" tone="muted">
            두 바운딩 박스 사이의 거리. 겹치는 축은 0px.
          </Text>
        </div>
      )}

      <Text size="xs" tone="muted">
        컴포넌트: {element.component || '미매핑'}
        {element.component &&
          (element.componentEvidence === 'class-hint'
            ? ' · 클래스 힌트'
            : ' · DOM 선언값')}
      </Text>

      <dl className="kv-list mono">
        {Object.entries(element.styles || {})
          .filter(([, value]) => value && value !== 'normal' && value !== '0px')
          .map(([key, value]) => {
            const hex = ['color', 'background-color', 'border-color'].includes(key)
              ? rgbToHex(value)
              : null;
            const canRegister = onRegisterTokenRule && REGISTERABLE_TOKEN_PROPS.has(key);
            return (
              <div className="kv-row kv-row-action" key={key}>
                <dt>{key}</dt>
                <dd className="kv-val-cell">
                  {hex && (
                    <span
                      className="color-chip"
                      style={{ backgroundColor: value }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{hex || value}</span>
                  {canRegister && (
                    <button
                      type="button"
                      className="inline-rule-btn"
                      title={`${element.selector}의 ${key}: ${value}를 프로젝트 레드라인 기준으로 등록`}
                      onClick={() =>
                        onRegisterTokenRule({
                          selector: element.selector,
                          property: key,
                          expected: value,
                          name: `${element.tag} ${key}`,
                        })
                      }
                    >
                      +기준
                    </button>
                  )}
                </dd>
              </div>
            );
          })}
      </dl>

      <Button iconStart={Plus} onClick={onPin}>
        검수 의견 남기기
      </Button>
    </Card>
  );
}
