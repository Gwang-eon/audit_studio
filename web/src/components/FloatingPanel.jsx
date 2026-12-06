import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Move, Minus, Plus, X, Maximize2 } from 'lucide-react';

function initialGeometry(id, workspace) {
  const width = Math.min(
    id === 'screens' ? 280 : 370,
    Math.max(240, workspace.width - 24)
  );
  return {
    x: id === 'screens' ? 12 : Math.max(12, workspace.width - width - 12),
    y: Math.min(40, Math.max(8, workspace.height - 240)),
    width,
    height: Math.min(620, Math.max(260, workspace.height * 0.85)),
    collapsed: workspace.width < 700,
    visible: true,
  };
}

function clampGeometry(panel, area) {
  const width = Math.max(240, Math.min(panel.width, Math.max(240, area.width - 24)));
  const height = Math.max(200, Math.min(panel.height, Math.max(200, area.height - 24)));
  return {
    ...panel,
    width,
    height,
    x: Math.max(0, Math.min(panel.x, Math.max(0, area.width - width))),
    y: Math.max(
      0,
      Math.min(panel.y, Math.max(0, area.height - (panel.collapsed ? 44 : height)))
    ),
  };
}

export function FloatingPanel({
  id,
  title,
  workspaceRef,
  projectId,
  hidden,
  resetKey,
  openKey,
  children,
}) {
  const panelRef = useRef();
  const moveRef = useRef();
  const drag = useRef(null);
  const keyboardOrigin = useRef(null);
  const [panel, setPanel] = useState(null);
  const [front, setFront] = useState(false);

  const storageKey = `audit-panel-v1:${projectId || 'welcome'}:${id}`;
  const getArea = () =>
    workspaceRef.current?.getBoundingClientRect() || { width: 1440, height: 900 };

  useEffect(() => {
    const bounds = getArea();
    let saved;
    try {
      const candidate = JSON.parse(localStorage.getItem(storageKey));
      if (
        candidate &&
        ['x', 'y', 'width', 'height'].every(k => Number.isFinite(candidate[k])) &&
        ['visible', 'collapsed'].every(k => typeof candidate[k] === 'boolean')
      ) {
        saved = candidate;
      }
    } catch {
      // Ignore invalid persisted state
    }
    setPanel(clampGeometry(saved || initialGeometry(id, bounds), bounds));
  }, [storageKey, id]);

  useEffect(() => {
    const observer = new ResizeObserver(() =>
      setPanel(prev => prev && clampGeometry(prev, getArea()))
    );
    if (workspaceRef.current) observer.observe(workspaceRef.current);
    return () => observer.disconnect();
  }, [workspaceRef]);

  const update = next =>
    setPanel(previous => {
      const value = typeof next === 'function' ? next(previous) : next;
      try {
        localStorage.setItem(storageKey, JSON.stringify(value));
      } catch {
        // Ignore storage quota errors
      }
      return value;
    });

  useEffect(() => {
    if (resetKey) update(initialGeometry(id, getArea()));
  }, [resetKey]);

  useEffect(() => {
    if (openKey) {
      update(prev =>
        clampGeometry(
          { ...(prev || initialGeometry(id, getArea())), visible: true, collapsed: false },
          getArea()
        )
      );
    }
  }, [openKey]);

  const startPointer = (event, mode) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, x: event.clientX, y: event.clientY, panel: { ...panel } };
  };

  const movePointer = event => {
    if (!drag.current) return;
    const { mode, x, y, panel: origin } = drag.current;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    const next =
      mode === 'move'
        ? { ...origin, x: origin.x + dx, y: origin.y + dy }
        : { ...origin, width: origin.width + dx, height: origin.height + dy };
    update(clampGeometry(next, getArea()));
  };

  const handleKeyDown = (event, mode) => {
    const vectors = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (event.key === 'Enter') {
      keyboardOrigin.current = null;
      return;
    }
    if (event.key === 'Escape' && keyboardOrigin.current) {
      event.preventDefault();
      update(keyboardOrigin.current);
      keyboardOrigin.current = null;
      return;
    }
    if (event.key === 'Escape' && drag.current) {
      event.preventDefault();
      update(drag.current.panel);
      drag.current = null;
      return;
    }
    if (!vectors[event.key]) return;
    event.preventDefault();
    if (!keyboardOrigin.current) keyboardOrigin.current = { ...panel };
    const [vx, vy] = vectors[event.key];
    const step = event.shiftKey ? 1 : 16;
    update(prev =>
      clampGeometry(
        mode === 'move'
          ? { ...prev, x: prev.x + vx * step, y: prev.y + vy * step }
          : { ...prev, width: prev.width + vx * step, height: prev.height + vy * step },
        getArea()
      )
    );
  };

  if (!panel || !workspaceRef.current) return null;

  return createPortal(
    <section
      ref={panelRef}
      className={`floating-panel floating-${id} ${front ? 'panel-front' : ''}`.trim()}
      aria-label={`${title} 패널`}
      hidden={hidden || !panel.visible}
      style={{
        left: panel.x,
        top: panel.y,
        width: panel.width,
        height: panel.collapsed ? 44 : panel.height,
      }}
      onFocusCapture={() => setFront(true)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFront(false);
      }}
      onPointerDown={event => event.stopPropagation()}
    >
      <header className="floating-header">
        <button
          ref={moveRef}
          type="button"
          className="panel-move"
          aria-label={`${title} 패널 이동. 방향키로 이동, Shift로 미세 조절`}
          title="드래그하거나 방향키로 이동"
          onPointerDown={event => startPointer(event, 'move')}
          onPointerMove={movePointer}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            if (drag.current) update(drag.current.panel);
            drag.current = null;
          }}
          onBlur={() => {
            keyboardOrigin.current = null;
          }}
          onKeyDown={event => handleKeyDown(event, 'move')}
        >
          <Move size={16} />
          <span>{title}</span>
        </button>

        <button
          type="button"
          className="panel-control"
          aria-label={`${title} 패널 ${panel.collapsed ? '펼치기' : '접기'}`}
          aria-expanded={!panel.collapsed}
          aria-controls={`panel-content-${id}`}
          onClick={() =>
            update(prev => clampGeometry({ ...prev, collapsed: !prev.collapsed }, getArea()))
          }
        >
          {panel.collapsed ? <Plus size={16} /> : <Minus size={16} />}
        </button>

        <button
          type="button"
          className="panel-control"
          aria-label={`${title} 패널 닫기`}
          onClick={() => {
            document.getElementById(`open-${id}`)?.focus();
            update(prev => ({ ...prev, visible: false }));
          }}
        >
          <X size={16} />
        </button>
      </header>

      <div id={`panel-content-${id}`} className="floating-content" hidden={panel.collapsed}>
        {children}
      </div>

      {!panel.collapsed && (
        <button
          type="button"
          className="panel-resize"
          aria-label={`${title} 패널 크기 조절. 방향키 사용`}
          title="드래그하거나 방향키로 크기 조절"
          onPointerDown={event => startPointer(event, 'resize')}
          onPointerMove={movePointer}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            if (drag.current) update(drag.current.panel);
            drag.current = null;
          }}
          onBlur={() => {
            keyboardOrigin.current = null;
          }}
          onKeyDown={event => handleKeyDown(event, 'resize')}
        >
          <Maximize2 size={14} />
        </button>
      )}
    </section>,
    workspaceRef.current
  );
}
