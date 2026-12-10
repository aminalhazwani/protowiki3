<script setup lang="ts">
/**
 * An Edit Check-style card for read view: the desktop sidebar card, or the mobile
 * bottom sheet. Styles are copied from `components/visual-editor/VeEditor.vue`
 * (`.ve-card--check`, `.ve-sheet--check`) and `FindingBody.vue` so read view and
 * editor read as one flow.
 */
import { onMounted, ref } from 'vue'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconAlert, cdxIconClose } from '@wikimedia/codex-icons'

export type DetailKey = 'a' | 'b'

defineProps<{
  skin: 'desktop' | 'mobile'
  title: string
  /** Sentence-start place, e.g. 'The "History" section'. */
  placeA: string
  valueA: string
  placeB: string
  valueB: string
  /** Which values were found in the article and can be jumped to. */
  found: Record<DetailKey, boolean>
  prompt?: string
  actionLabel: string
}>()

const emit = defineEmits<{
  /** A value in the description was clicked: show that detail. */
  focus: [key: DetailKey]
  act: []
  dismiss: []
  /** Mobile only: hide the sheet; the highlights stay and reopen it. */
  close: []
}>()

/** Mobile sheet slides up on open. */
const entering = ref(true)
onMounted(() => {
  requestAnimationFrame(() => {
    entering.value = false
  })
})
</script>

<template>
  <div
    :class="
      skin === 'desktop'
        ? 'discrepancy-card'
        : ['discrepancy-sheet', { 'discrepancy-sheet--entering': entering }]
    "
    :role="skin === 'desktop' ? 'region' : 'dialog'"
    :aria-label="title"
  >
    <div :class="skin === 'desktop' ? 'discrepancy-card__header' : 'discrepancy-sheet__header'">
      <span class="discrepancy-card__icon"><CdxIcon :icon="cdxIconAlert" /></span>
      <span class="discrepancy-card__title">{{ title }}</span>
      <button
        v-if="skin === 'mobile'"
        type="button"
        class="discrepancy-sheet__close"
        aria-label="Close"
        @click="emit('close')"
      >
        <CdxIcon :icon="cdxIconClose" />
      </button>
    </div>

    <div :class="skin === 'desktop' ? 'discrepancy-card__content' : 'discrepancy-sheet__body'">
      <p class="discrepancy-card__description">
        {{ placeA }} says
        <button
          v-if="found.a"
          type="button"
          class="discrepancy-card__value"
          @click="emit('focus', 'a')"
        >{{ valueA }}</button><template v-else>{{ valueA }}</template>, but {{ placeB }} says
        <button
          v-if="found.b"
          type="button"
          class="discrepancy-card__value"
          @click="emit('focus', 'b')"
        >{{ valueB }}</button><template v-else>{{ valueB }}</template>.
      </p>
      <p v-if="prompt" class="discrepancy-card__prompt">{{ prompt }}</p>
      <div class="discrepancy-card__actions">
        <CdxButton @click="emit('act')">{{ actionLabel }}</CdxButton>
        <CdxButton @click="emit('dismiss')">Dismiss</CdxButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── Desktop card (expanded `.ve-card--check`) ── */
.discrepancy-card {
  background-color: var(--background-color-base, #fff);
  border: 1px solid var(--color-icon-warning, #ab7f2a);
  border-radius: var(--border-radius-base, 2px);
  box-shadow:
    0 4px 8px 0 rgba(0, 0, 0, 0.06),
    0 0 16px 0 rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.discrepancy-card__header {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-height: 40px;
  padding: 10px 12px;
  background-color: var(--background-color-warning-subtle, #fdf2d5);
}

.discrepancy-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 24px;
  flex-shrink: 0;
}

.discrepancy-card__icon .cdx-icon {
  color: var(--color-icon-warning, #ab7f2a);
}

.discrepancy-card__title {
  flex: 1;
  font-size: var(--font-size-medium, 16px);
  font-weight: var(--font-weight-bold, 700);
  line-height: 24px;
  color: var(--color-base, #202122);
}

.discrepancy-card__content {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100, 16px);
  padding: 12px;
}

/* ── Card body (`FindingBody`) ── */
.discrepancy-card__description,
.discrepancy-card__prompt {
  margin: 0;
  font-size: var(--font-size-medium, 16px);
  line-height: var(--line-height-medium, 24px);
  color: var(--color-subtle, #54595d);
}

.discrepancy-card__prompt {
  color: var(--color-base, #202122);
  font-weight: var(--font-weight-bold, 700);
}

/* A value that jumps to its place in the article: reads as a link. */
.discrepancy-card__value {
  padding: 0;
  border: none;
  border-radius: var(--border-radius-base, 2px);
  background: none;
  font: inherit;
  color: var(--color-progressive, #36c);
  cursor: pointer;
}

.discrepancy-card__value:hover {
  text-decoration: underline;
}

.discrepancy-card__value:focus-visible {
  outline: 2px solid var(--outline-color-progressive--focus, #36c);
  outline-offset: 1px;
}

.discrepancy-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-50, 8px);
}

/* ── Mobile bottom sheet (`.ve-sheet--check`) ── */
.discrepancy-sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 80;
  max-height: 70vh;
  overflow-y: auto;
  padding: 0 16px;
  background: var(--background-color-base, #fff);
  border-top: 1px solid var(--border-color-subtle, #c8ccd1);
  box-shadow:
    0 4px 4px 0 rgba(0, 0, 0, 0.06),
    0 0 8px 0 rgba(0, 0, 0, 0.06);
  transform: translateY(0);
  transition: transform 220ms ease;
}

.discrepancy-sheet--entering {
  transform: translateY(100%);
}

.discrepancy-sheet__header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin: 0 -16px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-color-muted, #eaecf0);
}

.discrepancy-sheet__header .discrepancy-card__icon .cdx-icon {
  color: var(--color-warning, #886425);
}

.discrepancy-sheet__header .discrepancy-card__title {
  font-weight: 600;
  line-height: normal;
}

.discrepancy-sheet__close {
  margin-left: auto;
  padding: 4px;
  border: none;
  background: transparent;
  cursor: pointer;
}

.discrepancy-sheet__close .cdx-icon {
  color: var(--color-base, #202122);
}

.discrepancy-sheet__body {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100, 16px);
  padding: 8px 0 16px;
}

@media (prefers-reduced-motion: reduce) {
  .discrepancy-sheet {
    transition: none;
  }
}
</style>
