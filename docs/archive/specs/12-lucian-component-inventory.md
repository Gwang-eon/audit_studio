# Lucian 설치본 구성요소 인벤토리

확인일: 2026-12-05 / 설치 manifest: 0.1.3 / 범위: 로컬 배포물의 타입 선언

[문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md) · [핵심 컴포넌트·레드라인](04-lucian-components-and-redlines.md) · [출처 해시와 필드 원장](examples/lucian-inventory.json)

이 목록은 전체 규칙 검증 상태를 숨기지 않기 위한 등록부다. 128종 이름과 선언 파일을 확인했으며, 브라우저 렌더링·모든 상태·상호작용 검증은 수행하지 않았다. API 필드는 타입 선언에서 추출한 검색용 목록으로 상속·제네릭·중첩 타입의 완전한 API 명세를 대체하지 않는다.

컴포넌트별 완료 기록에는 definitionId/version, slot tree, variants/states, tokenRefs, ruleIds, fixtureIds, mapping evidence, 승인자, 검증 실행을 추가해야 한다. 현재 전체 상태는 미검증이다. 핵심 컴포넌트 초안은 연결 문서에 있으나 이 표의 미검증을 통과로 변경하지 않는다.

## common — 44종

| 구성요소 | 선언 필드(발췌 아닌 추출 목록) | 타입 출처 | 규칙 검증 |
| --- | --- | --- | --- |
| AspectRatio | children, ratio, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/AspectRatio/AspectRatio.d.ts) | 미검증 |
| Avatar | name, src, size, shape, status, fallbackIcon, tint, decorative, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Avatar/Avatar.d.ts) | 미검증 |
| Badge | children, variant, tone, size, shape, dot, icon, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Badge/Badge.d.ts) | 미검증 |
| Blockquote | children, cite, sourceUrl, icon, className, id | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Blockquote/Blockquote.d.ts) | 미검증 |
| Button | children, variant, tone, size, shape, iconStart, iconEnd, loading, disabled, fullWidth, type, href, onClick, className, ref | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Button/Button.d.ts) | 미검증 |
| CalibratedPulse | label, events, remaining, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/CalibratedPulse/CalibratedPulse.d.ts) | 미검증 |
| Center | children, as, inline, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Center/Center.d.ts) | 미검증 |
| Checkbox | children, checked, defaultChecked, indeterminate, onChange, size, disabled, invalid, name, value, id, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Checkbox/Checkbox.d.ts) | 미검증 |
| Code | children, block, as, className, id, title | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Code/Code.d.ts) | 미검증 |
| Collapse | children, open, axis, id, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Collapse/Collapse.d.ts) | 미검증 |
| Container | children, as, width, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Container/Container.d.ts) | 미검증 |
| Divider | tone, spacing, className, orientation, children | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Divider/Divider.d.ts) | 미검증 |
| FileInput | value, onValueChange, label, accept, multiple, maxSize, size, disabled, invalid, id, name, placeholder, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/FileInput/FileInput.d.ts) | 미검증 |
| Flex | children, direction, gap, align, justify, wrap, as, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Flex/Flex.d.ts) | 미검증 |
| Glass | children, radius, rim, className, ref | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Glass/Glass.d.ts) | 미검증 |
| Grid | children, as, columns, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Grid/Grid.d.ts) | 미검증 |
| Group | children, gap, align, justify, wrap, grow, as, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Group/Group.d.ts) | 미검증 |
| Highlight | children, query, tone, className, id, text, matched | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Highlight/Highlight.d.ts) | 미검증 |
| Icon | icon, size, tone, label, className, style | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Icon/Icon.d.ts) | 미검증 |
| IconButton | icon, label, variant, tone, size, shape, loading, disabled, type, href, onClick, className, ref | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/IconButton/IconButton.d.ts) | 미검증 |
| Indicator | children, label, count, max, position, target, tone, dot, hidden, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Indicator/Indicator.d.ts) | 미검증 |
| Input | value, defaultValue, onChange, onKeyDown, onFocus, onBlur, ref, type, placeholder, size, invalid, disabled, readOnly, required, iconStart, iconEnd, slotStart, slotEnd, name, id, autoComplete, autoCapitalize, autoCorrect, spellCheck, inputMode, role, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Input/Input.d.ts) | 미검증 |
| Kbd | children, size, as, className, id, title | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Kbd/Kbd.d.ts) | 미검증 |
| Link | children, href, tone, underline, external, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Link/Link.d.ts) | 미검증 |
| Mark | children, tone, as, className, id, title | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Mark/Mark.d.ts) | 미검증 |
| MultiSelect | value, label, description, disabled, options, onValueChange, placeholder, max, searchable, size, invalid, id, name, emptyMessage, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/MultiSelect/MultiSelect.d.ts) | 미검증 |
| PinInput | value, onValueChange, length, label, type, mask, size, disabled, invalid, name, autoFocus, onComplete, id, className, required | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/PinInput/PinInput.d.ts) | 미검증 |
| Progress | value, max, size, tone, label, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Progress/Progress.d.ts) | 미검증 |
| RingProgress | value, max, size, tone, label, children, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/RingProgress/RingProgress.d.ts) | 미검증 |
| Radio | children, name, value, checked, defaultChecked, onChange, size, disabled, invalid, id, tabIndex, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Radio/Radio.d.ts) | 미검증 |
| ScrollArea | children, axis, maxHeight, label, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/ScrollArea/ScrollArea.d.ts) | 미검증 |
| Select | children, value, defaultValue, onChange, size, invalid, disabled, required, autoComplete, name, id, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Select/Select.d.ts) | 미검증 |
| SimpleGrid | children, as, columns, min, gap, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/SimpleGrid/SimpleGrid.d.ts) | 미검증 |
| Skeleton | shape, lines, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Skeleton/Skeleton.d.ts) | 미검증 |
| Slider | value, label, onValueChange, min, max, step, size, disabled, invalid, name, marks, formatValue, id, className, required | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Slider/Slider.d.ts) | 미검증 |
| Space | size, axis, as, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Space/Space.d.ts) | 미검증 |
| Spinner | size, tone, label, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Spinner/Spinner.d.ts) | 미검증 |
| Stack | children, gap, align, justify, as, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Stack/Stack.d.ts) | 미검증 |
| Switch | children, checked, defaultChecked, onChange, size, disabled, name, value, id, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Switch/Switch.d.ts) | 미검증 |
| Text | children, as, size, weight, tone, leading, align, truncate, numeric, className, style, id, role, title | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Text/Text.d.ts) | 미검증 |
| Textarea | value, defaultValue, onChange, placeholder, rows, size, resize, invalid, disabled, readOnly, required, name, id, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Textarea/Textarea.d.ts) | 미검증 |
| Tooltip | children, content, side, delay, open, defaultOpen, onOpenChange, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Tooltip/Tooltip.d.ts) | 미검증 |
| VisuallyHidden | children, as, focusable, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/VisuallyHidden/VisuallyHidden.d.ts) | 미검증 |
| Waveform | state, levels, label, elapsed, variant, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/common/Waveform/Waveform.d.ts) | 미검증 |

