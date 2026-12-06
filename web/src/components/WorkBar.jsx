import React from 'react';
import { Checkbox, IconButton, Select } from '@lucian-seo/lucian-ui/common';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { LayoutGrid, Scan } from 'lucide-react';
import { Button } from './Primitives.jsx';
import { createTranslator } from '../i18n.js';

const VIEWPORT_OPTIONS = [
  ['1440x1000', '데스크톱 1440 × 1000'],
  ['1280x900', '데스크톱 1280 × 900'],
  ['1920x1080', '데스크톱 1920 × 1080'],
  ['768x1024', '태블릿 768 × 1024'],
  ['390x844', '모바일 390 × 844'],
  ['375x812', '모바일 375 × 812'],
];

const ZOOM_OPTIONS = [
  ['fit', '맞춤'],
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
          { value: 'audit', label: t('modeAudit') },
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
          {VIEWPORT_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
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
        title="선택한 뷰포트로 등록된 화면 전체 수집"
      >
        {t('captureAll')}
      </Button>

      <div className="workbar-field">
        <span id="zoom-label">확대</span>
        <Select
          size="sm"
          aria-label="캔버스 확대"
          value={viewZoom}
          onChange={event => onChangeZoom(event.target.value)}
        >
          {ZOOM_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <Checkbox
        size="sm"
        checked={overlay}
        onChange={event => onToggleOverlay(event.target.checked)}
      >
        {mode === 'redline' ? '치수선' : '이슈 표시'}
      </Checkbox>

      <div className="panel-toolbar" role="group" aria-label="작업 패널">
        <Button id="open-screens" variant="soft" onClick={onOpenScreens}>
          화면 패널
        </Button>
        <Button id="open-inspector" variant="soft" onClick={onOpenInspector}>
          검수 패널
        </Button>
        <Button
          variant={panelsHidden ? 'solid' : 'soft'}
          tone={panelsHidden ? 'accent' : 'neutral'}
          aria-pressed={panelsHidden}
          onClick={onTogglePanelsHidden}
        >
          {panelsHidden ? '패널 복원' : '모든 패널 숨기기'}
        </Button>
        <IconButton
          icon={LayoutGrid}
          label="패널 위치 복구"
          variant="soft"
          tone="neutral"
          size="sm"
          onClick={onResetPanels}
        />
        <IconButton
          icon={Scan}
          label="선택 대상 보기"
          variant="soft"
          tone="neutral"
          size="sm"
          disabled={!selected}
          onClick={onFocusSelected}
        />
      </div>
    </div>
  );
}
