import React from 'react';
import { IconButton, Select, Text } from '@lucian-seo/lucian-ui/common';
import { StatusDot } from '@lucian-seo/lucian-ui/derived';
import { Download, Layers, Link2, Plus, Scan, Trash2 } from 'lucide-react';
import { Badge, Button } from './Primitives.jsx';

export function TopBar({
  projects,
  projectId,
  project,
  screen,
  run,
  onSelectProject,
  onOpenModal,
}) {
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
          <option value="">프로젝트 선택</option>
          {projects.map(item => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <IconButton
          icon={Plus}
          label="프로젝트 추가"
          variant="ghost"
          tone="neutral"
          size="sm"
          onClick={() => onOpenModal('project')}
        />
        {project && (
          <IconButton
            icon={Trash2}
            label="프로젝트 삭제"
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
        {screen?.name || '검수 작업실'}
      </Text>

      <div className="top-actions">
        {run && <Badge value={run.previewOf ? '미리보기' : run.verdict} />}
        <Button iconStart={Layers} onClick={() => onOpenModal('profiles')}>
          규칙·프로필
        </Button>
        <Button iconStart={Link2} onClick={() => onOpenModal('connection')}>
          연결 설정
        </Button>
        <Button
          primary
          iconStart={Download}
          disabled={!project}
          onClick={() => onOpenModal('export')}
        >
          내보내기
        </Button>
      </div>
    </header>
  );
}
