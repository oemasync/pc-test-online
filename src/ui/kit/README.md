# UI kit

Lab-instrument design system components. All styles use CSS custom properties from
`src/styles/tokens.css`.

- **KitButton** — `variant`, `size`, `block`, `loading`, `disabled`, `type`, `iconOnly`, `to`,
  `ariaLabel`. Slots: default, leading, trailing.
- **KitCard** — `as`, `padding`, `tone`, `interactive`. Slots: header, default, footer.
- **KitBadge** — `tone`, `size`, `dot`, `uppercase`. Slot default.
- **KitStatusBadge** — `status` (TestStatus). Uses `status.*` i18n labels.
- **KitMetric** — `label`, `value`, `unit`, `hint`, `tone`, `size`, `align`.
- **KitMeter** — `value`, `min`, `max`, `peak`, `segments`, `zones`, `label`, `showValue`, `unit`,
  `height`.
- **KitGauge** — `value`, `min`, `max`, `label`, `unit`, `size`, `tone`, `zones`, `decimals`,
  `caption`.
- **KitRing** — `progress`, `size`, `stroke`, `tone`, `label`. Slot default (centre).
- **KitSparkline** — `values`, `width`, `height`, `tone`, `fill`, `min`, `max`, `label`.
- **KitSegmented** — `modelValue`, `options`, `label`, `size`. Emits `update:modelValue`.
- **KitSwitch** — `modelValue`, `label`, `description`. Emits `update:modelValue`.
- **KitSelect** — `modelValue`, `options`, `label`, `hint`, `disabled`, `id`. Emits
  `update:modelValue`.
- **KitCallout** — `tone`, `title`, `icon`, `assertive`. Slots: default, actions.
- **KitEmptyState** — `icon`, `title`, `body`. Slot actions.
- **KitKbd** — slot default (key label).
- **KitTabs** — `modelValue`, `tabs`, `label`. Slot `panel` scoped `{ active }`. Emits
  `update:modelValue`.
- **KitStatGrid** — `minWidth`. Slot default (KitMetric children).
- **KitSection** — `eyebrow`, `title`, `description`, `level`. Slots: actions, default.
