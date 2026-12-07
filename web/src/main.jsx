import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@lucian-seo/lucian-ui/styles.css';
import '@lucian-seo/lucian-ui/reset.css';
import './styles/tokens.css';
import './styles/layout.css';
import './styles/canvas.css';
import './styles/panels.css';
import './styles/modals.css';

import { IconButton, Spinner, Text } from '@lucian-seo/lucian-ui/common';
import { X } from 'lucide-react';
import { apiCall, setAuthToken, subscribeWorkspaceEvents } from './api/client.js';
import { TopBar } from './components/TopBar.jsx';
import { WorkBar } from './components/WorkBar.jsx';
import {
  applyDisplaySettings,
  loadDisplaySettings,
} from './components/DisplaySettingsPopover.jsx';
import { FloatingPanel } from './components/FloatingPanel.jsx';
import { ScreenSidebar } from './features/screens/ScreenSidebar.jsx';
import { CaptureCanvas, EmptyCanvas } from './features/canvas/CaptureCanvas.jsx';
import { InspectorPanel } from './features/inspector/InspectorPanel.jsx';
import { SettingsModal } from './features/modals/SettingsModal.jsx';
import { ProfileManagerModal } from './features/modals/ProfileManagerModal.jsx';
import { ProjectOverview } from './features/overview/ProjectOverview.jsx';
import { ActionBriefModal } from './features/modals/ActionBriefModal.jsx';
import { createTranslator } from './i18n.js';