## derived — 16종

| 구성요소 | 선언 필드(발췌 아닌 추출 목록) | 타입 출처 | 규칙 검증 |
| --- | --- | --- | --- |
| AvatarGroup | id, name, src, status, said, people, label, max, size, shape, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/AvatarGroup/AvatarGroup.d.ts) | 미검증 |
| ButtonGroup | children, label, orientation, attached, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/ButtonGroup/ButtonGroup.d.ts) | 미검증 |
| ChoiceCard | type, name, value, checked, defaultChecked, onChange, title, description, icon, aside, indicator, size, disabled, invalid, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/ChoiceCard/ChoiceCard.d.ts) | 미검증 |
| InputGroup | children, label, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/InputGroup/InputGroup.d.ts) | 미검증 |
| MorphIcon | icon, label, tone, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/MorphIcon/MorphIcon.d.ts) | 미검증 |
| NumberFlow | value, format, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/NumberFlow/NumberFlow.d.ts) | 미검증 |
| NumberInput | value, onValueChange, label, min, max, step, unit, size, atFloor, disabled, name, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/NumberInput/NumberInput.d.ts) | 미검증 |
| PasswordInput | label, id, name, placeholder, size, purpose, invalid, disabled, required, revealLabel, className, value, onValueChange, defaultValue | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/PasswordInput/PasswordInput.d.ts) | 미검증 |
| SearchInput | value, onValueChange, onSearch, label, placeholder, size, loading, disabled, clearLabel, name, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/SearchInput/SearchInput.d.ts) | 미검증 |
| SegmentedControl | value, label, icon, disabled, name, options, onChange, size, motion, fullWidth, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/SegmentedControl/SegmentedControl.d.ts) | 미검증 |
| SplitButton | children, onClick, onMenuToggle, menuOpen, menuLabel, menuId, variant, tone, size, shape, icon, loading, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/SplitButton/SplitButton.d.ts) | 미검증 |
| StatusDot | label, tone, size, labelHidden, pulse, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/StatusDot/StatusDot.d.ts) | 미검증 |
| Tag | children, variant, tone, size, shape, icon, leading, onClick, selected, onRemove, removeLabel, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/Tag/Tag.d.ts) | 미검증 |
| TagInput | value, onValueChange, label, placeholder, max, size, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/TagInput/TagInput.d.ts) | 미검증 |
| TextCycle | value, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/TextCycle/TextCycle.d.ts) | 미검증 |
| ToggleButton | children, pressed, onPressedChange, variant, tone, size, shape, icon, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/derived/ToggleButton/ToggleButton.d.ts) | 미검증 |

