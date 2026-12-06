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
import { createTranslator } from '../../i18n.js';

export function ProfileManagerModal({ lang = 'ko', data, close, perform, notify }) {
  const t = createTranslator(lang);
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
    <Dialog title={t('profileModalTitle')} close={close} wide>
      <Tabs
        label={t('profileModalTitle')}
        variant="underline"
        size="sm"
        value={activeTab}
        onValueChange={setActiveTab}
        tabs={[
          { value: 'profiles', label: `${t('profileTabShared')} (${profiles.length})` },
          { value: 'projects', label: `${t('profileTabProjects')} (${projects.length})` },
        ]}
      >
        {activeTab === 'profiles' ? (
          <Stack gap={4}>
            <form onSubmit={handleCreateProfile}>
              <Card>
                <Stack gap={3}>
                  <Stack gap={1}>
                    <Text as="h3" size="sm" weight="semibold">
                      {t('profileCreateHeading')}
                    </Text>
                    <Text size="xs" tone="muted">
                      {t('profileCreateDesc')}
                    </Text>
                  </Stack>

                  <SimpleGrid columns={2} gap={3}>
                    <Field label={t('profileNameLabel')} required size="sm">
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          placeholder={t('profileNamePlaceholder')}
                          value={name}
                          onChange={event => setName(event.target.value)}
                        />
                      )}
                    </Field>
                    <Field label={t('profileLibsLabel')} optional size="sm">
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

                  <Field label={t('profileDescLabel')} optional size="sm">
                    {field => (
                      <Input
                        {...field}
                        size="sm"
                        placeholder={t('profileDescPlaceholder')}
                        value={description}
                        onChange={event => setDescription(event.target.value)}
                      />
                    )}
                  </Field>

                  <Field label={t('profileSkillLabel')} optional size="sm">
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
                            {t('profilePickFolder')}
                          </Button>
                        )}
                      </Group>
                    )}
                  </Field>

                  <Group justify="end">
                    <Button primary type="submit" iconStart={Plus}>
                      {t('profileCreateBtn')}
                    </Button>
                  </Group>
                </Stack>
              </Card>
            </form>

            {profiles.length === 0 ? (
              <EmptyState
                icon={Layers}
                size="sm"
                title={t('profileEmptyTitle')}
                description={t('profileEmptyDesc')}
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
                              {t('profileLinkedCount')} {linkedCount}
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
                          {t('profileDeleteBtn')}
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
                title={t('profileNoProjectsTitle')}
                description={t('profileNoProjectsDesc')}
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
                            {mode === 'inherit' ? t('modeInherit') : t('modeStandalone')}
                          </LucianBadge>
                        </Group>
                        <Text size="xs" tone="muted">
                          {proj.baseUrl}
                        </Text>
                      </Stack>
                      <Group gap={2} align="center">
                        <Select
                          size="sm"
                          aria-label={`${proj.name} ${t('profiles')}`}
                          value={mode}
                          onChange={event =>
                            handleProjectModeChange(proj, event.target.value, proj.profileId)
                          }
                        >
                          <option value="standalone">{t('modeStandaloneOption')}</option>
                          <option value="inherit" disabled={profiles.length === 0}>
                            {t('modeInheritOption')}
                          </option>
                        </Select>
                        {mode === 'inherit' && profiles.length > 0 && (
                          <Select
                            size="sm"
                            aria-label={`${proj.name} ${t('profileTabShared')}`}
                            value={proj.profileId || ''}
                            onChange={event =>
                              handleProjectModeChange(proj, 'inherit', event.target.value)
                            }
                          >
                            <option value="">{t('selectProfile')}</option>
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
