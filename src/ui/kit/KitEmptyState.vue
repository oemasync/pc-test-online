<template>
    <div class="kit-empty">
        <div class="kit-empty__icon">
            <component :is="icon" :size="24" aria-hidden="true" />
        </div>
        <component :is="`h${level}`" class="kit-empty__title">
            {{ title }}
        </component>
        <p v-if="body" class="kit-empty__body">
            {{ body }}
        </p>
        <div v-if="$slots.actions" class="kit-empty__actions">
            <slot name="actions" />
        </div>
    </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue';

/* A2: the heading level is a prop (default 3, unchanged) so a page that needs a
   real h1 — the 404 page — can render one instead of an h3 under nothing. */
withDefaults(
    defineProps<{
        icon: Component;
        title: string;
        body?: string;
        level?: 1 | 2 | 3 | 4 | 5 | 6;
    }>(),
    {
        body: undefined,
        level: 3,
    }
);
</script>

<style scoped>
.kit-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--sp-3);
    padding: var(--sp-12) var(--sp-6);
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-xl);
    background:
        radial-gradient(50% 60% at 50% 0%, var(--color-accent-soft) 0%, transparent 100%),
        var(--color-surface-1);
}
.kit-empty__icon {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    margin-bottom: var(--sp-2);
    border-radius: var(--radius-lg);
    border: 1px solid var(--color-accent-line);
    background: var(--color-accent-soft);
    color: var(--color-accent-text);
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-accent) 6%, transparent);
}
.kit-empty__title {
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    letter-spacing: var(--ls-tight);
    color: var(--color-text);
}
.kit-empty__body {
    max-width: 52ch;
    font-size: var(--fs-sm);
    color: var(--color-text-3);
    line-height: var(--lh-normal);
}
.kit-empty__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
    margin-top: var(--sp-3);
}
</style>
