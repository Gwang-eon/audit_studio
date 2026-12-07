import React from 'react';
import { Avatar, IconButton, Input, Kbd, Select, Text } from '@lucian-seo/lucian-ui/common';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Box, Code2, KeyRound, LayoutGrid, Plus, Ruler, Scan, Search } from 'lucide-react';
import { LABELS } from '../../api/client.js';
import { Button, statusToTone } from '../../components/Primitives.jsx';
import { createTranslator } from '../../i18n.js';

export function ScreenSidebar({
  lang = 'ko',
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
  const t = createTranslator(lang);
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
            {project?.name || t('newProjectPlaceholder')}
          </Text>
          <Text as="div" size="xs" tone="muted" truncate>
            {project ? new URL(project.baseUrl).host : t('connectLocalhost')}
          </Text>
        </div>
      </div>

      <nav className="registry-nav" aria-label={t('workspaceTitle')}>
        <button type="button" onClick={() => onOpenModal('libraries')} disabled={!project}>
          <Box size={15} aria-hidden="true" />
          <span>{t('designLibraries')}</span>
          <span className="registry-nav-count">{project?.libraries.length || '—'}</span>
        </button>
        <button type="button" onClick={() => onOpenModal('skills')} disabled={!project}>
          <Code2 size={15} aria-hidden="true" />
          <span>{t('llmSkills')}</span>
          <span className="registry-nav-count">{project?.skillIds.length || '—'}</span>
        </button>
        <button type="button" onClick={() => onOpenModal('tokens')} disabled={!project}>
          <Ruler size={15} aria-hidden="true" />
          <span>{t('redlineSpecs')}</span>
          <span className="registry-nav-count">{project?.tokens.length || '—'}</span>
        </button>
        <button type="button" onClick={() => onOpenModal('connection')} disabled={!project}>
          <KeyRound size={15} aria-hidden="true" />
          <span>인증 · 로그인</span>
          <span className="registry-nav-count">
            {project?.hasSavedSession || project?.hasAuthHeaders ? '연결됨' : '미설정'}
          </span>
        </button>
      </nav>

      <div className="screen-heading">
        <Text as="h2" size="xs" weight="semibold" tone="muted">
          {t('menusAndScreens')}
        </Text>
        <IconButton
          icon={Plus}
          label={t('addScreen')}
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
        placeholder={t('searchScreens')}
        aria-label={t('searchScreens')}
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
            {t('sidebarEmptyHint')}
          </Text>
        )}
      </div>

      {screen && patterns.length > 0 && (
        <div className="pattern-assign">
          <Text size="xs" weight="medium" tone="muted">
            {t('screenPattern')}
          </Text>
          <Select
            size="sm"
            aria-label={t('screenPattern')}
            value={screen.patternId || ''}
            onChange={event => onUpdateScreenPattern(screen.id, event.target.value)}
          >
            <option value="">{t('patternUnassigned')}</option>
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
          {t('autoDiscover')}
        </Button>
        <Text as="p" size="xs" tone="muted" className="sidebar-bottom-note">
          {t('sidebarFooterHint')}
        </Text>
      </div>
    </aside>
  );
}
