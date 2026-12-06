import React, { useState } from 'react';
import { Code, IconButton, Input, Select, Text, Textarea } from '@lucian-seo/lucian-ui/common';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { Card, Field } from '@lucian-seo/lucian-ui/composed';
import { Plus, Trash2 } from 'lucide-react';
import { apiCall } from '../../api/client.js';
import { Button } from '../../components/Primitives.jsx';

const ALLOWED_PROPERTIES = [
  'gap',
  'row-gap',
  'column-gap',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'width',
  'height',
  'min-height',
  'font-size',
  'line-height',
  'border-radius',
  'color',
  'background-color',
];

const RULE_PRESETS = [
  {
    id: 'enterprise-layout',
    label: '일반 SaaS 레이아웃 프리셋',
    rules: [
      { id: 'toolbar-gap', name: '툴바 간격', selector: '.toolbar', property: 'gap', expected: '16px', tolerance: 0.5 },
      { id: 'button-min-height', name: '기본 버튼 최소 높이', selector: 'button', property: 'min-height', expected: '32px', tolerance: 1 },
      { id: 'body-font-size', name: '본문 기본 글자 크기', selector: 'body', property: 'font-size', expected: '14px', tolerance: 0.5 },
    ],
  },
  {
    id: 'lucian-ui',
    label: 'Lucian UI 핵심 프리셋',
    rules: [
      { id: 'lucian-btn-height', name: 'Lucian Button 높이', selector: '[data-ds-component*="Button"]', property: 'min-height', expected: '36px', tolerance: 1 },
      { id: 'lucian-btn-radius', name: 'Lucian Button 모서리', selector: '[data-ds-component*="Button"]', property: 'border-radius', expected: '4px', tolerance: 0.5 },
      { id: 'lucian-input-height', name: 'Lucian Input 높이', selector: 'input:not([type="checkbox"]):not([type="radio"])', property: 'min-height', expected: '36px', tolerance: 1 },
    ],
  },
];

