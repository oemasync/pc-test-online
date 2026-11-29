<template>
  <span class="brand-mark">
    <span
      class="brand-mark__glyph"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
      >
        <path
          d="M2.5 12.5h4l2.2-5.5 3.6 11 2.8-8 1.6 2.5h4.8"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <span class="brand-mark__word">PC Test</span>
    <span class="brand-mark__tag">online</span>
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  white-space: nowrap;
}
.brand-mark__glyph {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  background: var(--gradient-brand-fill);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 4px 14px -6px rgba(0, 0, 0, 0.55);
}
.brand-mark__word {
  font-size: var(--fs-md);
  font-weight: var(--fw-bold);
  letter-spacing: var(--ls-tight);
  color: var(--color-text);
}
.brand-mark__tag {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
</style>
