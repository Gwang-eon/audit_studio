import React, { useEffect, useState } from 'react';
import { Group, Text } from '@lucian-seo/lucian-ui/common';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { Check, Copy, Download, FileCode2, Users } from 'lucide-react';
import { apiCall, copyText, saveExportFile } from '../../api/client.js';
import { Button, Dialog } from '../../components/Primitives.jsx';

export function ActionBriefModal({
  open,
  project,
  currentScreen,
  selectedRuleIds,
  initialScope = 'selected',
  onClose,
  onNotify,
}) {
  const [audience, setAudience] = useState('agent');
  const [scope, setScope] = useState(initialScope);
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedRules = [...(selectedRuleIds || [])];
  const effectiveScope =
    scope === 'selected' && selectedRules.length === 0 ? 'project' : scope;

  useEffect(() => {
    setScope(initialScope);
  }, [initialScope, open]);

  useEffect(() => {
    if (!open || !project) return;
    let active = true;
    setLoading(true);
    const payload = {
      audience,
      ...(effectiveScope === 'screen' && currentScreen ? { screenIds: [currentScreen.id] } : {}),
      ...(effectiveScope === 'selected' && selectedRules.length ? { ruleIds: selectedRules } : {}),
    };
    apiCall(`/api/projects/${project.id}/action-brief`, payload, 'POST')
      .then(result => {
        if (active) setBrief(result);
      })
      .catch(error => {
        if (active) onNotify?.(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, project?.id, audience, effectiveScope, currentScreen?.id, selectedRules.join(',')]);

  if (!open || !project) return null;

  const handleCopy = async () => {
    if (!brief?.markdown) return;
    await copyText(brief.markdown);
    setCopied(true);
    onNotify?.(
      audience === 'agent'
        ? 'AI · 개발 수정 프롬프트를 클립보드에 복사했습니다.'
        : '팀 리뷰용 UX 진단 리포트를 클립보드에 복사했습니다.'
    );
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMd = async () => {
    if (!brief?.markdown) return;
    const filename =
      audience === 'agent'
        ? `${project.name}-ai-fix-prompt.md`
        : `${project.name}-ux-review-report.md`;
    await saveExportFile(brief.markdown, filename, 'md');
    onNotify?.(`${filename} 파일을 저장했습니다.`);
  };

  const handleDownloadJsonHandoff = async () => {
    const query =
      effectiveScope === 'screen' && currentScreen?.lastRunId
        ? `?runId=${currentScreen.lastRunId}`
        : '';
    const jsonData = await apiCall(`/api/projects/${project.id}/handoff${query}`);
    const content =
      typeof jsonData === 'string' ? jsonData : JSON.stringify(jsonData, null, 2);
    await saveExportFile(content, `${project.name}-audit-evidence.json`, 'json');
    onNotify?.('구조화 근거 JSON 핸드오프를 저장했습니다.');
  };

  return (
    <Dialog
      title="개선 브리프 · 수정 지시서 전달"
      close={onClose}
      wide
    >
      <div className="brief-controls">
        <SegmentedControl
          name="brief-audience"
          label="전달 대상"
          size="sm"
          value={audience}
          onChange={setAudience}
          options={[
            { value: 'agent', label: 'AI · 개발 수정 프롬프트' },
            { value: 'team', label: '기획 · 디자인 팀 리포트' },
          ]}
        />

        <SegmentedControl
          name="brief-scope"
          label="포함 범위"
          size="sm"
          value={effectiveScope}
          onChange={setScope}
          options={[
            ...(selectedRules.length > 0
              ? [{ value: 'selected', label: `선택 항목 (${selectedRules.length})` }]
              : []),
            ...(currentScreen
              ? [{ value: 'screen', label: `현재 화면 (${currentScreen.name})` }]
              : []),
            { value: 'project', label: '프로젝트 전체' },
          ]}
        />
      </div>

      <div className="brief-purpose-note">
        {audience === 'agent' ? (
          <>
            <FileCode2 size={15} aria-hidden="true" />
            <Text size="xs" tone="muted">
              Claude Code · Codex · Cursor 또는 담당 개발자에게 그대로 전달해 코드·스타일을 바로 수정하고 재검증할 수 있는 작업 지시서입니다.
            </Text>
          </>
        ) : (
          <>
            <Users size={15} aria-hidden="true" />
            <Text size="xs" tone="muted">
              기획자·디자이너·팀 리뷰에서 우선순위와 UX 개선 방향을 의사결정하기 위한 요약 리포트입니다.
            </Text>
          </>
        )}
      </div>

      <pre className="brief-preview" tabIndex={0} aria-label="생성된 브리프 미리보기">
        {loading ? '실측 데이터를 바탕으로 브리프를 생성하고 있습니다...' : brief?.markdown || ''}
      </pre>

      <Group gap={2} justify="end" className="brief-actions">
        <Button onClick={handleDownloadJsonHandoff}>근거 JSON 저장</Button>
        <Button iconStart={Download} disabled={!brief?.markdown} onClick={handleDownloadMd}>
          Markdown 저장
        </Button>
        <Button
          primary
          iconStart={copied ? Check : Copy}
          disabled={!brief?.markdown}
          onClick={handleCopy}
        >
          {copied ? '복사됨' : '클립보드 복사'}
        </Button>
      </Group>
    </Dialog>
  );
}
