import React from 'react';
import { Checkbox, IconButton, Select } from '@lucian-seo/lucian-ui/common';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { LayoutGrid, Scan } from 'lucide-react';
import { Button } from './Primitives.jsx';
import { createTranslator } from '../i18n.js';

const VIEWPORT_OPTIONS = [
  ['1440x1000', 'vpDesktop', '1440 × 1000'],
  ['1280x900', 'vpDesktop', '1280 × 900'],
  ['1920x1080', 'vpDesktop', '1920 × 1080'],
  ['768x1024', 'vpTablet', '768 × 1024'],
  ['390x844', 'vpMobile', '390 × 844'],
  ['375x812', 'vpMobile', '375 × 812'],
];

const ZOOM_OPTIONS = [
  ['fit', null],
  ['0.5', '50%'],
  ['0.75', '75%'],
  ['1', '100%'],
  ['1.5', '150%'],
  ['2', '200%'],
];

export function WorkBar({
  lang = 'ko',
  mode,
  onChangeMode,
  width,
  height,
  onChangeViewport,
  viewZoom,
  onChangeZoom,
  overlay,
  onToggleOverlay,
  screen,
  project,
  busy,
  selected,
  panelsHidden,
  onCaptureCurrent,
  onCaptureAll,
  onOpenScreens,
  onOpenInspector,
  onTogglePanelsHidden,
  onResetPanels,
  onFocusSelected,
}) {
  const t = createTranslator(lang);
  return (
    <div className="workbar" role="toolbar" aria-label="대상 화면과 작업 패널">
      <SegmentedControl
        name="studio-mode"
        label="작업 모드"
        size="sm"
        value={mode}
        onChange={onChangeMode}
        options={[
          { value: 'overview', label: '프로젝트 종합' },
          { value: 'audit', label: '화면 진단' },
          { value: 'redline', label: t('modeRedline') },
        ]}
      />

      <div className="workbar-field">
        <span id="viewport-label">{t('targetViewport')}</span>
        <Select
          size="sm"
          aria-label="대상 뷰포트"
          value={`${width}x${height}`}
          onChange={event => {
            const [w, h] = event.target.value.split('x').map(Number);
            onChangeViewport(w, h);
          }}
        >
          {VIEWPORT_OPTIONS.map(([value, deviceKey, dims]) => (
            <option key={value} value={value}>
              {t(deviceKey)} {dims}
            </option>
          ))}
        </Select>
      </div>

      <Button
        primary
        iconStart={Scan}
        disabled={!screen || !!busy}
        onClick={onCaptureCurrent}
      >
        {t('applyCapture')}
      </Button>

      <Button
        disabled={!project || !!busy}
        onClick={onCaptureAll}
        title={t('captureAllTip')}
      >
        {t('captureAll')}
      </Button>

      {mode !== 'overview' && (
        <>
          <div className="workbar-field">
            <span id="zoom-label">{t('zoom')}</span>
            <Select
              size="sm"
              aria-label={t('zoom')}
              value={viewZoom}
              onChange={event => onChangeZoom(event.target.value)}
            >
              {ZOOM_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label || t('zoomFit')}
                </option>
              ))}
            </Select>
          </div>

          <Checkbox
            size="sm"
            checked={overlay}
            onChange={event => onToggleOverlay(event.target.checked)}
          >
            {mode === 'redline' ? t('guides') : t('showIssues')}
          </Checkbox>

          <div className="panel-toolbar" role="group" aria-label={t('screenPanel')}>
            <Button id="open-screens" variant="soft" onClick={onOpenScreens}>
              {t('screenPanel')}
            </Button>
            <Button id="open-inspector" variant="soft" onClick={onOpenInspector}>
              {t('inspectorPanel')}
            </Button>
            <Button
              variant={panelsHidden ? 'solid' : 'soft'}
              tone={panelsHidden ? 'accent' : 'neutral'}
              aria-pressed={panelsHidden}
              onClick={onTogglePanelsHidden}
            >
              {panelsHidden ? t('showPanels') : t('hidePanels')}
            </Button>
            <IconButton
              icon={LayoutGrid}
              label={t('resetPanels')}
              variant="soft"
              tone="neutral"
              size="sm"
              onClick={onResetPanels}
            />
            <IconButton
              icon={Scan}
              label={t('focusSelected')}
              variant="soft"
              tone="neutral"
              size="sm"
              disabled={!selected}
              onClick={onFocusSelected}
            />
          </div>
        </>
      )}
    </div>
  );
}
