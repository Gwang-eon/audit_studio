import React from 'react';
import { Avatar, IconButton, Input, Kbd, Select, Text } from '@lucian-seo/lucian-ui/common';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Box, Code2, LayoutGrid, Plus, Ruler, Scan, Search } from 'lucide-react';
import { LABELS } from '../../api/client.js';
import { Button, statusToTone } from '../../components/Primitives.jsx';

export function ScreenSidebar({
  project,
  screenId,
  screen,
  patterns = [],
  search,
  busy,
  onSearchChange,
  onSelectScreen,
  onUpdateScreenPattern,
  onOpenModal,
  onDiscover,
}) {
  const filteredScreens =
    project?.screens.filter(item =>
      `${item.name} ${item.url} ${item.stateLabel}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ) || [];

  return (
    <aside className="sidebar">
      <div className="sidebar-heading">
        <Text size="xs" weight="medium" tone="muted">
          PROJECT WORKSPACE
        </Text>
        <Kbd size="sm">01</Kbd>
      </div>

      <div className="project-card">
        <Avatar
          name={project?.name || 'Audit Studio'}
          size="sm"
          shape="rounded"
          tint="auto"
          decorative
        />
        <div>
          <Text as="strong" size="sm" weight="semibold" truncate>
            {project?.name || '새 검수 프로젝트'}
          </Text>
          <Text as="div" size="xs" tone="muted" truncate>
            {project ? new URL(project.baseUrl).host : 'localhost를 연결하세요'}
          </Text>
        </div>
      </div>

      <nav className="registry-nav" aria-label="프로젝트 설정">
        <button type="button" onClick={() => onOpenModal('libraries')} disabled={!project}>
          <Box size={15} aria-hidden="true" />
          <span>디자인 라이브러리</span>
          <span className="registry-nav-count">{project?.libraries.length || '—'}</span>
        </button>
        <button type="button" onClick={() => onOpenModal('skills')} disabled={!project}>
          <Code2 size={15} aria-hidden="true" />
          <span>LLM 검수 스킬</span>
          <span className="registry-nav-count">{project?.skillIds.length || '—'}</span>
        </button>
        <button type="button" onClick={() => onOpenModal('tokens')} disabled={!project}>
          <Ruler size={15} aria-hidden="true" />
          <span>레드라인 기준</span>
          <span className="registry-nav-count">{project?.tokens.length || '—'}</span>
        </button>
      </nav>

      <div className="screen-heading">
        <Text as="h2" size="xs" weight="semibold" tone="muted">
          메뉴 & 화면
        </Text>
        <IconButton
          icon={Plus}
          label="화면 추가"
          variant="ghost"
          tone="neutral"
          size="sm"
          disabled={!project}
          onClick={() => onOpenModal('screen')}
        />
      </div>

      <Input
        size="sm"
        iconStart={Search}
        placeholder="화면 검색"
        aria-label="화면 검색"
        value={search}
        onChange={event => onSearchChange(event.target.value)}
      />

      <div className="screen-list">
        {filteredScreens.map(item => {
          const parsed = new URL(item.url);
          return (
            <button
              type="button"
              className={`screen-item ${item.id === screenId ? 'active' : ''}`}
              key={item.id}
              onClick={() => onSelectScreen(item.id)}
            >
              <LayoutGrid size={14} aria-hidden="true" />
              <span>
                <Text as="strong" size="xs" weight="semibold" truncate>
                  {item.name}
                </Text>
                <Text as="div" size="xs" tone="muted" truncate>
                  {item.stateLabel || parsed.pathname + parsed.hash}
                </Text>
              </span>
              <StatusDot
                label={LABELS[item.status] || item.status}
                labelHidden
                tone={statusToTone(item.status)}
                size="sm"
              />
            </button>
          );
        })}
        {!project && (
          <Text as="p" size="xs" tone="muted">
            프로젝트를 등록하면 화면별 검수 현황이 여기에 표시됩니다.
          </Text>
        )}
      </div>

      {screen && patterns.length > 0 && (
        <div className="pattern-assign">
          <Text size="xs" weight="medium" tone="muted">
            화면 패턴
          </Text>
          <Select
            size="sm"
            aria-label="현재 화면 패턴"
            value={screen.patternId || ''}
            onChange={event => onUpdateScreenPattern(screen.id, event.target.value)}
          >
            <option value="">미지정 / Custom</option>
            {patterns.map(pat => (
              <option key={pat.id} value={pat.id}>
                {pat.label}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="sidebar-bottom">
        <Button
          fullWidth
          iconStart={Scan}
          disabled={!project || !!busy}
          onClick={onDiscover}
        >
          자동 탐색 (선택)
        </Button>
        <Text as="p" size="xs" tone="muted" className="sidebar-bottom-note">
          확장 수집 시 현재 화면의 메뉴 링크도 자동으로 등록됩니다.
        </Text>
      </div>
    </aside>
  );
}
