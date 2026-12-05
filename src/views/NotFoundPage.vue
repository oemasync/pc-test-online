<template>
    <div class="notfound">
        <div class="notfound__card surface">
            <p class="notfound__eyebrow">404</p>
            <KitEmptyState
                :icon="SearchX"
                :title="t('notFound.title')"
                :body="t('notFound.body')"
                :level="1"
            >
                <template #actions>
                    <KitButton variant="primary" size="md" to="/">
                        {{ t('home.goHome') }}
                    </KitButton>
                    <!-- R13: the secondary action pointed at "/" too, so both buttons did
               the same thing. It goes to the report now. -->
                    <KitButton variant="secondary" size="md" to="/report">
                        {{ t('notFound.backToReport') }}
                    </KitButton>
                </template>
            </KitEmptyState>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import { SearchX } from 'lucide-vue-next';

const { t } = useI18n();
</script>

<style scoped>
/* N1: a solid card, centred vertically, with a small "404" eyebrow. */
.notfound {
    display: grid;
    place-items: center;
    /* the shell's main area is the containing block: fill it and centre. */
    min-height: calc(100vh - var(--topbar-h));
    /* 404: the shared page container. The card used to be the 1320px box, so its
     edge sat at x=60 while every other page's content starts at x=84. */
    width: 100%;
    max-width: var(--content-max);
    margin: 0 auto;
    padding: var(--sp-6);
}
.notfound__card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    width: 100%;
    padding: var(--sp-6);
    /* solid, not dashed: the dashed border read as a drop zone */
    border-style: solid;
}
.notfound__eyebrow {
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    font-weight: var(--fw-medium);
    letter-spacing: var(--ls-wide);
    color: var(--color-text-3);
}
/* the empty state inside the card brings its own dashed frame: drop it */
.notfound__card :deep(.kit-empty) {
    padding: var(--sp-6) var(--sp-4);
    border: none;
    background: transparent;
    box-shadow: none;
}
</style>
