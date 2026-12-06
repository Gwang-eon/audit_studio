import React, { useState } from 'react';
import {
  Badge as LucianBadge,
  Group,
  Input,
  Select,
  SimpleGrid,
  Stack,
  Text,
} from '@lucian-seo/lucian-ui/common';
import { Card, EmptyState, Field, Tabs } from '@lucian-seo/lucian-ui/composed';
import { FolderOpen, Layers, Plus, Trash2 } from 'lucide-react';
import { apiCall, isTauriRuntime, pickDirectory } from '../../api/client.js';
import { Button, Dialog } from '../../components/Primitives.jsx';

export function ProfileManagerModal({ data, close, perform, notify }) {
  const profiles = data.profiles || [];
  const projects = data.projects || [];
  const [activeTab, setActiveTab] = useState('profiles');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [libraries, setLibraries] = useState('@lucian-seo/lucian-ui');
  const [skillPath, setSkillPath] = useState('');

  const handleCreateProfile = event => {
    event.preventDefault();
    if (!name.trim()) return;
    perform('공유 프로필 생성', async () => {
      await apiCall('/api/profiles', {
        name: name.trim(),
        description: description.trim(),
        libraries: libraries
          .split(',')
          .map(item => item.trim())
          .filter(Boolean),
        skillPath: skillPath.trim() || null,
      });
      setName('');
      setDescription('');
      setSkillPath('');
      notify('공유 규칙 프로필을 생성했습니다.');
    });
  };

  const handlePickSkillDir = async () => {
    const dir = await pickDirectory('LLM 스킬 디렉터리 선택');
    if (dir) setSkillPath(dir);
  };

  const handleDeleteProfile = profile => {
    perform('프로필 삭제', async () => {
      await apiCall(`/api/profiles/${profile.id}`, {}, 'DELETE');
      notify(`"${profile.name}" 프로필을 삭제했습니다. 연결 프로젝트는 독립형으로 전환되었습니다.`);
    });
  };

  const handleProjectModeChange = (proj, nextMode, nextProfileId) => {
    perform('프로젝트 정책 모드 변경', async () => {
      await apiCall(
        `/api/projects/${proj.id}`,
        {
          profileMode: nextMode,
          profileId: nextMode === 'inherit' ? nextProfileId || profiles[0]?.id || null : null,
        },
        'PATCH'
      );
      notify(
        nextMode === 'inherit'
          ? `"${proj.name}"을(를) 공유 프로필 구독 모드로 전환했습니다.`
          : `"${proj.name}"을(를) 독립형 모드로 전환했습니다.`
      );
    });
  };

  return (
    <Dialog title="규칙 프로필 · 프로젝트 관리" close={close} wide>
      <Tabs
        label="규칙 관리 영역"
        variant="underline"
        size="sm"
        value={activeTab}
        onValueChange={setActiveTab}
        tabs={[
          { value: 'profiles', label: `공유 프로필 (${profiles.length})` },
          { value: 'projects', label: `프로젝트 연결 (${projects.length})` },
        ]}
      >
        {activeTab === 'profiles' ? (
          <Stack gap={4}>
            <form onSubmit={handleCreateProfile}>
              <Card>
                <Stack gap={3}>
                  <Stack gap={1}>
                    <Text as="h3" size="sm" weight="semibold">
                      새 공유 기준 프로필 만들기
                    </Text>
                    <Text size="xs" tone="muted">
                      같은 디자인 라이브러리와 패턴·규칙을 공유하는 여러 프로젝트에 한 번에 적용할 기준셋입니다.
                    </Text>
                  </Stack>

                  <SimpleGrid columns={2} gap={3}>
                    <Field label="프로필 이름" required size="sm">
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          placeholder="예: Lucian UI 관리자 표준"
                          value={name}
                          onChange={event => setName(event.target.value)}
                        />
                      )}
                    </Field>
                    <Field label="공유 라이브러리 (쉼표 구분)" optional size="sm">
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          placeholder="@lucian-seo/lucian-ui"
                          value={libraries}
                          onChange={event => setLibraries(event.target.value)}
                        />
                      )}
                    </Field>
                  </SimpleGrid>

                  <Field label="설명" optional size="sm">
                    {field => (
                      <Input
                        {...field}
                        size="sm"
                        placeholder="사내 어드민 공통 토큰·패턴·접근성 기준"
                        value={description}
                        onChange={event => setDescription(event.target.value)}
                      />
                    )}
                  </Field>

                  <Field label="공통 LLM 스킬 경로" optional size="sm">
                    {field => (
                      <Group gap={2}>
                        <Input
                          {...field}
                          size="sm"
                          placeholder="skills/ui-ux-redline-audit"
                          value={skillPath}
                          onChange={event => setSkillPath(event.target.value)}
                        />
                        {isTauriRuntime() && (
                          <Button
                            type="button"
                            iconStart={FolderOpen}
                            onClick={handlePickSkillDir}
                          >
                            폴더 선택
                          </Button>
                        )}
                      </Group>
                    )}
                  </Field>

                  <Group justify="end">
                    <Button primary type="submit" iconStart={Plus}>
                      프로필 생성
                    </Button>
                  </Group>
                </Stack>
              </Card>
            </form>

            {profiles.length === 0 ? (
              <EmptyState
                icon={Layers}
                size="sm"
                title="등록된 공유 프로필이 없습니다"
                description="동일한 디자인 시스템을 사용하는 프로젝트가 여러 개라면 공유 프로필을 만들어 규칙을 일괄 관리하세요."
              />
            ) : (
              <Stack gap={2}>
                {profiles.map(profile => {
                  const linkedCount = projects.filter(
                    proj => proj.profileMode === 'inherit' && proj.profileId === profile.id
                  ).length;
                  return (
                    <Card key={profile.id}>
                      <Group justify="between" align="center" gap={3}>
                        <Stack gap={1}>
                          <Group gap={2} align="center">
                            <Text as="strong" size="sm" weight="semibold">
                              {profile.name}
                            </Text>
                            <LucianBadge size="sm" tone="accent">
                              연결 프로젝트 {linkedCount}
                            </LucianBadge>
                          </Group>
                          {profile.description && (
                            <Text size="xs" tone="muted">
                              {profile.description}
                            </Text>
                          )}
                          <Group gap={1} wrap="wrap">
                            {(profile.libraries || []).map(lib => (
                              <LucianBadge key={lib} size="sm" tone="neutral">
                                {lib}
                              </LucianBadge>
                            ))}
                          </Group>
                        </Stack>
                        <Button
                          iconStart={Trash2}
                          onClick={() => handleDeleteProfile(profile)}
                        >
                          삭제
                        </Button>
                      </Group>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </Stack>
        ) : (
          <Stack gap={2}>
            {projects.length === 0 ? (
              <EmptyState
                icon={Layers}
                size="sm"
                title="등록된 프로젝트가 없습니다"
                description="상단 프로젝트 추가 버튼으로 검수 대상 프로젝트를 먼저 등록하세요."
              />
            ) : (
              projects.map(proj => {
                const mode = proj.profileMode === 'inherit' ? 'inherit' : 'standalone';
                return (
                  <Card key={proj.id}>
                    <Group justify="between" align="center" gap={3} wrap="wrap">
                      <Stack gap={1}>
                        <Group gap={2} align="center">
                          <Text as="strong" size="sm" weight="semibold">
                            {proj.name}
                          </Text>
                          <LucianBadge
                            size="sm"
                            tone={mode === 'inherit' ? 'accent' : 'neutral'}
                          >
                            {mode === 'inherit' ? '공유형' : '독립형'}
                          </LucianBadge>
                        </Group>
                        <Text size="xs" tone="muted">
                          {proj.baseUrl}
                        </Text>
                      </Stack>
                      <Group gap={2} align="center">
                        <Select
                          size="sm"
                          aria-label={`${proj.name} 규칙 모드`}
                          value={mode}
                          onChange={event =>
                            handleProjectModeChange(proj, event.target.value, proj.profileId)
                          }
                        >
                          <option value="standalone">독립형 (자체 규칙)</option>
                          <option value="inherit" disabled={profiles.length === 0}>
                            공유형 (프로필 구독)
                          </option>
                        </Select>
                        {mode === 'inherit' && profiles.length > 0 && (
                          <Select
                            size="sm"
                            aria-label={`${proj.name} 공유 프로필`}
                            value={proj.profileId || ''}
                            onChange={event =>
                              handleProjectModeChange(proj, 'inherit', event.target.value)
                            }
                          >
                            <option value="">프로필 선택</option>
                            {profiles.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Group>
                    </Group>
                  </Card>
                );
              })
            )}
          </Stack>
        )}
      </Tabs>
    </Dialog>
  );
}
