import React from 'react';
import { IconButton, Select, Text } from '@lucian-seo/lucian-ui/common';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Download, Layers, Link2, Plus, Scan, Trash2 } from 'lucide-react';
import { Badge, Button } from './Primitives.jsx';
import { DisplaySettingsPopover } from './DisplaySettingsPopover.jsx';
import { createTranslator } from '../i18n.js';

export function TopBar({
  projects,
  projectId,
  project,
  screen,
  run,
  display,
  onChangeDisplay,
  onSelectProject,
  onOpenModal,
}) {
  const t = createTranslator(display?.lang);
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <Scan size={18} />
        </span>
        <Text as="strong" size="sm" weight="semibold">
          Audit Studio
        </Text>
      </div>

      <div className="project-switch">
        <StatusDot
          label={project?.connectedAt ? '프로젝트 연결됨' : '연결 대기'}
          labelHidden
          tone={project?.connectedAt ? 'success' : 'neutral'}
          size="sm"
        />
        <Select
          size="sm"
          aria-label="현재 프로젝트"
          value={projectId}
          onChange={event => onSelectProject(event.target.value)}
        >
          <option value="">{t('selectProject')}</option>
          {projects.map(item => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <IconButton
          icon={Plus}
          label={t('addProject')}
          variant="ghost"
          tone="neutral"
          size="sm"
          onClick={() => onOpenModal('project')}
        />
        {project && (
          <IconButton
            icon={Trash2}
            label={t('deleteProject')}
            variant="ghost"
            tone="danger"
            size="sm"
            onClick={() => onOpenModal('delete-project')}
          />
        )}
      </div>

      <Text
        as="h1"
        size="sm"
        weight="medium"
        tone="muted"
        truncate
        className="workspace-title"
        title={screen?.url}
      >
        {screen?.name || t('workspaceTitle')}
      </Text>

      <div className="top-actions">
        {run && <Badge value={run.previewOf ? '미리보기' : run.verdict} />}
        <Button iconStart={Layers} onClick={() => onOpenModal('profiles')}>
          {t('profiles')}
        </Button>
        <Button iconStart={Link2} onClick={() => onOpenModal('connection')}>
          {t('connection')}
        </Button>
        <Button
          primary
          iconStart={Download}
          disabled={!project}
          onClick={() => onOpenModal('export')}
        >
          {t('export')}
        </Button>
        {display && onChangeDisplay && (
          <DisplaySettingsPopover settings={display} onChange={onChangeDisplay} />
        )}
      </div>
    </header>
  );
}
