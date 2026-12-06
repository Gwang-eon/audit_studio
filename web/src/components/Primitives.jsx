import React, { useEffect, useRef } from 'react';
import {
  Badge as LucianBadge,
  Button as LucianButton,
  IconButton,
  Text,
} from '@lucian-seo/lucian-ui/common';
import { X } from 'lucide-react';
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
  const ref = useRef();
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${wide ? 'wide' : ''}`.trim()}
      onCancel={close}
    >
      <header>
        <Text as="h2" size="lg" weight="semibold">
          {title}
        </Text>
        <IconButton
          icon={X}
          label="닫기"
          variant="ghost"
          tone="neutral"
          size="sm"
          onClick={close}
        />
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
