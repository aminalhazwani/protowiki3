<script setup lang="ts">
/**
 * Today's topic preview: a near full-screen `CdxDialog` showing the board a
 * topic tab would show (`TopicFeed`, loaded as the tab loads it), before the
 * topic is pinned. Two buttons float over the board, which fades out under
 * them as it scrolls: at the top, centred, a neutral one named for the topic
 * with a close icon at its start, which closes the preview; at the bottom,
 * "Pin to Home". Escape and a click outside close it too, with nothing pinned.
 *
 * The dialog has no frame: its surface (`--background-color-base`, so white or
 * the dark background) dissolves into the page at its edges. The cards float.
 */
import { computed, nextTick, watch } from 'vue'
import { CdxButton, CdxDialog, CdxIcon } from '@wikimedia/codex'
import { cdxIconClose, cdxIconPushPin } from '@wikimedia/codex-icons'

import TopicFeed from './TopicFeed.vue'
import { useTopicFeedLoad } from './useTopicFeedLoad'

const props = defineProps<{
  /** The topic to preview; kept while the dialog fades out. */
  topic: string | null
  /**
   * Where focus goes on a dismissal when what had it before is gone or hidden
   * (a folded search box, a closed search overlay).
   */
  returnFocus?: () => HTMLElement | null
}>()

const emit = defineEmits<{
  /** Pin the topic: open its tab and go to it. */
  pin: [title: string]
}>()

const open = defineModel<boolean>('open', { default: false })

const { items, loading, error } = useTopicFeedLoad(computed(() => props.topic))

/*
 * Dismissed with nothing pinned: focus goes back where it was before the
 * preview opened (Codex's dialog doesn't), or to `returnFocus()` if that
 * element is gone or hidden.
 */
let returnFocusTo: HTMLElement | null = null
let pinned = false
watch(open, async (isOpen) => {
  if (isOpen) {
    pinned = false
    returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return
  }
  const before = returnFocusTo
  returnFocusTo = null
  if (pinned) return
  await nextTick()
  const target = isShown(before) ? before : props.returnFocus?.()
  target?.focus()
})

function isShown(element: HTMLElement | null): element is HTMLElement {
  return (
    !!element &&
    element !== document.body &&
    element.isConnected &&
    element.getClientRects().length > 0
  )
}

function close(): void {
  open.value = false
}

function onPin(): void {
  if (!props.topic) return
  pinned = true
  emit('pin', props.topic)
  open.value = false
}
</script>

<template>
  <!-- With the header slot, Codex names the dialog by `title` (`aria-label`). -->
  <CdxDialog v-model:open="open" class="topic-preview-dialog" :title="topic ?? ''">
    <!-- CODEX+ CdxDialog: its close button is icon-only, at the end; this one names the topic. -->
    <template #header>
      <CdxButton class="topic-preview-dialog__close" size="large" @click="close">
        <CdxIcon :icon="cdxIconClose" icon-label="Close" />
        <span class="topic-preview-dialog__close-label">{{ topic }}</span>
      </CdxButton>
    </template>

    <TopicFeed v-if="loading || error" :items="[]" :loading="loading" :error="error" />
    <TopicFeed v-else :items="items" />

    <!-- CODEX+ CdxDialog: `primaryAction` takes no icon or size, so the footer slot. -->
    <template #footer>
      <CdxButton
        class="topic-preview-dialog__pin"
        action="progressive"
        weight="primary"
        size="large"
        @click="onPin"
      >
        <CdxIcon :icon="cdxIconPushPin" />
        Pin to Home
      </CdxButton>
    </template>
  </CdxDialog>
</template>

<!--
  Unscoped: CdxDialog is teleported, so a scoped selector can't reach its root.
  Only the delta from Codex's dialog: size, frame, floating header and footer.
-->
<style>
.topic-preview-dialog.cdx-dialog {
  /*
   * How far in from each edge the surface takes to become solid: 96px, wider
   * than Codex's largest spacing token, so a size token.
   */
  --topic-preview-fade: var(--size-600);
  /* Each floating button's distance from its edge. */
  --topic-preview-top-inset: var(--spacing-300);
  --topic-preview-bottom-inset: var(--spacing-300);
  /* Where the board turns solid: below the close button, above Pin to Home. */
  --topic-preview-top-zone: var(--size-800);
  --topic-preview-bottom-zone: var(--size-800);

  position: relative;
  isolation: isolate;
  width: calc(100vw - 2 * var(--spacing-200));
  max-width: none;
  height: calc(100vh - 2 * var(--spacing-200));
  max-height: none;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  box-shadow: none;
}