function App() {
  const [data, setData] = useState({
    profiles: [],
    projects: [],
    skills: [],
    runs: [],
    patterns: [],
    templates: [],
  });
  const [projectId, setProjectId] = useState(localStorage.getItem('audit-project') || '');
  const [screenId, setScreenId] = useState('');
  const [run, setRun] = useState(null);
  const [mode, setMode] = useState('overview');
  const [tab, setTab] = useState('findings');
  const [projectOverview, setProjectOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [selectedRuleIds, setSelectedRuleIds] = useState(() => new Set());
  const [briefScope, setBriefScope] = useState('selected');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState('');
  const [compare, setCompare] = useState('');
  const [activeRuleId, setActiveRuleId] = useState('');
  const [highlightSpec, setHighlightSpec] = useState(null);
  const [width, setWidth] = useState(1440);
  const [height, setHeight] = useState(1000);
  const [viewZoom, setViewZoom] = useState('fit');
  const [canvasSize, setCanvasSize] = useState({ width: 1440, height: 900 });
  const [overlay, setOverlay] = useState(true);
  const [search, setSearch] = useState('');
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [panelReset, setPanelReset] = useState(0);
  const [openScreens, setOpenScreens] = useState(0);
  const [openInspector, setOpenInspector] = useState(0);
  const [display, setDisplay] = useState(() => loadDisplaySettings());

  useEffect(() => {
    applyDisplaySettings(display);
  }, [display]);

  const t = createTranslator(display.lang);

  const noticeTimer = useRef();
  const refreshTimer = useRef();
  const busyRef = useRef(busy);
  const modalRef = useRef(modal);
  const workspaceRef = useRef();

  busyRef.current = busy;
  modalRef.current = modal;

  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setCanvasSize({ width: rect.width, height: rect.height });
    });
    if (workspaceRef.current) observer.observe(workspaceRef.current);
    return () => observer.disconnect();
  }, []);

  const project = data.projects.find(item => item.id === projectId);
  const screen = project?.screens.find(item => item.id === screenId);
  const selectedElement = run?.elements.find(item => item.id === selected);
  const compareElement = run?.elements.find(item => item.id === compare);

  const notify = message => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 8000);
  };

  const refresh = async () => {
    const state = await apiCall('/api/state');
    setAuthToken(state.token);
    setData(state);
    setProjectId(id =>
      state.projects.some(item => item.id === id) ? id : state.projects[0]?.id || ''
    );
    return state;
  };

  useEffect(() => {
    refresh().catch(error => notify(error.message));
    let unlisten = () => {};
    let active = true;
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        if (!document.hidden && !busyRef.current && !modalRef.current) {
          refresh().catch(() => {});
        }
      }, 150);
    };
    subscribeWorkspaceEvents({
      onCapture: payload => {
        refresh()
          .then(() => {
            if (payload?.projectId) setProjectId(payload.projectId);
            if (payload?.screenId) setScreenId(payload.screenId);
            notify(`새 화면 캡처를 수신했습니다 (${payload?.verdict || 'REVIEW'}).`);
          })
          .catch(() => {});
      },
      onStateChange: () => {
        scheduleRefresh();
      },
    }).then(fn => {
      if (active) unlisten = fn;
      else fn();
    });
    return () => {
      active = false;
      unlisten();
      clearTimeout(refreshTimer.current);
      clearTimeout(noticeTimer.current);
    };
  }, []);

  const firstScreenId = project?.screens[0]?.id || '';
  useEffect(() => {
    localStorage.setItem('audit-project', projectId);
    setScreenId(firstScreenId);
    setRun(null);
    setSelected('');
    setCompare('');
  }, [projectId, firstScreenId]);

  useEffect(() => {
    let active = true;
    const current = project?.screens.find(item => item.id === screenId);
    setSelected('');
    setCompare('');
    if (current?.lastRunId) {
      apiCall(`/api/runs/${current.lastRunId}`)
        .then(nextRun => {
          if (active) setRun(nextRun);
        })
        .catch(error => notify(error.message));
    } else {
      setRun(null);
    }
    return () => {
      active = false;
    };
  }, [screenId, screen?.lastRunId]);

  const perform = async (label, operation) => {
    setBusy(label);
    try {
      await operation();
      await refresh();
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy('');
    }
  };

  const waitJob = async initial => {
    let job = initial;
    while (job.status === 'running') {
      setBusy(job.message);
      await new Promise(resolve => setTimeout(resolve, 1000));
      job = await apiCall(`/api/jobs/${job.id}`);
    }
    if (job.status === 'error') throw new Error(job.error);
    if (job.result?.errors?.length) {
      notify(`${job.result.errors.length}개 화면 처리 실패: ${job.result.errors[0].error}`);
    }
    if (job.result?.runs?.[0]) {
      const next = await apiCall(`/api/runs/${job.result.runs[0]}`);
      setScreenId(next.screenId);
      setRun(next);
      if (next.authRedirected) {
        notify(
          '로그인 페이지로 리다이렉트되었습니다. 사이드바의 "인증 · 로그인"에서 먼저 로그인하세요.'
        );
      }
    }
    if (job.result?.message) notify(job.result.message);
  };

  const projectPath = project ? `/api/projects/${project.id}` : '';

  const screenRuns = data.runs.filter(item => item.screenId === screenId && !item.previewOf);
  const capturedViewports = new Set(
    screenRuns
      .filter(item => item.viewport?.width && item.viewport?.height)
      .map(item => `${item.viewport.width}x${item.viewport.height}`)
  );

  const capture = (all, viewportOverride = null) => {
    const targetW = Number(viewportOverride?.width ?? width);
    const targetH = Number(viewportOverride?.height ?? height);
    return perform(
      all ? '전체 화면 검수' : `화면 검수 (${targetW} × ${targetH})`,
      async () => {
        const screenIds = all
          ? project.screens
              .filter(item => !item.stateLabel || item.steps.length)
              .map(item => item.id)
          : [screen.id];
        const job = await apiCall(`${projectPath}/capture`, {
          screenIds,
          width: targetW,
          height: targetH,
        });
        await waitJob(job);
      }
    );
  };

  const handleSelectViewport = async (nextW, nextH, forceRecapture = false) => {
    setWidth(nextW);
    setHeight(nextH);
    setHighlightSpec(null);
    if (!project || !screen || busy) return;

    if (!forceRecapture) {
      const existing = [...screenRuns]
        .reverse()
        .find(
          item => item.viewport?.width === nextW && item.viewport?.height === nextH
        );
      if (existing) {
        try {
          const loaded = await apiCall(`/api/runs/${existing.id}`);
          setRun(loaded);
          notify(`저장된 ${nextW} × ${nextH} 캡처로 전환했습니다.`);
          return;
        } catch {}
      }
    }

    await capture(false, { width: nextW, height: nextH });
  };

  const handleRegisterTokenRule = ({ selector, property, expected, name }) => {
    if (!project) return;
    perform('레드라인 기준 등록', async () => {
      const currentTokens = Array.isArray(project.tokens) ? project.tokens : [];
      const nextRule = {
        id: `rule-${property}-${Date.now().toString(36)}`,
        name: name || `${property} 기준`,
        selector,
        property,
        expected,
        tolerance: 0.5,
      };
      await apiCall(
        projectPath,
        { tokens: [...currentTokens, nextRule] },
        'PATCH'
      );
      notify(`레드라인 기준에 등록했습니다 (${property}: ${expected}).`);
    });
  };

  const loadOverview = async targetId => {
    if (!targetId) {
      setProjectOverview(null);
      return;
    }
    setOverviewLoading(true);
    try {
      const ov = await apiCall(`/api/projects/${targetId}/overview`);
      setProjectOverview(ov);
    } catch {
      // keep existing overview on transient error
    } finally {
      setOverviewLoading(false);
    }
  };

  useEffect(() => {
    loadOverview(projectId);
  }, [projectId, data.runs.length, project?.allowlist?.length]);

  const toggleRuleSelection = ruleId => {
    setSelectedRuleIds(prev => {
      const next = new Set(prev);
      if (next.has(ruleId)) next.delete(ruleId);
      else next.add(ruleId);
      return next;
    });
  };

  const openBriefModal = (scope = 'selected') => {
    setBriefScope(scope === 'all' ? (selectedRuleIds.size ? 'selected' : 'project') : scope);
    setModal('brief');
  };

  const handleTriageFinding = (finding, triage, addToAllowlist = false) => {
    if (!run) return;
    perform(
      triage === 'false-positive' ? '오탐·예외 처리' : '정탐 확정',
      async () => {
        const updated = await apiCall(
          `/api/runs/${run.id}/findings/${finding.id}`,
          {
            triage,
            triageReason:
              triage === 'false-positive'
                ? '검수자 오탐/의도된 디자인 예외 승인'
                : '검수자 정탐 확정',
            addToAllowlist,
          },
          'PATCH'
        );
        setRun(updated);
        loadOverview(projectId);
        notify(
          triage === 'false-positive'
            ? addToAllowlist
              ? '오탐·예외로 승인하고 프로젝트 예외 목록에 등록했습니다.'
              : '오탐·예외로 처리했습니다.'
            : '정탐으로 확정했습니다. 브리프와 핸드오프에 강조 포함됩니다.'
        );
      }
    );
  };

  const handleAddAllowlist = ({ ruleId, selector = '*', reason = '의도된 디자인/업무 예외' }) => {
    if (!project) return;
    perform('프로젝트 예외 규칙 등록', async () => {
      await apiCall(`${projectPath}/allowlist`, { ruleId, selector, reason });
      setHighlightSpec(null);
      if (run) {
        setRun(await apiCall(`/api/runs/${run.id}`));
      }
      loadOverview(projectId);
      notify('프로젝트 예외 목록에 등록했습니다. 즉시 진단에서 제외되며 다음 수집에도 유지됩니다.');
    });
  };

  const handleChangeMode = nextMode => {
    setMode(nextMode);
    setActiveRuleId('');
    setHighlightSpec(null);
    if (nextMode === 'overview') {
      loadOverview(projectId);
    } else {
      setTab(nextMode === 'redline' ? 'redlines' : 'findings');
    }
  };

  const selectElement = (id, comparison = false) => {
    if (comparison) {
      setCompare(id);
    } else {
      setSelected(id);
      setCompare('');
      if (mode === 'redline') {
        setTab('elements');
      }
    }
  };

  const counts = { P0: 0, P1: 0, P2: 0 };
  run?.findings
    .filter(item => item.status !== 'waived' && item.triage !== 'false-positive')
    .forEach(item => {
      counts[item.severity] = (counts[item.severity] || 0) + 1;
    });

  const displayedFindings =
    run?.findings.filter(item => filter === 'all' || item.severity === filter) || [];

  const computedScale =
    run && viewZoom === 'fit'
      ? Math.max(
          0.1,
          Math.min(
            1,
            (canvasSize.width - 32) / run.viewport.width,
            (canvasSize.height - 56) / run.viewport.height
          )
        )
      : Number(viewZoom);

  return (
    <div className="audit-shell">
      <TopBar
        projects={data.projects}
        projectId={projectId}
        project={project}
        screen={screen}
        run={run}
        display={display}
        onChangeDisplay={setDisplay}
        onSelectProject={setProjectId}
        onOpenModal={setModal}
      />

      <div className="workspace">
        <FloatingPanel
          id="screens"
          title={t('panelScreensTitle')}
          workspaceRef={workspaceRef}
          projectId={projectId}
          hidden={panelsHidden || mode === 'overview'}
          resetKey={panelReset}
          openKey={openScreens}
        >
          <ScreenSidebar
            lang={display.lang}
            project={project}
            screenId={screenId}
            screen={screen}
            patterns={data.patterns || []}
            search={search}
            busy={busy}
            onSearchChange={setSearch}
            onSelectScreen={setScreenId}
            onUpdateScreenPattern={(targetScreenId, patternId) =>
              perform('화면 패턴 저장', async () => {
                await apiCall(`${projectPath}/screens/${targetScreenId}`, { patternId }, 'PATCH');
                if (run && run.screenId === targetScreenId) {
                  setRun(await apiCall(`/api/runs/${run.id}`));
                }
              })
            }
            onOpenModal={setModal}
            onDiscover={() =>
              perform('메뉴 링크 탐색', async () =>
                waitJob(await apiCall(`${projectPath}/discover`, { depth: 2, maxPages: 12 }))
              )
            }
          />
        </FloatingPanel>

        <main className="main-panel">
          <WorkBar
            lang={display.lang}
            mode={mode}
            onChangeMode={handleChangeMode}
            width={width}
            height={height}
            onChangeViewport={(w, h) => {
              handleSelectViewport(w, h);
            }}
            viewZoom={viewZoom}
            onChangeZoom={setViewZoom}
            overlay={overlay}
            onToggleOverlay={setOverlay}
            screen={screen}
            project={project}
            busy={busy}
            selected={selected}
            panelsHidden={panelsHidden}
            onCaptureCurrent={() => capture(false)}
            onCaptureAll={() => capture(true)}
            onOpenScreens={() => {
              setPanelsHidden(false);
              setOpenScreens(n => n + 1);
            }}
            onOpenInspector={() => {
              setPanelsHidden(false);
              setOpenInspector(n => n + 1);
            }}
            onTogglePanelsHidden={() => setPanelsHidden(v => !v)}
            onResetPanels={() => {
              setPanelsHidden(false);
              setPanelReset(n => n + 1);
            }}
            onFocusSelected={() => {
              setPanelsHidden(true);
              requestAnimationFrame(() =>
                document
                  .querySelector('.selection')
                  ?.scrollIntoView({ block: 'center', inline: 'center' })
              );
            }}
          />

          <div className="canvas-workspace" ref={workspaceRef}>
            {mode === 'overview' ? (
              <ProjectOverview
                project={project}
                overview={projectOverview}
                loading={overviewLoading}
                busy={busy}
                selectedRuleIds={selectedRuleIds}
                onToggleRule={toggleRuleSelection}
                onSelectAllRules={ids => setSelectedRuleIds(new Set(ids))}
                onOpenScreen={targetScreenId => {
                  setScreenId(targetScreenId);
                  setMode('audit');
                  setTab('findings');
                }}
                onCaptureAll={() => capture(true)}
                onOpenBrief={openBriefModal}
              />
            ) : (
              <div className="canvas-area" tabIndex={0} role="region" aria-label="화면 캡처와 레드라인">
                {run ? (
                  <CaptureCanvas
                    mode={mode}
                    run={run}
                    scale={computedScale}
                    requested={{ width, height }}
                    capturedViewports={capturedViewports}
                    overlay={overlay}
                    selected={selectedElement}
                    compare={compareElement}
                    activeRuleId={activeRuleId}
                    highlightSpec={highlightSpec}
                    onSelectElement={selectElement}
                    onSelectViewport={(w, h, force) => handleSelectViewport(w, h, force)}
                    onFindingClick={finding => {
                      const element = run.elements.find(el => el.selector === finding.selector);
                      setSelected(element?.id || '');
                      setTab('findings');
                      document
                        .getElementById(`finding-group:${finding.ruleId}`)
                        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                    }}
                  />
                ) : (
                  <EmptyCanvas lang={display.lang} project={project} onOpenModal={setModal} />
                )}
              </div>
            )}
          </div>
        </main>

        <FloatingPanel
          id="inspector"
          title={mode === 'redline' ? t('panelRedlineTitle') : t('panelAuditTitle')}
          workspaceRef={workspaceRef}
          projectId={projectId}
          hidden={panelsHidden || mode === 'overview'}
          resetKey={panelReset}
          openKey={openInspector}
        >
          <InspectorPanel
            lang={display.lang}
            mode={mode}
            project={project}
            run={run}
            screen={screen}
            tab={tab}
            filter={filter}
            counts={counts}
            displayedFindings={displayedFindings}
            selected={selected}
            selectedElement={selectedElement}
            compareElement={compareElement}
            activeRuleId={activeRuleId}
            highlightSpec={highlightSpec}
            selectedRuleIds={selectedRuleIds}
            busy={busy}
            onChangeTab={setTab}
            onChangeFilter={setFilter}
            onToggleRule={toggleRuleSelection}
            onOpenBrief={openBriefModal}
            onSelectElement={selectElement}
            onHoverRule={setActiveRuleId}
            onHighlightSpec={setHighlightSpec}
            onRegisterTokenRule={handleRegisterTokenRule}
            onTriageFinding={handleTriageFinding}
            onAddAllowlist={handleAddAllowlist}
            onOpenTemplates={() => setModal('tokens')}
            onOpenRemediateModal={finding => setModal({ type: 'remediate', finding })}
            onApplyPattern={(targetScreenId, patternId) =>
              perform('화면 패턴 매칭 적용', async () => {
                await apiCall(`${projectPath}/screens/${targetScreenId}`, { patternId }, 'PATCH');
                if (run) {
                  setRun(await apiCall(`/api/runs/${run.id}`));
                }
              })
            }
            onOpenPatternOverride={patternMatch => setModal({ type: 'pattern-override', patternMatch })}
            onPreviewCss={findingId =>
              perform('CSS 미리보기', async () =>
                waitJob(await apiCall(`/api/runs/${run.id}/preview`, { findingId }))
              )
            }
            onRegisterActionState={(action, currentScreen) =>
              perform('상태 등록', async () => {
                await apiCall(`${projectPath}/screens`, {
                  name: action.name || '메뉴 상태',
                  url: run.url,
                  stateLabel: action.name || '메뉴 상태',
                  steps: [...(currentScreen?.steps || []), { selector: action.selector }],
                });
                notify('화면 상태를 등록했습니다. 자동 검수 시 해당 메뉴·탭을 엽니다.');
              })
            }
            onOpenPinModal={() => setModal('pin')}
            onOpenReviewModal={check => setModal({ type: 'review', check })}
          />
        </FloatingPanel>
      </div>

      {busy && (
        <div className="task-bar" role="status">
          <Spinner size="xs" tone="accent" />
          <Text size="xs">{busy}</Text>
        </div>
      )}

      {notice && (
        <div className="toast" role="status">
          <Text size="xs">{notice}</Text>
          <IconButton
            icon={X}
            label="알림 닫기"
            variant="ghost"
            tone="neutral"
            size="sm"
            onClick={() => setNotice('')}
          />
        </div>
      )}

      {modal === 'brief' ? (
        <ActionBriefModal
          open
          project={project}
          currentScreen={screen}
          selectedRuleIds={selectedRuleIds}
          initialScope={briefScope}
          onClose={() => setModal(null)}
          onNotify={notify}
        />
      ) : modal === 'profiles' ? (
        <ProfileManagerModal
          lang={display.lang}
          data={data}
          close={() => setModal(null)}
          perform={perform}
          notify={notify}
        />
      ) : (
        modal && (
          <SettingsModal
            modal={modal}
            close={() => setModal(null)}
            project={project}
            data={data}
            run={run}
            element={selectedElement}
            perform={perform}
            notify={notify}
            setProjectId={setProjectId}
            setScreenId={setScreenId}
            setRun={setRun}
            onOpenLogin={targetProjId => {
              const pathPrefix = targetProjId ? `/api/projects/${targetProjId}` : projectPath;
              if (!pathPrefix) return;
              perform('로그인 브라우저 열기', async () =>
                waitJob(await apiCall(`${pathPrefix}/login`, {}))
              );
            }}
            onCaptureLoginPage={() =>
              perform('열린 로그인 창 현재 화면 수집', async () => {
                await waitJob(
                  await apiCall(`${projectPath}/login/capture-current`, {
                    width: Number(width),
                    height: Number(height),
                  })
                );
                setModal(null);
              })
            }
          />
        )
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