export function TokensModal({ project, perform, notify, close }) {
  const [mode, setMode] = useState('form');
  const [rules, setRules] = useState(() =>
    (project.tokens || []).map(rule => ({ ...rule }))
  );
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(project.tokens || [], null, 2)
  );
  const [draft, setDraft] = useState({
    name: '',
    selector: '',
    property: 'gap',
    expected: '16px',
    tolerance: '0.5',
  });

  const syncToJson = nextRules => {
    setRules(nextRules);
    setJsonText(JSON.stringify(nextRules, null, 2));
  };

  const switchMode = nextMode => {
    if (nextMode === 'form' && mode === 'json') {
      try {
        const parsed = JSON.parse(jsonText);
        if (!Array.isArray(parsed)) throw new Error();
        setRules(parsed);
      } catch {
        notify('JSON 형식이 올바르지 않아 폼 보기로 전환할 수 없습니다.');
        return;
      }
    } else if (nextMode === 'json' && mode === 'form') {
      setJsonText(JSON.stringify(rules, null, 2));
    }
    setMode(nextMode);
  };

  const addDraftRule = event => {
    event.preventDefault();
    if (!draft.selector.trim() || !draft.expected.trim()) {
      notify('CSS 선택자와 기준값을 입력하세요.');
      return;
    }
    const id = `rule-${Date.now().toString(36)}`;
    const next = [
      ...rules,
      {
        id,
        name: draft.name.trim() || `${draft.property} 기준`,
        selector: draft.selector.trim(),
        property: draft.property,
        expected: draft.expected.trim(),
        tolerance: Number(draft.tolerance) || 0,
      },
    ];
    syncToJson(next);
    setDraft({
      name: '',
      selector: '',
      property: draft.property,
      expected: '',
      tolerance: '0.5',
    });
  };

  const applyPreset = preset => {
    const existingIds = new Set(rules.map(rule => rule.id));
    const additions = preset.rules.filter(rule => !existingIds.has(rule.id));
    if (!additions.length) {
      notify('이미 해당 프리셋 규칙이 모두 포함되어 있습니다.');
      return;
    }
    syncToJson([...rules, ...additions]);
    notify(`${preset.label}에서 ${additions.length}개 규칙을 추가했습니다.`);
  };

  const removeRule = index => {
    syncToJson(rules.filter((_, idx) => idx !== index));
  };

  const saveAll = async event => {
    event.preventDefault();
    await perform('토큰 기준 저장', async () => {
      let payload = rules;
      if (mode === 'json') {
        try {
          payload = JSON.parse(jsonText);
        } catch {
          throw new Error('토큰 규칙 JSON을 확인하세요.');
        }
      }
      await apiCall(`/api/projects/${project.id}`, { tokens: payload }, 'PATCH');
      notify('기준을 저장했습니다. 다음 수집부터 새 기준으로 측정합니다.');
      close();
    });
  };

  return (
    <>
      <Text as="p" size="sm" tone="muted">
        라이브러리 토큰만으로 어떤 요소에 어떤 값을 적용할지 추정하지 않습니다. 실제 선택자와 검수할 CSS 속성·기준값을 등록하세요.
      </Text>

      <SegmentedControl
        name="tokens-mode"
        label="레드라인 기준 편집 방식"
        size="sm"
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'form', label: `규칙 편집 (${rules.length})` },
          { value: 'json', label: 'JSON 편집' },
        ]}
      />

      {mode === 'form' ? (
        <>
          <div className="preset-row">
            <Text size="xs" tone="muted">
              프리셋 추가:
            </Text>
            {RULE_PRESETS.map(preset => (
              <Button
                key={preset.id}
                variant="soft"
                tone="accent"
                iconStart={Plus}
                onClick={() => applyPreset(preset)}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <form className="token-add-form" onSubmit={addDraftRule}>
            <Field label="규칙 이름" size="sm">
              {field => (
                <Input
                  {...field}
                  size="sm"
                  value={draft.name}
                  onChange={event => setDraft({ ...draft, name: event.target.value })}
                  placeholder="예: 툴바 간격"
                />
              )}
            </Field>
            <Field label="CSS 선택자" size="sm" required>
              {field => (
                <Input
                  {...field}
                  size="sm"
                  value={draft.selector}
                  onChange={event => setDraft({ ...draft, selector: event.target.value })}
                  placeholder="예: .toolbar"
                />
              )}
            </Field>
            <Field label="속성" size="sm">
              {field => (
                <Select
                  {...field}
                  size="sm"
                  value={draft.property}
                  onChange={event => setDraft({ ...draft, property: event.target.value })}
                >
                  {ALLOWED_PROPERTIES.map(prop => (
                    <option key={prop} value={prop}>
                      {prop}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="기준값" size="sm" required>
              {field => (
                <Input
                  {...field}
                  size="sm"
                  value={draft.expected}
                  onChange={event => setDraft({ ...draft, expected: event.target.value })}
                  placeholder="예: 16px"
                />
              )}
            </Field>
            <Field label="오차(px)" size="sm">
              {field => (
                <Input
                  {...field}
                  size="sm"
                  type="number"
                  value={draft.tolerance}
                  onChange={event => setDraft({ ...draft, tolerance: event.target.value })}
                />
              )}
            </Field>
            <Button type="submit" iconStart={Plus}>
              추가
            </Button>
          </form>

          <div className="token-rule-list">
            {rules.map((rule, index) => (
              <Card variant="outlined" padding="sm" key={rule.id || index}>
                <div className="token-rule-item">
                  <div>
                    <Text as="strong" size="sm" weight="semibold">
                      {rule.name || rule.id}
                    </Text>
                    <Code>{rule.selector}</Code>
                  </div>
                  <span className="token-rule-spec">
                    {rule.property}: <strong>{rule.expected}</strong> (±{rule.tolerance ?? 0.5}px)
                  </span>
                  <IconButton
                    icon={Trash2}
                    label={`${rule.name || rule.selector} 규칙 삭제`}
                    variant="ghost"
                    tone="danger"
                    size="sm"
                    onClick={() => removeRule(index)}
                  />
                </div>
              </Card>
            ))}
            {!rules.length && (
              <Text as="p" size="xs" tone="muted">
                등록된 레드라인 규칙이 없습니다. 위 폼이나 프리셋으로 규칙을 추가하세요.
              </Text>
            )}
          </div>

          <div className="form-actions">
            <Button type="button" onClick={close}>
              취소
            </Button>
            <Button primary type="button" onClick={saveAll}>
              기준 저장
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={saveAll}>
          <Field label="프로젝트 토큰 규칙 (JSON)" size="sm">
            {field => (
              <Textarea
                {...field}
                rows={13}
                value={jsonText}
                onChange={event => setJsonText(event.target.value)}
              />
            )}
          </Field>
          <div className="form-actions">
            <Button type="button" onClick={close}>
              취소
            </Button>
            <Button primary type="submit">
              기준 저장
            </Button>
          </div>
        </form>
      )}

      <Text as="p" size="xs" tone="muted">
        색상은 getComputedStyle과 같은 rgb(...) 형식으로 입력하세요. 숫자 허용 오차는 px 값에만 적용합니다.
      </Text>
    </>
  );
}
