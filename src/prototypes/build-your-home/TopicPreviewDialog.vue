<script setup lang="ts">
/**
 * Today's topic preview: a near full-screen `CdxDialog` showing the board a
 * topic tab would show (`TopicFeed`, loaded as the tab loads it), before the
 * topic is pinned. One action, pinned at the bottom: "Pin to Home". Escape,
 * the close button or a click outside closes it with nothing pinned.
 *
 * The dialog has no frame: its surface (`--background-color-base`, so white or
 * the dark background) dissolves into the page at its edges, and the board
 * fades out as it scrolls under the title and the button. The cards float.
 */
import { computed } from 'vue'
import { CdxButton, CdxDialog, CdxIcon } from '@wikimedia/codex'
import { cdxIconPushPin } from '@wikimedia/codex-icons'

import TopicFeed from './TopicFeed.vue'
import { useTopicFeedLoad } from './useTopicFeedLoad'

const props = defineProps<{
  /** The topic to preview; kept while the dialog fades out. */
  topic: string | null
}>()

const emit = defineEmits<{
  /** Pin the topic: open its tab and go to it. */
  pin: [title: string]
}>()

const open = defineModel<boolean>('open', { default: false })

const { items, loading, error } = useTopicFeedLoad(computed(() => props.topic))

function onPin(): void {
  if (!props.topic) return
  emit('pin', props.topic)
  open.value = false
}
</script>

<template>
  <CdxDialog v-model:open="open" class="topic-preview-dialog" :title="topic ?? ''" use-close-button>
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
  Only the delta from Codex's dialog: size, frame, padding, dividers.
-->
<style>
.topic-preview-dialog.cdx-dialog {
  /*
   * How far in from each edge the surface takes to become solid: 96px, wider
   * than Codex's largest spacing token, so a size token.
   */
  --topic-preview-fade: var(--size-600);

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
 * The surface, behind the content: Codex's dialog background, masked by two
 * linear gradients (across and down) intersected, so it is transparent at every
 * edge and solid from `--topic-preview-fade` in, corners included.
 */
.topic-preview-dialog.cdx-dialog::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background-color: var(--background-color-base);
  -webkit-mask-image:
    linear-gradient(
      to right,
      transparent,
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      transparent
    ),
    linear-gradient(
      to bottom,
      transparent,
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      transparent
    );
  -webkit-mask-composite: source-in;
  mask-image:
    linear-gradient(
      to right,
      transparent,
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      transparent
    ),
    linear-gradient(
      to bottom,
      transparent,
      #000 var(--topic-preview-fade),
      #000 calc(100% - var(--topic-preview-fade)),
      transparent
    );
  mask-composite: intersect;
}

/* No dividers, even when the board scrolls: the board's own fade stands in. */
.topic-preview-dialog .cdx-dialog__header,
.topic-preview-dialog .cdx-dialog__footer {
  border: 0;
}

.topic-preview-dialog .cdx-dialog__header {
  padding: var(--spacing-300) var(--topic-preview-fade) 0;
}

/*
 * The board fades out at the top and bottom as it scrolls under the title and
 * the button; padded by as much, so nothing is faded at rest.
 */
.topic-preview-dialog .cdx-dialog__body {
  padding: var(--spacing-150) var(--topic-preview-fade);
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent,
    #000 var(--spacing-150),
    #000 calc(100% - var(--spacing-150)),
    transparent
  );
  mask-image: linear-gradient(
    to bottom,
    transparent,
    #000 var(--spacing-150),
    #000 calc(100% - var(--spacing-150)),
    transparent
  );
}

.topic-preview-dialog .cdx-dialog__footer {
  padding: 0 var(--topic-preview-fade) var(--spacing-300);
}

/* The one action, centred under the board. */
.topic-preview-dialog .cdx-dialog__footer {
  display: flex;
  justify-content: center;
}

/* Minerva widths: simply full screen, the surface solid to the edges. */
[data-skin='mobile'] .topic-preview-dialog.cdx-dialog {
  --topic-preview-fade: var(--spacing-100);

  width: 100vw;
  height: 100vh;
  height: 100dvh;
}

[data-skin='mobile'] .topic-preview-dialog.cdx-dialog::before {
  -webkit-mask-image: none;
  mask-image: none;
}

[data-skin='mobile'] .topic-preview-dialog .cdx-dialog__header {
  padding-top: var(--spacing-75);
}

[data-skin='mobile'] .topic-preview-dialog .cdx-dialog__footer {
  padding-bottom: var(--spacing-100);
}

/* As Codex's own footer actions on narrow screens: full width. */
[data-skin='mobile'] .topic-preview-dialog__pin.cdx-button {
  flex-grow: 1;
  max-width: none;
}
</style>