/*
 * The page behind is blurred, so its own outlines (Today's empty cards) don't
 * show through the faded edges as a frame. Codex's backdrop colour stays.
 */
.cdx-dialog-backdrop:has(> .topic-preview-dialog) {
  -webkit-backdrop-filter: blur(var(--spacing-50));
  backdrop-filter: blur(var(--spacing-50));
}

/*
 * The surface, behind the content: Codex's dialog background, masked by two
 * gradients (across and down) intersected, so it is transparent at every edge
 * and solid from `--topic-preview-fade` in, corners included. Each ramp is
 * eased (smoothstep, 3p² − 2p³, in eighths), so it starts and ends softly
 * rather than in a visible line.
 */
.topic-preview-dialog.cdx-dialog::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background-color: var(--background-color-base);
  --topic-preview-surface-mask:
    linear-gradient(
      to right,
      transparent,
      rgb(0 0 0 / 0.043) calc(var(--topic-preview-fade) * 0.125),
      rgb(0 0 0 / 0.156) calc(var(--topic-preview-fade) * 0.25),
      rgb(0 0 0 / 0.316) calc(var(--topic-preview-fade) * 0.375),
      rgb(0 0 0 / 0.5) calc(var(--topic-preview-fade) * 0.5),
      rgb(0 0 0 / 0.684) calc(var(--topic-preview-fade) * 0.625),
      rgb(0 0 0 / 0.844) calc(var(--topic-preview-fade) * 0.75),
      rgb(0 0 0 / 0.957) calc(var(--topic-preview-fade) * 0.875),
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      rgb(0 0 0 / 0.957) calc(100% - var(--topic-preview-fade) * 0.875),
      rgb(0 0 0 / 0.844) calc(100% - var(--topic-preview-fade) * 0.75),
      rgb(0 0 0 / 0.684) calc(100% - var(--topic-preview-fade) * 0.625),
      rgb(0 0 0 / 0.5) calc(100% - var(--topic-preview-fade) * 0.5),
      rgb(0 0 0 / 0.316) calc(100% - var(--topic-preview-fade) * 0.375),
      rgb(0 0 0 / 0.156) calc(100% - var(--topic-preview-fade) * 0.25),
      rgb(0 0 0 / 0.043) calc(100% - var(--topic-preview-fade) * 0.125),
      transparent
    ),
    linear-gradient(
      to bottom,
      transparent,
      rgb(0 0 0 / 0.043) calc(var(--topic-preview-fade) * 0.125),
      rgb(0 0 0 / 0.156) calc(var(--topic-preview-fade) * 0.25),
      rgb(0 0 0 / 0.316) calc(var(--topic-preview-fade) * 0.375),
      rgb(0 0 0 / 0.5) calc(var(--topic-preview-fade) * 0.5),
      rgb(0 0 0 / 0.684) calc(var(--topic-preview-fade) * 0.625),
      rgb(0 0 0 / 0.844) calc(var(--topic-preview-fade) * 0.75),
      rgb(0 0 0 / 0.957) calc(var(--topic-preview-fade) * 0.875),
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      rgb(0 0 0 / 0.957) calc(100% - var(--topic-preview-fade) * 0.875),
      rgb(0 0 0 / 0.844) calc(100% - var(--topic-preview-fade) * 0.75),
      rgb(0 0 0 / 0.684) calc(100% - var(--topic-preview-fade) * 0.625),
      rgb(0 0 0 / 0.5) calc(100% - var(--topic-preview-fade) * 0.5),
      rgb(0 0 0 / 0.316) calc(100% - var(--topic-preview-fade) * 0.375),
      rgb(0 0 0 / 0.156) calc(100% - var(--topic-preview-fade) * 0.25),
      rgb(0 0 0 / 0.043) calc(100% - var(--topic-preview-fade) * 0.125),
      transparent
    );

  -webkit-mask-image: var(--topic-preview-surface-mask);
  -webkit-mask-composite: source-in;
  mask-image: var(--topic-preview-surface-mask);
  mask-composite: intersect;
}

