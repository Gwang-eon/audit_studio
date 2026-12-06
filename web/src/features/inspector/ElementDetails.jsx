import React from 'react';
import { Code, SimpleGrid, Text } from '@lucian-seo/lucian-ui/common';
import { Card } from '@lucian-seo/lucian-ui/composed';
import { Plus } from 'lucide-react';
import { formatNumber } from '../../api/client.js';
import { Button } from '../../components/Primitives.jsx';

export function ElementDetails({ element, compare, onPin }) {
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
        {element.component && ' · DOM 선언값 (소스 확인 필요)'}
      </Text>

      <dl className="kv-list mono">
        {Object.entries(element.styles)
          .filter(([, value]) => value && value !== 'normal')
          .map(([key, value]) => (
            <div className="kv-row" key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>

      <Button iconStart={Plus} onClick={onPin}>
        검수 의견 남기기
      </Button>
    </Card>
  );
}
