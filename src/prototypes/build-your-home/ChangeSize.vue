<script setup lang="ts">
/**
 * How much an edit changed, on a change card: in words ("(+2 sentences,
 * ↻1 sentence)", see `changeInWords.ts`) when its diff could be read, else the
 * byte delta ("(+696)"). Styled after Lu's structured deltas
 * (FakeMediaWiki's ChangeTypesWatchlistInline): in brackets, the brackets and
 * commas subtle, each part coloured by Codex status — added success, removed
 * error, changed warning.
 */
import { computed } from 'vue'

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
</script>

<template>
  <span v-if="parts.length" class="change-size"
    >(<template v-for="(part, i) in parts" :key="i"
      >{{ part.joiner ?? ''
      }}<span :class="`change-size__part--${part.tone}`">{{ part.text }}</span></template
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

.change-size__part--none {
  color: var(--color-base);
}
</style>