## composed — 33종

| 구성요소 | 선언 필드(발췌 아닌 추출 목록) | 타입 출처 | 규칙 검증 |
| --- | --- | --- | --- |
| AppShell | rail, railLabel, railId, railOpen, onRailOpenChange, railSize, header, children, dock, dockLabel, dockOpen, fit, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/AppShell/AppShell.d.ts) | 미검증 |
| Breadcrumb | label, href, onClick, items, max, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Breadcrumb/Breadcrumb.d.ts) | 미검증 |
| BulkActionBar | count, noun, children, onClear, outside, total, onSelectAll, clearLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/BulkActionBar/BulkActionBar.d.ts) | 미검증 |
| Callout | children, title, tone, variant, icon, actions, onDismiss, dismissLabel, as, live, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Callout/Callout.d.ts) | 미검증 |
| Card | loading, children, variant, padding, as, interactive, selected, className, ref, href, onClick, title, description, media, aside | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Card/Card.d.ts) | 미검증 |
| Carousel | label, children, peek, indicator, controls, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Carousel/Carousel.d.ts) | 미검증 |
| Combobox | value, label, description, disabled, options, onValueChange, placeholder, clearable, emptyMessage, onQueryChange, filterMode, loading, error, onRetry, selectedOption, size, invalid, id, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Combobox/Combobox.d.ts) | 미검증 |
| CommandPalette | id, label, hint, group, icon, disabled, run, open, onOpenChange, commands, placeholder, emptyMessage, hotkey, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/CommandPalette/CommandPalette.d.ts) | 미검증 |
| DatePicker | value, onValueChange, label, min, max, size, disabled, invalid, id, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/DatePicker/DatePicker.d.ts) | 미검증 |
| DateRangePicker | start, end, value, onValueChange, label, min, max, size, disabled, invalid, id, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/DateRangePicker/DateRangePicker.d.ts) | 미검증 |
| Disclosure | summary, children, defaultOpen, open, onOpenChange, icon, aside, plain, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Disclosure/Disclosure.d.ts) | 미검증 |
| Drawer | open, onOpenChange, trigger, title, description, children, footer, side, size, dismissOnOutside, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Drawer/Drawer.d.ts) | 미검증 |
| EmptyState | title, description, icon, media, actions, as, size, tone, announce, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/EmptyState/EmptyState.d.ts) | 미검증 |
| Field | id, required, invalid, label, children, hint, error, size, layout, labelHidden, className, optional | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Field/Field.d.ts) | 미검증 |
| FilterBar | id, field, value, filters, onRemove, onClear, label, add, count, className, children, onClick | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/FilterBar/FilterBar.d.ts) | 미검증 |
| FormSection | title, children, description, as, aside, divided, columns, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/FormSection/FormSection.d.ts) | 미검증 |
| ListRow | id, label, icon, tone, onAction, title, description, media, meta, actions, as, interactive, selected, disabled, density, loading, clamp, swipeActions, className, children, href, onClick | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/ListRow/ListRow.d.ts) | 미검증 |
| Menu | children, items, side, align, open, onOpenChange, disabled, id, className, icon, shortcut, destructive, onSelect, checked, onCheckedChange, value, onValueChange, label | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Menu/Menu.d.ts) | 미검증 |
| Modal | open, onOpenChange, trigger, title, description, children, footer, size, narrow, urgent, dismissOnOutside, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Modal/Modal.d.ts) | 미검증 |
| PageHeader | onRailToggle, railOpen, railLabel, railId, title, breadcrumb, description, status, actions, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/PageHeader/PageHeader.d.ts) | 미검증 |
| Pagination | page, pageCount, onPageChange, label, siblings, summary, size, responsive, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Pagination/Pagination.d.ts) | 미검증 |
| Popover | children, content, title, titleHidden, description, side, align, width, arrow, dismissible, open, defaultOpen, onOpenChange, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Popover/Popover.d.ts) | 미검증 |
| PreferenceRow | id, title, control, description, children, icon, lead, stacked, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/PreferenceRow/PreferenceRow.d.ts) | 미검증 |
| SidePanel | title, meta, children, footer, onClose, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/SidePanel/SidePanel.d.ts) | 미검증 |
| SidebarNav | value, label, icon, href, onClick, badge, disabled, title, items, collapsible, defaultOpen, action, groups, collapsed, emphasis, icons, variant, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/SidebarNav/SidebarNav.d.ts) | 미검증 |
| Sheet | title, children, detents, detent, onDetentChange, fit, footer, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Sheet/Sheet.d.ts) | 미검증 |
| Spotlight | id, target, title, body, side, steps, step, onStepChange, label, finishLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Spotlight/Spotlight.d.ts) | 미검증 |
| Stepper | value, label, description, onClick, steps, current, errors, orientation, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Stepper/Stepper.d.ts) | 미검증 |
| Table | key, header, cell, align, numeric, sortable, width, columns, rows, rowKey, caption, captionHidden, sort, onSortChange, selectedKeys, onSelectionChange, rowLabel, stickyHeader, rowProps, density, changed, empty, loading, loadingRows, error, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Table/Table.d.ts) | 미검증 |
| Tabs | value, label, icon, badge, disabled, tabs, onValueChange, children, activation, variant, size, level, fitted, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Tabs/Tabs.d.ts) | 미검증 |
| TimeInput | value, onValueChange, label, min, max, step, size, disabled, invalid, id, name, required, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/TimeInput/TimeInput.d.ts) | 미검증 |
| Toast | id, title, description, tone, action, duration, toasts, onDismiss, label, placement, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Toast/Toast.d.ts) | 미검증 |
| Toolbar | children, label, orientation, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/composed/Toolbar/Toolbar.d.ts) | 미검증 |

