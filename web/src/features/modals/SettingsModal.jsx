import React, { useState } from 'react';
import { Checkbox, Code, FileInput, Group, Input, Select, SimpleGrid, Stack, Text, Textarea } from '@lucian-seo/lucian-ui/common';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { Callout, Card, Disclosure, Field } from '@lucian-seo/lucian-ui/composed';
import { ArrowRight, Box, Copy, Download, FolderOpen } from 'lucide-react';
import {
  apiCall,
  exportCapturePng,
  exportHandoff,
  fetchHandoffMarkdown,
  isTauriRuntime,
  pickDirectory,
} from '../../api/client.js';
import { Button, Dialog } from '../../components/Primitives.jsx';
import { TokensModal } from './TokensModal.jsx';

const MODAL_TITLES = {
  project: '프로젝트 연결',
  'delete-project': '프로젝트 삭제',
  libraries: '디자인 라이브러리 등록',
  skills: 'LLM 검수 스킬 (Agent Skill 번들)',
  tokens: '프로젝트 레드라인 기준',
  'pattern-override': '프로젝트 화면 패턴 규칙 보정',
  connection: '브라우저 연결',
  screen: '화면 등록',
  export: '보정 내역 내보내기',
  remediate: '마크업·컴포넌트 보정 지시',
  review: '수동 검수 근거',
  pin: '검수 의견 등록',
};

const SKILL_ROLE_OPTIONS = [
  ['general', '공통 (general)'],
  ['ux-audit', 'UX 검수 (ux-audit)'],
  ['redline', '레드라인 · 토큰 (redline)'],
  ['markup-fix', '마크업 · 컴포넌트 보정 (markup-fix)'],
  ['a11y', '접근성 (a11y)'],
  ['design-system', '디자인 시스템 (design-system)'],
];

