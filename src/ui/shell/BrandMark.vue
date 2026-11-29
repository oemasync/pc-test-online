<template>
  <span class="brand-mark">
    <svg
      class="brand-mark__glyph"
      width="28"
      height="28"
      viewBox="0 0 28 28"
      aria-hidden="true"
    >
      <rect
        x="0"
        y="0"
        width="28"
        height="28"
        rx="8"
        ry="8"
        fill="var(--color-accent)"
      />
      <polyline
        points="3,14 8,14 10,8 13,20 16,10 19,16 21,14 25,14"
        fill="none"
        stroke="var(--color-on-accent)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span class="brand-mark__word">PC Test</span>
    <span class="brand-mark__pill">online</span>
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
}
.brand-mark__word {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--fs-lg);
  color: var(--color-text);
  letter-spacing: var(--ls-tight);
}
.brand-mark__pill {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-accent-text);
  background: var(--color-accent-soft);
  padding: 2px 6px;
  border-radius: var(--radius-pill);
}
</style>
