<script setup lang="ts">
/**
 * How much an edit changed, on a change card: in words ("(+2 sentences,
 * ↻1 sentence)", see `changeInWords.ts`) when its diff could be read, else the
 * byte delta ("(+696)"). Styled after Lu's structured deltas
 * (FakeMediaWiki's ChangeTypesWatchlistInline): in brackets, the brackets and
 * commas subtle, each part coloured by Codex status — added success, removed
 * error, changed warning.
 *
 * A change's ↻ is drawn with Codex's reload icon rather than the character: the
 * UI font has no ↻, and the fallback glyph reads as a letter ("ʊ") at body size.
 */
import { computed } from 'vue'
import { CdxIcon } from '@wikimedia/codex'
import { cdxIconReload } from '@wikimedia/codex-icons'

import type { ChangeInWords, ChangePart } from './changeInWords'

const props = defineProps<{
  words?: ChangeInWords
  delta?: number
}>()

/** The parts in brackets; an unchanged size (±0) is uncoloured. */
const parts = computed<(Omit<ChangePart, 'tone'> & { tone: ChangePart['tone'] | 'none' })[]>(() => {
  if (props.words) return props.words.parts
  if (props.delta === undefined) return []
  const { delta } = props
  if (delta === 0) return [{ text: '±0', tone: 'none' }]
  return delta > 0
    ? [{ text: `+${delta}`, tone: 'added' }]
    : [{ text: `−${Math.abs(delta)}`, tone: 'removed' }]
})

const CHANGED = '↻'
</script>

<template>
  <span v-if="parts.length" class="change-size"
    >(<template v-for="(part, i) in parts" :key="i"
      >{{ part.joiner ?? ''
      }}<span :class="`change-size__part--${part.tone}`"
        ><CdxIcon
          v-if="part.text.startsWith(CHANGED)"
          class="change-size__icon"
          :icon="cdxIconReload"
          icon-label="changed"
          size="x-small" />{{
          part.text.startsWith(CHANGED) ? part.text.slice(CHANGED.length) : part.text
        }}</span
      ></template
    >)</span
  >
</template>

<style scoped>
/* The brackets and joiners: subtle, upright even in Home's italic summaries. */
.change-size {
  color: var(--color-subtle);
  font-style: normal;
}

.change-size__part--added {
  color: var(--color-success);
}

.change-size__part--removed {
  color: var(--color-error);
}

.change-size__part--changed {
  color: var(--color-warning);
}

.change-size__icon {
  /* CODEX+ CdxIcon: sit on the text's baseline, coloured like its part. */
  vertical-align: -0.0625em;
  margin-inline-end: 1px;
  color: inherit;
}

.change-size__part--none {
  color: var(--color-base);
}
</style>
