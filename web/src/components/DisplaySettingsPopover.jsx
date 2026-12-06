import React from 'react';
import { Group, IconButton, Stack, Text } from '@lucian-seo/lucian-ui/common';
import { Popover } from '@lucian-seo/lucian-ui/composed';
import { SegmentedControl } from '@lucian-seo/lucian-ui/derived';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from './Primitives.jsx';
import { createTranslator } from '../i18n.js';

export const DEFAULT_DISPLAY_SETTINGS = {
  theme: 'dark',
  density: 'compact',
  brand: 'default',
  radius: 'sharp',
  lang: 'ko',
};

const STORAGE_KEY = 'audit-display-settings';

export function loadDisplaySettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { ...DEFAULT_DISPLAY_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }
}

export function applyDisplaySettings(settings) {
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme === 'light' ? 'light' : 'dark');
  root.setAttribute('lang', settings.lang === 'en' ? 'en' : 'ko');

  if (settings.density === 'compact' || settings.density === 'spacious') {
    root.setAttribute('data-density', settings.density);
  } else {
    root.removeAttribute('data-density');
  }

  if (settings.brand === 'violet' || settings.brand === 'lime') {
    root.setAttribute('data-brand', settings.brand);
  } else {
    root.removeAttribute('data-brand');
  }

  if (['sharp', 'soft', 'round'].includes(settings.radius)) {
    root.setAttribute('data-radius', settings.radius);
  } else {
    root.setAttribute('data-radius', 'sharp');
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function DisplaySettingsPopover({ settings, onChange }) {
  const t = createTranslator(settings.lang);
  const update = (key, value) => onChange({ ...settings, [key]: value });

  const content = (
    <Stack gap={3}>
      <Stack gap={1}>
        <Text size="xs" weight="semibold" tone="muted">
          {t('theme')}
        </Text>
        <SegmentedControl
          name="display-theme"
          label={t('theme')}
          size="sm"
          fullWidth
          value={settings.theme}
          onChange={value => update('theme', value)}
          options={[
            { value: 'dark', label: t('themeDark') },
            { value: 'light', label: t('themeLight') },
          ]}
        />
      </Stack>

      <Stack gap={1}>
        <Text size="xs" weight="semibold" tone="muted">
          {t('density')}
        </Text>
        <SegmentedControl
          name="display-density"
          label={t('density')}
          size="sm"
          fullWidth
          value={settings.density}
          onChange={value => update('density', value)}
          options={[
            { value: 'compact', label: t('densityCompact') },
            { value: 'default', label: t('densityDefault') },
            { value: 'spacious', label: t('densitySpacious') },
          ]}
        />
      </Stack>

      <Stack gap={1}>
        <Text size="xs" weight="semibold" tone="muted">
          {t('brand')}
        </Text>
        <SegmentedControl
          name="display-brand"
          label={t('brand')}
          size="sm"
          fullWidth
          value={settings.brand}
          onChange={value => update('brand', value)}
          options={[
            { value: 'default', label: t('brandDefault') },
            { value: 'violet', label: t('brandViolet') },
            { value: 'lime', label: t('brandLime') },
          ]}
        />
      </Stack>

      <Stack gap={1}>
        <Text size="xs" weight="semibold" tone="muted">
          {t('radius')}
        </Text>
        <SegmentedControl
          name="display-radius"
          label={t('radius')}
          size="sm"
          fullWidth
          value={settings.radius}
          onChange={value => update('radius', value)}
          options={[
            { value: 'sharp', label: t('radiusSharp') },
            { value: 'soft', label: t('radiusSoft') },
            { value: 'round', label: t('radiusRound') },
          ]}
        />
      </Stack>

      <Stack gap={1}>
        <Text size="xs" weight="semibold" tone="muted">
          {t('language')}
        </Text>
        <SegmentedControl
          name="display-lang"
          label={t('language')}
          size="sm"
          fullWidth
          value={settings.lang}
          onChange={value => update('lang', value)}
          options={[
            { value: 'ko', label: '한글' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Stack>

      <Group justify="end">
        <Button
          iconStart={RotateCcw}
          onClick={() => onChange({ ...DEFAULT_DISPLAY_SETTINGS })}
        >
          {t('resetDisplay')}
        </Button>
      </Group>
    </Stack>
  );

  return (
    <Popover
      title={t('displaySettings')}
      align="end"
      width="md"
      dismissible
      content={content}
    >
      <IconButton
        icon={SlidersHorizontal}
        label={t('displaySettings')}
        variant="outline"
        tone="neutral"
        size="sm"
      />
    </Popover>
  );
}