/*
 * The header and footer float over the board, which scrolls the dialog's whole
 * height. No dividers: the board fades out under them instead.
 */
.topic-preview-dialog .cdx-dialog__header,
.topic-preview-dialog .cdx-dialog__footer {
  position: absolute;
  z-index: 1;
  inset-inline: 0;
  display: flex;
  justify-content: center;
  border: 0;
  /* Clicks between the buttons reach the board. */
  pointer-events: none;
}

.topic-preview-dialog .cdx-dialog__header > *,
.topic-preview-dialog .cdx-dialog__footer > * {
  pointer-events: auto;
}

.topic-preview-dialog .cdx-dialog__header {
  top: 0;
  padding: var(--topic-preview-top-inset) var(--topic-preview-fade) 0;
}

.topic-preview-dialog .cdx-dialog__footer {
  bottom: 0;
  padding: 0 var(--topic-preview-fade) var(--topic-preview-bottom-inset);
}

/*
 * The board: padded clear of the buttons at rest, and masked so it fades out,
 * eased as the surface's edges, from where it turns solid to the dialog's edge,
 * passing under each button as it scrolls.
 */
.topic-preview-dialog .cdx-dialog__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: var(--topic-preview-top-zone) var(--topic-preview-fade) var(--topic-preview-bottom-zone);
  --topic-preview-board-mask: linear-gradient(
    to bottom,
    transparent,
    rgb(0 0 0 / 0.043) calc(var(--topic-preview-top-zone) * 0.125),
    rgb(0 0 0 / 0.156) calc(var(--topic-preview-top-zone) * 0.25),
    rgb(0 0 0 / 0.316) calc(var(--topic-preview-top-zone) * 0.375),
    rgb(0 0 0 / 0.5) calc(var(--topic-preview-top-zone) * 0.5),
    rgb(0 0 0 / 0.684) calc(var(--topic-preview-top-zone) * 0.625),
    rgb(0 0 0 / 0.844) calc(var(--topic-preview-top-zone) * 0.75),
    rgb(0 0 0 / 0.957) calc(var(--topic-preview-top-zone) * 0.875),
    #000 var(--topic-preview-top-zone),
    #000 calc(100% - var(--topic-preview-bottom-zone)),
    rgb(0 0 0 / 0.957) calc(100% - var(--topic-preview-bottom-zone) * 0.875),
    rgb(0 0 0 / 0.844) calc(100% - var(--topic-preview-bottom-zone) * 0.75),
    rgb(0 0 0 / 0.684) calc(100% - var(--topic-preview-bottom-zone) * 0.625),
    rgb(0 0 0 / 0.5) calc(100% - var(--topic-preview-bottom-zone) * 0.5),
    rgb(0 0 0 / 0.316) calc(100% - var(--topic-preview-bottom-zone) * 0.375),
    rgb(0 0 0 / 0.156) calc(100% - var(--topic-preview-bottom-zone) * 0.25),
    rgb(0 0 0 / 0.043) calc(100% - var(--topic-preview-bottom-zone) * 0.125),
    transparent
  );

  -webkit-mask-image: var(--topic-preview-board-mask);
  mask-image: var(--topic-preview-board-mask);
}

/* The topic, truncated past 24rem (Codex's own button cap is 28rem). */
.topic-preview-dialog__close.cdx-button {
  max-width: min(var(--size-2400), 100%);
}

.topic-preview-dialog__close-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Minerva widths: simply full screen, the surface solid to the edges. */
[data-skin='mobile'] .topic-preview-dialog.cdx-dialog {
  --topic-preview-fade: var(--spacing-100);
  --topic-preview-top-inset: var(--spacing-75);
  --topic-preview-bottom-inset: var(--spacing-100);
  --topic-preview-top-zone: var(--size-600);

  width: 100vw;
  height: 100vh;
  height: 100dvh;
}

[data-skin='mobile'] .topic-preview-dialog.cdx-dialog::before {
  -webkit-mask-image: none;
  mask-image: none;
}

/* As Codex's own footer actions on narrow screens: full width. */
[data-skin='mobile'] .topic-preview-dialog__pin.cdx-button {
  flex-grow: 1;
  max-width: none;
}
</style>