## extended — 35종

| 구성요소 | 선언 필드(발췌 아닌 추출 목록) | 타입 출처 | 규칙 검증 |
| --- | --- | --- | --- |
| ActivityList | id, label, detail, state, duration, steps, announce, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/ActivityList/ActivityList.d.ts) | 미검증 |
| BackgroundProgress | id, label, state, value, detail, onCancel, title, jobs, open, onOpenChange, onDismiss, fit, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/BackgroundProgress/BackgroundProgress.d.ts) | 미검증 |
| AddressForm | country, name, phone, postalCode, line1, line2, city, region, value, onChange, label, onFindPostcode, errors, countries, regions, namePrefix, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/AddressForm/AddressForm.d.ts) | 미검증 |
| ApprovalGate | id, label, description, title, action, detail, scopes, scope, onScopeChange, onApprove, onDeny, approveLabel, denyLabel, risk, state, decision, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/ApprovalGate/ApprovalGate.d.ts) | 미검증 |
| Citation | index, title, domain, className, href, onActivate | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/Citation/Citation.d.ts) | 미검증 |
| CommentThread | id, author, time, timeLabel, body, edited, replies, actions, comments, label, resolved, onResolve, onReopen, composer, loading, loadingComments, empty, error, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/CommentThread/CommentThread.d.ts) | 미검증 |
| Composer | value, onValueChange, onSubmit, onStop, running, label, placeholder, maxRows, attachments, tools, hint, disabled, enterSends, sendLabel, stopLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/Composer/Composer.d.ts) | 미검증 |
| CouponField | code, effect, value, onValueChange, onApply, applied, onRemove, error, pending, as, label, placeholder, applyLabel, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/CouponField/CouponField.d.ts) | 미검증 |
| DataGrid | columnId, direction, pending, error, draft, id, header, cell, width, align, numeric, sortable, hideable, editable, value, footer, rows, columns, changed, rowKey, label, pinFirst, density, height, onRowActivate, empty, loading, loadingRows, retainRowsOnError, lastUpdated, selectedKeys, onSelectedChange, rowLabel, sort, onSortChange, hiddenColumns, onHiddenColumnsChange, onCellCommit, cellState, meta, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/DataGrid/DataGrid.d.ts) | 미검증 |
| Dropzone | id, name, size, state, value, error, onCancel, onRetry, label, hint, illustration, accept, multiple, onFiles, files, disabled, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/Dropzone/Dropzone.d.ts) | 미검증 |
| FeedbackControl | id, label, value, onRate, reasons, onReasons, askOn, noteLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/FeedbackControl/FeedbackControl.d.ts) | 미검증 |
| FilterBuilder | id, label, type, options, field, operator, value, fields, rules, onRulesChange, join, onJoinChange, addLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/FilterBuilder/FilterBuilder.d.ts) | 미검증 |
| FollowUpList | id, question, items, onAsk, label, collapsible, defaultOpen, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/FollowUpList/FollowUpList.d.ts) | 미검증 |
| KanbanColumn | id, title, meta, footer, cards, limit, onMove, onDropCard, onAdd, loading, loadingCards, empty, error, neighbours, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/KanbanColumn/KanbanColumn.d.ts) | 미검증 |
| Message | children, role, author, avatar, time, timeLabel, state, edited, actions, attachments, footer, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/Message/Message.d.ts) | 미검증 |
| MessageList | children, loading, loadingMessages, empty, error, streaming, label, threshold, jumpLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/MessageList/MessageList.d.ts) | 미검증 |
| MetricCard | value, direction, meaning, label, delta, compare, chart, loading, empty, error, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/MetricCard/MetricCard.d.ts) | 미검증 |
| OrderSummary | id, label, amount, kind, note, lines, total, currency, locale, affix, estimated, totalNote, totalLabel, estimateNote, freeLabel, actions, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/OrderSummary/OrderSummary.d.ts) | 미검증 |
| PaymentMethodSelector | id, label, icon, note, fields, disabled, unavailable, methods, value, onValueChange, name, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/PaymentMethodSelector/PaymentMethodSelector.d.ts) | 미검증 |
| PresenceBar | id, name, src, state, you, people, label, max, size, following, onFollow, followLabel, aside, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/PresenceBar/PresenceBar.d.ts) | 미검증 |
| PriceDisplay | amount, was, currency, locale, affix, size, note, saving, label, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/PriceDisplay/PriceDisplay.d.ts) | 미검증 |
| ProductCard | id, name, image, href, price, was, currency, locale, affix, imageAlt, flag, soldOut, swatches, swatch, onSwatchChange, swatchLabel, meta, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/ProductCard/ProductCard.d.ts) | 미검증 |
| QuantityStepper | value, onValueChange, label, stock, onRemove, removeLabel, pending, min, size, disabled, note, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/QuantityStepper/QuantityStepper.d.ts) | 미검증 |
| ReasoningDisclosure | children, state, duration, summary, defaultOpen, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/ReasoningDisclosure/ReasoningDisclosure.d.ts) | 미검증 |
| RecognitionFallback | reason, carried, detail, onRetry, onType, onDiscard, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/RecognitionFallback/RecognitionFallback.d.ts) | 미검증 |
| RunStatusCard | title, state, elapsed, progress, detail, onCancel, cancelLabel, actions, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/RunStatusCard/RunStatusCard.d.ts) | 미검증 |
| SavedViewTabs | id, label, dirty, count, views, value, onValueChange, panelId, menu, onAdd, addLabel, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/SavedViewTabs/SavedViewTabs.d.ts) | 미검증 |
| SourceChip | title, domain, href, index, favicon, compact, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/SourceChip/SourceChip.d.ts) | 미검증 |
| SourceChipRow | id, title, domain, href, index, favicon, sources, label, onOverflow, compact, size, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/SourceChipRow/SourceChipRow.d.ts) | 미검증 |
| SourcePanel | id, index, title, domain, href, favicon, snippet, sources, label, found, group, empty, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/SourcePanel/SourcePanel.d.ts) | 미검증 |
| StreamingText | text, done, placeholder, caret, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/StreamingText/StreamingText.d.ts) | 미검증 |
| ToolCallCard | name, state, args, result, error, duration, summary, actions, defaultOpen, open, onOpenChange, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/ToolCallCard/ToolCallCard.d.ts) | 미검증 |
| TranscriptSync | id, text, start, end, speaker, segments, currentTime, onSeek, label, loading, empty, error, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/TranscriptSync/TranscriptSync.d.ts) | 미검증 |
| TrustBlock | id, icon, title, body, points, label, layout, size, align, className | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/TrustBlock/TrustBlock.d.ts) | 미검증 |
| VoiceControlBar | label, state, levels, elapsed, onEnd, device, deviceProblem, placement, children, className, muted, onMuteChange | [선언](../../node_modules/@lucian-seo/lucian-ui/dist/lib/components/extended/VoiceControlBar/VoiceControlBar.d.ts) | 미검증 |

