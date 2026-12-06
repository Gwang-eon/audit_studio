import React from 'react';
import {
  Badge as LucianBadge,
  Button as LucianButton,
} from '@lucian-seo/lucian-ui/common';
import { Modal } from '@lucian-seo/lucian-ui/composed';
import { LABELS } from '../api/client.js';

export function Button({ children, primary = false, size = 'sm', ...props }) {
  return (
    <LucianButton
      variant={primary ? 'solid' : 'outline'}
      tone={primary ? 'accent' : 'neutral'}
      size={size}
      data-ds-component="@lucian-seo/lucian-ui/Button"
      {...props}
    >
      {children}
    </LucianButton>
  );
}

const BADGE_TONE = {
  fail: 'danger',
  open: 'danger',
  p0: 'danger',
  review: 'warning',
  'not-tested': 'warning',
  p1: 'warning',
  pass: 'success',
  p2: 'accent',
  'not-applicable': 'neutral',
};

export function Badge({ value, shape = 'pill' }) {
  const key = String(value).toLowerCase();
  return (
    <LucianBadge
      variant="soft"
      tone={BADGE_TONE[key] || 'neutral'}
      size="sm"
      shape={shape}
      data-ds-component="@lucian-seo/lucian-ui/Badge"
    >
      {LABELS[value] || value}
    </LucianBadge>
  );
}

export function statusToTone(status) {
  const key = String(status || '').toLowerCase();
  if (key === 'fail' || key === 'open') return 'danger';
  if (key === 'review' || key === 'not-tested') return 'warning';
  if (key === 'pass') return 'success';
  return 'neutral';
}

export function Dialog({ title, close, children, wide = false }) {
  return (
    <Modal
      open
      onOpenChange={open => {
        if (!open) close();
      }}
      title={title}
      size={wide ? 'lg' : 'md'}
      data-ds-component="@lucian-seo/lucian-ui/Modal"
    >
      <div className="dialog-body">{children}</div>
    </Modal>
  );
}