export function SettingsModal({
  modal,
  close,
  project,
  data,
  run,
  element,
  perform,
  notify,
  setProjectId,
  setScreenId,
  setRun,
  onOpenLogin,
  onCaptureLoginPage,
}) {
  const type = typeof modal === 'string' ? modal : modal.type;
  const [projectDir, setProjectDir] = useState('');
  const [openLoginAfterCreate, setOpenLoginAfterCreate] = useState(false);
  const [skillTab, setSkillTab] = useState('registered');
  const [skillFiles, setSkillFiles] = useState([]);
  const [skillRole, setSkillRole] = useState('ux-audit');
  const [skillDir, setSkillDir] = useState('');
  const [skillText, setSkillText] = useState('');
  const [selectedSkillIds, setSelectedSkillIds] = useState(project?.skillIds || []);
  const [patternNote, setPatternNote] = useState(modal?.patternMatch?.projectNote || '');
  const [disabledSlots, setDisabledSlots] = useState(() =>
    (modal?.patternMatch?.slots || []).filter(s => s.excluded).map(s => s.id)
  );
  const [slotSelectors, setSlotSelectors] = useState(() =>
    Object.fromEntries((modal?.patternMatch?.slots || []).map(s => [s.id, s.selector]))
  );

  const base = project ? `/api/projects/${project.id}` : '';

  const submitForm = (label, handler) => async event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    await perform(label, async () => handler(fields));
  };

  return (
    <Dialog
      title={MODAL_TITLES[type]}
      close={close}
      wide={['libraries', 'connection', 'tokens', 'skills', 'pattern-override'].includes(type)}
    >
      {type === 'project' && (
        <>
          <Text as="p" size="sm" tone="muted">
            실행 중인 앱의 URL을 등록하세요. 프로젝트 폴더를 지정하면 설치된 npm 라이브러리와 import 내역도 확인할 수 있습니다.
          </Text>
          <form
            onSubmit={submitForm('프로젝트 등록', async fields => {
              const created = await apiCall('/api/projects', fields);
              setProjectId(created.id);
              setScreenId(created.screens[0].id);
              close();
              if (openLoginAfterCreate) {
                onOpenLogin?.(created.id);
              }
            })}
          >
            <Field label="프로젝트 이름" optional>
              {field => <Input {...field} name="name" placeholder="예: 고객 관리 서비스" />}
            </Field>
            <Field label="로컬 서버 URL" required>
              {field => (
                <Input {...field} name="baseUrl" type="url" placeholder="http://localhost:3000" />
              )}
            </Field>
            <Field
              label="로그인 페이지 URL"
              optional
              hint="로그인이 필요한 앱이면 로그인 주소를 미리 등록하세요 (예: http://localhost:3218/login)"
            >
              {field => (
                <Input
                  {...field}
                  name="loginUrl"
                  type="url"
                  placeholder="비워 두면 시작 URL로 열립니다"
                />
              )}
            </Field>
            <Checkbox
              size="sm"
              checked={openLoginAfterCreate}
              onChange={e => setOpenLoginAfterCreate(e.target.checked)}
            >
              등록 직후 로그인 브라우저를 열어 인증 세션 먼저 연결
            </Checkbox>
            <Field
              label="프로젝트 폴더"
              optional
              hint="서버가 실행되는 컴퓨터의 절대 경로"
            >
              {field => (
                <Group gap={2} align="center">
                  <Input
                    {...field}
                    name="directory"
                    value={projectDir}
                    onChange={e => setProjectDir(e.target.value)}
                    placeholder="/Users/me/projects/my-app"
                  />
                  {isTauriRuntime() && (
                    <Button
                      type="button"
                      variant="soft"
                      iconStart={FolderOpen}
                      onClick={async () => {
                        const selected = await pickDirectory('대상 프로젝트 폴더 선택');
                        if (selected) setProjectDir(selected);
                      }}
                    >
                      폴더 선택
                    </Button>
                  )}
                </Group>
              )}
            </Field>
            <Group justify="end" gap={2}>
              <Button type="button" onClick={close}>
                취소
              </Button>
              <Button primary type="submit" iconEnd={ArrowRight}>
                프로젝트 등록
              </Button>
            </Group>
          </form>
          <Callout tone="neutral">
            대상 앱과 라이브러리는 프로젝트마다 다르게 등록합니다. 등록만으로 연결·검수 완료 상태가 되지 않습니다.
          </Callout>
        </>
      )}

      {type === 'delete-project' && project && (
        <>
          <Text as="p" size="sm">
            <strong>{project.name}</strong> ({project.baseUrl}) 프로젝트를 삭제하시겠습니까?
          </Text>
          <Callout tone="danger">
            이 프로젝트에 저장된 모든 화면 목록, 검수 실행 기록, 캡처 PNG가 로컬 저장소에서 영구 삭제됩니다. 대상 앱의 실제 소스 파일은 건드리지 않습니다.
          </Callout>
          <Group justify="end" gap={2}>
            <Button type="button" onClick={close}>
              취소
            </Button>
            <Button
              variant="solid"
              tone="danger"
              onClick={() =>
                perform('프로젝트 삭제', async () => {
                  await apiCall(base, {}, 'DELETE');
                  setProjectId('');
                  setScreenId('');
                  setRun(null);
                  notify(`"${project.name}" 프로젝트를 삭제했습니다.`);
                  close();
                })
              }
            >
              프로젝트 삭제
            </Button>
          </Group>
        </>
      )}

      {type === 'connection' && (
        <>
          <Text as="p" size="sm" tone="muted">
            로그인된 화면과 클릭으로 나타나는 상태는 확장으로 수집합니다. 반복 순회는 Playwright를 선택해 사용할 수 있습니다.
          </Text>
          <SimpleGrid columns={2} gap={5}>
            <section className="connection-col">
              <Text size="xs" weight="semibold" tone="accent">
                01 / 기본 연결
              </Text>
              <Text as="h3" size="lg" weight="semibold">
                브라우저 확장
              </Text>
              <ol>
                <li>
                  <Code>npm run build</Code>로 확장을 준비합니다.
                </li>
                <li>
                  <Code>chrome://extensions</Code>에서 개발자 모드를 켜고 이 저장소의{' '}
                  <Code>extension/</Code> 폴더를 ‘압축해제된 확장 프로그램’으로 로드합니다.
                </li>
                <li>대상 앱을 원하는 화면으로 연 뒤 확장 아이콘을 클릭합니다.</li>
                <li>
                  Studio 주소와 아래 연결 키를 넣고 프로젝트를 선택한 뒤 현재 화면을 수집합니다.
                </li>
              </ol>
              <Field label="연결 키" size="sm">
                {field => (
                  <Input {...field} size="sm" readOnly type="password" value={data.token || ''} />
                )}
              </Field>
              <Button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(data.token);
                    notify('연결 키를 복사했습니다.');
                  } catch {
                    notify('복사할 수 없습니다. 입력란을 선택해 직접 복사하세요.');
                  }
                }}
              >
                연결 키 복사
              </Button>
              <Text as="p" size="xs" tone="muted">
                확장은 전체 페이지 스크롤 캡처(긴 화면 이어붙이기)와 현재 뷰포트 단독 캡처를 모두 지원합니다.
              </Text>
            </section>

            <section className="connection-col">
              <Text size="xs" weight="semibold" tone="accent">
                02 / 선택 자동화
              </Text>
              <Text as="h3" size="lg" weight="semibold">
                Playwright
              </Text>
              <Text as="p" size="sm" tone="muted">
                메뉴 링크를 같은 출처에서 순회하고 실제 뷰포트별 화면을 측정합니다.
              </Text>
              <Code block>{'npm install playwright\nnpm run browser:install'}</Code>
              <Text as="p" size="sm" tone="muted">
                자동 탐색은 링크만 따라가며, 폼 제출이나 저장·삭제 액션을 실행하지 않습니다.
              </Text>
              <Text as="p" size="xs" tone="muted">
                로그인 브라우저에서 로그인하면 인증 세션이 자동으로 로컬(0600)에 저장되어, 창을 닫거나 서버를 재시작해도 로그인 이후 화면을 계속 수집할 수 있습니다.
              </Text>
              {project && (
                <Stack gap={2}>
                  <Callout tone={project.hasSavedSession || project.hasAuthHeaders ? 'success' : 'neutral'}>
                    인증 상태:{' '}
                    <strong>
                      {project.hasSavedSession
                        ? '로그인 세션 저장됨'
                        : project.hasAuthHeaders
                          ? '인증 헤더 등록됨'
                          : '미연결 (로그인이 필요한 앱은 먼저 로그인하세요)'}
                    </strong>
                  </Callout>
                  <Group gap={2} wrap="wrap">
                    <Button primary onClick={() => onOpenLogin?.(project.id)}>
                      로그인 브라우저 열기
                    </Button>
                    <Button
                      variant="soft"
                      tone="accent"
                      onClick={() => onCaptureLoginPage?.()}
                    >
                      열린 로그인 창 현재 화면 수집
                    </Button>
                    <Button
                      variant="soft"
                      onClick={() =>
                        perform('로그인 세션 저장', async () => {
                          const res = await apiCall(`${base}/session/save`, {});
                          notify(res.message || '로그인 세션을 저장했습니다.');
                        })
                      }
                    >
                      세션 수동 저장
                    </Button>
                    {(project.hasSavedSession || project.hasAuthHeaders) && (
                      <Button
                        variant="ghost"
                        tone="danger"
                        onClick={() =>
                          perform('저장된 세션 삭제', async () => {
                            await apiCall(`${base}/session`, {}, 'DELETE');
                            notify('저장된 로그인 세션과 인증 헤더를 삭제했습니다.');
                          })
                        }
                      >
                        세션 초기화
                      </Button>
                    )}
                  </Group>
                  <form
                    onSubmit={submitForm('로그인 URL · SPA 설정 저장', async fields => {
                      await apiCall(
                        base,
                        {
                          loginUrl: fields.loginUrl || '',
                          captureOptions: {
                            readySelector: fields.readySelector || '',
                            settleMs: Number(fields.settleMs ?? 350),
                          },
                        },
                        'PATCH'
                      );
                      notify('로그인 URL 및 SPA 대기 설정을 저장했습니다.');
                    })}
                  >
                    <Field
                      label="로그인 페이지 URL"
                      size="sm"
                      optional
                      hint="로그인 브라우저를 열 때 처음 이동할 주소"
                    >
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          type="url"
                          name="loginUrl"
                          defaultValue={project.loginUrl || ''}
                          placeholder={project.baseUrl}
                        />
                      )}
                    </Field>
                    <Field
                      label="SPA 준비 완료 선택자"
                      size="sm"
                      optional
                      hint="예: table tbody tr, [data-ready='true']"
                    >
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          name="readySelector"
                          defaultValue={project.captureOptions?.readySelector || ''}
                          placeholder="비워 두면 networkidle 후 자동 측정"
                        />
                      )}
                    </Field>
                    <Field label="안정화 대기 시간 (ms)" size="sm">
                      {field => (
                        <Input
                          {...field}
                          size="sm"
                          type="number"
                          min={0}
                          max={5000}
                          step={50}
                          name="settleMs"
                          defaultValue={project.captureOptions?.settleMs ?? 350}
                        />
                      )}
                    </Field>
                    <Button type="submit" size="sm" variant="soft">
                      URL · 대기 설정 저장
                    </Button>
                  </form>
                  <Disclosure summary="고급: Bearer 토큰 / Cookie 헤더 사전 등록 (로컬 전용)">
                    <form
                      onSubmit={submitForm('인증 헤더 저장', async fields => {
                        await apiCall(`${base}/auth-headers`, fields);
                        notify('인증 헤더를 로컬(0600)에 저장했습니다. 리포트 내보내기에는 포함되지 않습니다.');
                      })}
                    >
                      <Field label="Authorization 헤더" size="sm" optional>
                        {field => (
                          <Input
                            {...field}
                            size="sm"
                            type="password"
                            name="authorization"
                            placeholder="Bearer eyJhbGci..."
                          />
                        )}
                      </Field>
                      <Field label="Cookie 헤더" size="sm" optional>
                        {field => (
                          <Input
                            {...field}
                            size="sm"
                            type="password"
                            name="cookie"
                            placeholder="session_id=...; theme=light"
                          />
                        )}
                      </Field>
                      <Button type="submit" size="sm" variant="soft">
                        인증 헤더 저장
                      </Button>
                    </form>
                  </Disclosure>
                </Stack>
              )}
            </section>
          </SimpleGrid>
          <Callout tone="accent">
            등록된 대상: {project?.baseUrl || '프로젝트를 먼저 등록하세요.'} · 로컬 서버 기본 포트 4318
          </Callout>
        </>
      )}

      {type === 'libraries' && project && (
        <>
          <Text as="p" size="sm" tone="muted">
            이 대상 프로젝트에 실제 설치된 패키지를 등록합니다. 선언 버전과 설치 버전, 컴포넌트 타입·CSS 토큰·소스 import를 근거로 검토합니다.
          </Text>
          <Code block>
            {project.directory || '프로젝트 폴더 미등록 — 새 프로젝트 등록 시 폴더를 지정하세요.'}
          </Code>

          <form
            className="inline-form"
            onSubmit={submitForm('라이브러리 확인', async fields => {
              await apiCall(`${base}/libraries`, fields);
              notify('설치된 디자인 라이브러리를 등록했습니다.');
            })}
          >
            <Field label="npm 패키지명" required>
              {field => (
                <Input
                  {...field}
                  name="name"
                  placeholder="예: @scope/design-system"
                  list="packages"
                />
              )}
            </Field>
            <datalist id="packages">
              {project.inventory?.packages.map(pkg => (
                <option key={pkg.name} value={pkg.name}>
                  {pkg.installed ? pkg.version : '설치 안 됨'}
                </option>
              ))}
            </datalist>
            <Button primary type="submit" size="md">
              확인·등록
            </Button>
          </form>

          <div>
            <Button
              onClick={() =>
                perform('소스 재검사', async () => {
                  await apiCall(`${base}/scan`, {});
                  notify('패키지와 import 내역을 갱신했습니다.');
                })
              }
            >
              패키지·소스 다시 읽기
            </Button>
          </div>

          <Stack gap={3}>
            {project.libraries.map(lib => {
              const pkgInfo = project.inventory?.packages.find(pkg => pkg.name === lib.name);
              return (
                <Card variant="outlined" padding="md" key={lib.name}>
                  <div className="library-title">
                    <Box size={16} aria-hidden="true" />
                    <Text as="h3" size="sm" weight="semibold">
                      {lib.name}
                    </Text>
                    <Code>{lib.version}</Code>
                    <span className="library-title-action">
                      <Button
                        variant="ghost"
                        tone="danger"
                        onClick={() =>
                          perform('등록 해제', async () => {
                            await apiCall(
                              `${base}/libraries/${encodeURIComponent(lib.name)}`,
                              {},
                              'DELETE'
                            );
                          })
                        }
                      >
                        등록 해제
                      </Button>
                    </span>
                  </div>
                  {lib.description && (
                    <Text as="p" size="xs" tone="muted">
                      {lib.description}
                    </Text>
                  )}
                  <div className="library-stats">
                    <span>{lib.components.length} 타입 선언</span>
                    <span>{lib.tokens.length} CSS 변수</span>
                    <span>{pkgInfo?.imports.length || 0} import</span>
                  </div>
                  <Disclosure summary="컴포넌트·토큰·사용 근거" plain>
                    <Text as="p" size="xs" tone="muted">
                      {lib.components.join(', ') || '컴포넌트 타입 선언을 찾지 못했습니다.'}
                    </Text>
                    <Code block>
                      {lib.tokens.map(t => `${t.name}: ${t.value}`).join('\n') ||
                        'export된 CSS에서 토큰을 찾지 못했습니다.'}
                    </Code>
                    {pkgInfo?.imports.length > 0 && (
                      <Code block>
                        {pkgInfo.imports
                          .map(item => `${item.file}:${item.line} · ${item.symbols}`)
                          .join('\n')}
                      </Code>
                    )}
                  </Disclosure>
                </Card>
              );
            })}
          </Stack>

          {!project.libraries.length && (
            <Callout tone="neutral">
              아직 등록된 라이브러리가 없습니다. 특정 라이브러리를 강제하지 않습니다.
            </Callout>
          )}
          <Text as="p" size="xs" tone="muted">
            소스 검사: {project.inventory?.filesScanned || 0}개 파일
            {project.inventory?.truncated ? ' · 일부 파일만 검사됨' : ''}. 패키지 코드는 실행하지 않습니다.
          </Text>
        </>
      )}

      {type === 'skills' && project && (
        <>
          <Text as="p" size="sm" tone="muted">
            단일 SKILL.md뿐 아니라 <Code>SKILL.md</Code> + <Code>references/*.md</Code> + <Code>scripts/*.js|mjs|py</Code>로 구성된 Agent Skill 폴더·번들을 역할(Role)별로 등록하고 프로젝트에 적용합니다.
          </Text>
          <SegmentedControl
            name="skills-tab"
            label="스킬 관리 탭"
            size="sm"
            value={skillTab}
            onChange={setSkillTab}
            options={[
              { value: 'registered', label: '등록된 스킬' },
              { value: 'add', label: '스킬 번들 추가' },
            ]}
          />

          {skillTab === 'registered' ? (
            <>
              <Stack gap={3}>
                {data.skills.map(skill => (
                  <Card variant="outlined" padding="sm" key={skill.id}>
                    <div className="finding-tags">
                      <Checkbox
                        checked={selectedSkillIds.includes(skill.id)}
                        onChange={event =>
                          setSelectedSkillIds(ids =>
                            event.target.checked
                              ? [...ids, skill.id]
                              : ids.filter(id => id !== skill.id)
                          )
                        }
                      >
                        <span>
                          <Text as="strong" size="sm" weight="semibold">
                            {skill.name}
                          </Text>
                          <Text as="div" size="xs" tone="muted">
                            {skill.description}
                          </Text>
                        </span>
                      </Checkbox>
                      <span className="finding-source">
                        <Code>role: {skill.role || 'general'}</Code>{' '}
                        <Code>{(skill.files || []).length || 1} files</Code>
                      </span>
                    </div>
                    <Disclosure summary="스킬 파일 구성 및 원문" plain>
                      {(skill.files || []).length > 0 && (
                        <div className="template-rule-preview">
                          {skill.files.map(file => (
                            <Text size="xs" tone="muted" key={file.path}>
                              • <Code>{file.path}</Code> ({file.kind}, {file.size}B)
                            </Text>
                          ))}
                        </div>
                      )}
                      <Code block>{skill.content}</Code>
                    </Disclosure>
                  </Card>
                ))}
              </Stack>
              <Group justify="end" gap={2}>
                <Button
                  primary
                  onClick={() =>
                    perform('프로젝트 스킬 저장', async () => {
                      await apiCall(base, { skillIds: selectedSkillIds }, 'PATCH');
                      notify('프로젝트에 적용할 스킬을 저장했습니다.');
                      close();
                    })
                  }
                >
                  선택 저장
                </Button>
              </Group>
            </>
          ) : (
            <form
              onSubmit={submitForm('스킬 번들 등록', async fields => {
                const uploadedFiles = await Promise.all(
                  skillFiles.map(async file => ({
                    path: file.webkitRelativePath || file.name,
                    content: await file.text(),
                  }))
                );
                await apiCall('/api/skills', {
                  name: fields.name,
                  role: skillRole,
                  directory: skillDir.trim() || undefined,
                  files: uploadedFiles.length ? uploadedFiles : undefined,
                  content: skillText.trim() || undefined,
                });
                notify('스킬 번들을 등록했습니다. 등록된 스킬 목록에서 선택해 저장하세요.');
                close();
              })}
            >
              <Field label="표시 이름" optional>
                {field => (
                  <Input {...field} name="name" placeholder="예: 우리 서비스 UI 검수 스킬" />
                )}
              </Field>
              <Field label="역할 (Role)">
                {field => (
                  <Select {...field} value={skillRole} onChange={e => setSkillRole(e.target.value)}>
                    {SKILL_ROLE_OPTIONS.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field
                label="로컬 스킬 폴더 경로 (권장)"
                optional
                hint="SKILL.md, references/, scripts/, assets/가 포함된 폴더 절대 경로 (코드는 실행하지 않고 번들로만 읽습니다)"
              >
                {field => (
                  <Input
                    {...field}
                    value={skillDir}
                    onChange={e => setSkillDir(e.target.value)}
                    placeholder="/Users/me/.agents/skills/ui-ux-redline-audit"
                  />
                )}
              </Field>
              <Field
                label="또는 다중 파일 업로드 (.md, .js, .mjs, .json, .py, .css)"
                optional
              >
                {field => (
                  <FileInput
                    {...field}
                    label="스킬 번들 파일"
                    accept=".md,.txt,.json,.yaml,.yml,.js,.mjs,.cjs,.ts,.py,.css"
                    multiple
                    maxSize={150000}
                    size="sm"
                    placeholder="SKILL.md 및 관련 js/md 파일 선택"
                    value={skillFiles}
                    onValueChange={async files => {
                      setSkillFiles(files);
                      const entry =
                        files.find(f => f.name.toLowerCase() === 'skill.md') ||
                        files.find(f => f.name.endsWith('.md')) ||
                        files[0];
                      if (entry && !skillText) setSkillText(await entry.text());
                    }}
                  />
                )}
              </Field>
              <Field label="SKILL.md 본문 (폴더/파일 미지정 시 직접 입력)" optional>
                {field => (
                  <Textarea
                    {...field}
                    rows={8}
                    value={skillText}
                    onChange={event => setSkillText(event.target.value)}
                    placeholder="검수 기준과 적용 조건을 입력하세요."
                  />
                )}
              </Field>
              <div className="form-actions">
                <Button primary type="submit">
                  스킬 등록
                </Button>
              </div>
            </form>
          )}
        </>
      )}

      {type === 'pattern-override' && project && modal.patternMatch && (
        <form
          onSubmit={submitForm('패턴 규칙 보정 저장', async () => {
            await apiCall(
              `${base}/pattern-rules/${encodeURIComponent(modal.patternMatch.patternId)}`,
              {
                note: patternNote,
                disabledSlotIds: disabledSlots,
                slotSelectors,
              },
              'PATCH'
            );
            if (run) {
              const refreshedRun = await apiCall(`/api/runs/${run.id}`);
              setRun(refreshedRun);
            }
            notify('프로젝트 업무에 맞게 화면 패턴 규칙을 보정했습니다.');
            close();
          })}
        >
          <Text as="p" size="sm" tone="muted">
            <strong>{modal.patternMatch.label}</strong> 패턴의 기본 슬롯 선택자를 이 프로젝트의 실제 DOM 구조에 맞게 수정하거나, 업무상 불필요한 슬롯을 예외 처리할 수 있습니다.
          </Text>

          <Stack gap={3}>
            {(modal.patternMatch.slots || []).map(slot => {
              const isDisabled = disabledSlots.includes(slot.id);
              return (
                <Card variant="outlined" padding="sm" key={slot.id}>
                  <div className="finding-tags">
                    <Text as="strong" size="xs" weight="semibold">
                      {slot.label}
                    </Text>
                    <span className="finding-source">
                      <Checkbox
                        size="sm"
                        checked={isDisabled}
                        onChange={e =>
                          setDisabledSlots(prev =>
                            e.target.checked
                              ? [...prev, slot.id]
                              : prev.filter(id => id !== slot.id)
                          )
                        }
                      >
                        예외 처리 (미적용)
                      </Checkbox>
                    </span>
                  </div>
                  <Field label="매칭 CSS 선택자" size="sm">
                    {field => (
                      <Input
                        {...field}
                        size="sm"
                        disabled={isDisabled}
                        value={slotSelectors[slot.id] || ''}
                        onChange={e =>
                          setSlotSelectors(prev => ({ ...prev, [slot.id]: e.target.value }))
                        }
                      />
                    )}
                  </Field>
                </Card>
              );
            })}
          </Stack>

          <Field
            label="프로젝트 업무 보정 메모"
            optional
            hint="이 화면이 표준 패턴과 다른 이유나 프로젝트 고유 규칙을 기록하면 내보내기 문서에 함께 포함됩니다."
          >
            {field => (
              <Textarea
                {...field}
                rows={4}
                value={patternNote}
                onChange={e => setPatternNote(e.target.value)}
                placeholder="예: 이 목록 화면은 실시간 스트림이라 검색창 대신 상단 상태 필터만 사용함."
              />
            )}
          </Field>

          <div className="form-actions">
            <Button type="button" onClick={close}>
              취소
            </Button>
            <Button primary type="submit">
              패턴 보정 저장
            </Button>
          </div>
        </form>
      )}

      {type === 'tokens' && project && (
        <TokensModal
          project={project}
          templates={data.templates || []}
          perform={perform}
          notify={notify}
          close={close}
        />
      )}

      {type === 'screen' && project && (
        <>
          <Text as="p" size="sm" tone="muted">
            자동 탐색에서 보이지 않는 화면도 직접 등록할 수 있습니다. 같은 출처의 URL만 추가됩니다.
          </Text>
          <form
            onSubmit={submitForm('화면 등록', async fields => {
              const screen = await apiCall(`${base}/screens`, fields);
              setScreenId(screen.id);
              close();
            })}
          >
            <Field label="화면 이름" required>
              {field => <Input {...field} name="name" placeholder="예: 고객 상세" />}
            </Field>
            <Field label="URL 또는 경로" required>
              {field => <Input {...field} name="url" placeholder="/customers/123" />}
            </Field>
            <Field label="화면 패턴 (28종)" optional>
              {field => (
                <Select {...field} name="patternId" defaultValue="">
                  <option value="">미지정 / Custom</option>
                  {(data.patterns || []).map(pat => (
                    <option key={pat.id} value={pat.id}>
                      {pat.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="form-actions">
              <Button primary type="submit">
                화면 추가
              </Button>
            </div>
          </form>
        </>
      )}

      {type === 'export' && project && (
        <>
          <Text as="p" size="sm" tone="muted">
            작성한 보정 지시·마크업 진단·레드라인 토큰 검수표·소스 import·검수 스킬을 작업자 또는 LLM 세션에 바로 전달할 수 있는 형식으로 내보냅니다.
          </Text>
          <div>
            <Button
              primary
              size="md"
              iconStart={Copy}
              onClick={async () => {
                try {
                  const markdown = await fetchHandoffMarkdown({
                    projectId: project.id,
                    runId: run?.id || '',
                  });
                  await navigator.clipboard.writeText(markdown);
                  notify('작업자·LLM 전달용 보정 지시(Markdown)를 클립보드에 복사했습니다.');
                } catch (error) {
                  notify(error.message || '클립보드 복사에 실패했습니다. .md 다운로드를 이용하세요.');
                }
              }}
            >
              작업자 · LLM 세션용 보정 요청 복사 (Markdown)
            </Button>
          </div>
          <SimpleGrid columns={2} gap={3}>
            {[
              ['md', 'LLM · 작업자 보정 문서', '마크업 보정 지시, 토큰 검수표, 스킬 원문을 Markdown으로 전달합니다.'],
              ['json', '구조화된 검수 데이터', '화면 구조·좌표·측정값·보정 메모·수동 검증 근거를 포함합니다.'],
            ].map(([format, title, note]) => (
              <a
                className="export-card"
                key={format}
                href={
                  isTauriRuntime()
                    ? `#export-${format}`
                    : `${base}/handoff?format=${format}${run ? `&runId=${run.id}` : ''}`
                }
                onClick={async event => {
                  if (!isTauriRuntime()) return;
                  event.preventDefault();
                  try {
                    const result = await exportHandoff({
                      projectId: project.id,
                      format,
                      runId: run?.id || '',
                    });
                    if (!result?.cancelled) {
                      notify(`파일을 저장했습니다: ${result.path}`);
                    }
                  } catch (error) {
                    notify(error.message || '내보내기 저장에 실패했습니다.');
                  }
                }}
              >
                <Download size={22} aria-hidden="true" />
                <Text as="strong" size="sm" weight="semibold">
                  {title}
                </Text>
                <Text as="p" size="xs" tone="muted">
                  {note}
                </Text>
                <Code>.{format} 다운로드 ↗</Code>
              </a>
            ))}
          </SimpleGrid>
          <Callout tone="neutral">
            {run ? '현재 선택한 실행' : '프로젝트 화면별 최신 실행'}을 내보냅니다. 스크린샷은 실제 캡처를 별도로 첨부하세요. 검수 데이터는 로컬에 저장됩니다.
          </Callout>
          {run && (run.screenshot || run.screenshotUrl) && (
            <Button
              href={isTauriRuntime() ? undefined : run.screenshot || run.screenshotUrl}
              iconStart={Download}
              onClick={
                isTauriRuntime()
                  ? async () => {
                      try {
                        const result = await exportCapturePng({
                          runId: run.id,
                          screenshotUrl: run.screenshot || run.screenshotUrl,
                        });
                        if (!result?.cancelled) {
                          notify(`PNG를 저장했습니다: ${result.path}`);
                        }
                      } catch (error) {
                        notify(error.message || 'PNG 저장에 실패했습니다.');
                      }
                    }
                  : undefined
              }
            >
              현재 화면 PNG 다운로드
            </Button>
          )}
        </>
      )}

      {type === 'remediate' && run && modal.finding && (
        <form
          onSubmit={submitForm('보정 지시 저장', async fields => {
            const updated = await apiCall(
              `/api/runs/${run.id}/findings/${modal.finding.id}`,
              fields,
              'PATCH'
            );
            setRun(updated);
            notify('보정 지시를 저장했습니다. 내보내기 문서에 즉시 반영됩니다.');
            close();
          })}
        >
          <Text as="h3" size="md" weight="semibold">
            {modal.finding.title}
          </Text>
          <Code block>{modal.finding.selector}</Code>
          <Field label="상태">
            {field => (
              <Select
                {...field}
                name="status"
                defaultValue={modal.finding.status || 'open'}
              >
                <option value="open">수정 필요 (open)</option>
                <option value="review">검토 중 (review)</option>
                <option value="resolved">보정 완료 (resolved)</option>
              </Select>
            )}
          </Field>
          <Field
            label="마크업 · 컴포넌트 보정 지시"
            hint="작업자나 코딩 에이전트가 실제 소스를 수정할 수 있도록 교체할 컴포넌트·props·마크업 구조를 구체적으로 기록하세요."
            required
          >
            {field => (
              <Textarea
                {...field}
                name="remediationNote"
                rows={7}
                defaultValue={modal.finding.remediationNote || modal.finding.suggestion || ''}
                placeholder="예: 원시 <button>을 @lucian-seo/lucian-ui의 <Button size='sm'>으로 교체하고 aria-label을 추가하세요."
              />
            )}
          </Field>
          <div className="form-actions">
            <Button type="button" onClick={close}>
              취소
            </Button>
            <Button primary type="submit">
              보정 지시 저장
            </Button>
          </div>
        </form>
      )}

      {type === 'review' && run && (
        <form
          onSubmit={submitForm('수동 검수 기록', async fields => {
            const updated = await apiCall(
              `/api/runs/${run.id}/review`,
              { ...fields, checkId: modal.check.id },
              'PATCH'
            );
            setRun(updated);
            close();
          })}
        >
          <Text as="h3" size="md" weight="semibold">
            {modal.check.name}
          </Text>
          <Field label="판정">
            {field => (
              <Select
                {...field}
                name="status"
                defaultValue={modal.check.status}
              >
                <option value="not-tested">미검증</option>
                <option value="pass">통과</option>
                <option value="fail">실패</option>
                <option value="not-applicable">해당 없음</option>
              </Select>
            )}
          </Field>
          <Field label="확인한 동작·역할·조건·증거" required>
            {field => (
              <Textarea
                {...field}
                name="note"
                rows={6}
                defaultValue={modal.check.reviewedAt ? modal.check.note : ''}
                placeholder="예: Viewer 계정으로 직접 접속. 수정 버튼 비활성화와 API 403 확인."
              />
            )}
          </Field>
          <div className="form-actions">
            <Button primary type="submit">
              근거와 판정 저장
            </Button>
          </div>
        </form>
      )}

      {type === 'pin' && run && element && (
        <form
          onSubmit={submitForm('검수 의견 등록', async fields => {
            const updated = await apiCall(`/api/runs/${run.id}/pins`, {
              ...fields,
              elementId: element.id,
            });
            setRun(updated);
            close();
          })}
        >
          <Code block>{element.selector}</Code>
          <Field label="제목" required>
            {field => (
              <Input {...field} name="title" placeholder="검토할 문제를 간단히 설명하세요" />
            )}
          </Field>
          <Field label="심각도">
            {field => (
              <Select {...field} name="severity" defaultValue="P2">
                <option value="P0">P0 · 핵심 업무 차단 / 데이터 손실</option>
                <option value="P1">P1 · 주요 사용성 문제</option>
                <option value="P2">P2 · 경미한 개선</option>
              </Select>
            )}
          </Field>
          <Field label="현상과 개선 방향" required>
            {field => <Textarea {...field} name="note" rows={6} />}
          </Field>
          <div className="form-actions">
            <Button primary type="submit">
              검토 의견 등록
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
