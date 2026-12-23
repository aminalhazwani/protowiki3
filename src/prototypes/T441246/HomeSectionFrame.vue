<script setup lang="ts">
/**
 * A Home module's frame: the module's "New" badge over its heading (and any
 * heading actions), then its message, over whatever the module shows (its
 * filter row, its cards, its "Show more"). The badge and the message follow
 * the module's settings and rules (`homeModules.ts`).
 */
import { computed } from 'vue'
import { CdxButton, CdxInfoChip, CdxMessage } from '@wikimedia/codex'

import { showDialog } from './homeDialogs'
import {
  activeMessage,
  dismissMessage,
  hasBadge,
  moduleMessage,
  type ModuleId,
} from './homeModules'

const props = defineProps<{
  id: ModuleId
  /** Omitted on a module's own page, whose bar carries the title. */
  title?: string
}>()

const messageId = computed(() => activeMessage(props.id))
const message = computed(() => (messageId.value ? moduleMessage(props.id, messageId.value) : null))

function onAction(): void {
  const action = message.value?.action
  if (action) showDialog(action.dialog)
}

function onDismiss(): void {
  if (messageId.value) dismissMessage(props.id, messageId.value)
}
</script>

<template>
  <section class="home-section-frame" :data-module-id="id">
    <div v-if="title" class="home-section-frame__header">
      <div class="home-section-frame__title">
        <CdxInfoChip v-if="hasBadge(id)" class="home-section-frame__badge">New</CdxInfoChip>
        <h2 class="home-section-frame__heading">{{ title }}</h2>
      </div>
      <span v-if="$slots.actions" class="home-section-frame__actions">
        <slot name="actions" />
      </span>
    </div>

    <!--
      Keyed: another message is a new one, not this one's text changing.
      CODEX+ CdxMessage: its action button is quiet and small, beside the text;
      the design's is a normal button under it, so it's part of the content.
    -->
    <CdxMessage
      v-if="message"
      :key="messageId!"
      class="home-section-frame__message"
      allow-user-dismiss
      @user-dismissed="onDismiss"
    >
      <p class="home-section-frame__message-text">{{ message.text }}</p>
      <CdxButton v-if="message.action" @click="onAction">{{ message.action.label }}</CdxButton>
    </CdxMessage>

    <slot />
  </section>
</template>

<style scoped>
.home-section-frame {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-25);
}

/* Actions sit at the heading's end. Every row is one button tall (32px), so the
   button fits inside it and headings with actions or without keep one height.
   With a badge over the heading, the actions stay level with the heading. */
.home-section-frame__header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--spacing-50);
  min-height: var(--min-size-interactive-pointer);
}

.home-section-frame__title {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-25);
  min-width: 0;
}

.home-section-frame__actions {
  display: flex;
  flex-shrink: 0;
}

/* Codex Heading 4 — the page title above is the h1. */
.home-section-frame__heading {
  margin: 0;
  font-family: var(--font-family-base);
  font-size: var(--font-size-large);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-large);
  color: var(--color-base);
}

/* The heading row is one button tall: the heading sits in its middle. */
.home-section-frame__header:not(:has(.home-section-frame__badge)) .home-section-frame__title {
  align-self: center;
}

/*
 * CODEX+ CdxMessage: no icon-less notice. The design's message has none, so its
 * text and button start at the message's own padding.
 */
.home-section-frame__message :deep(.cdx-message__icon--vue) {
  display: none;
}

.home-section-frame__message {
  margin-bottom: var(--spacing-25);
}

/* The text, then the button 8px under it. No icon, so no gap after one. */
.home-section-frame__message :deep(.cdx-message__content) {
  margin-inline-start: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
}

.home-section-frame__message-text {
  margin: 0;
}
</style>
