<script setup lang="ts">
/**
 * A module's row of filters, under its message: "All", the picked filters (a
 * funnel and how many are picked) and, once there's any, the subscribed
 * threads (a bell and how many). One is selected at a time. The first tap on
 * the filters button shows what they pick; tapping it again, while it's
 * selected, opens the dialog that picks them.
 */
import { computed } from 'vue'
import { CdxToggleButtonGroup } from '@wikimedia/codex'
import type { ButtonGroupItem } from '@wikimedia/codex'
import { cdxIconBell, cdxIconFunnel } from '@wikimedia/codex-icons'

import type { FilterMode } from './useHomeFilters'

const props = defineProps<{
  /** How many filters the dialog has picked. */
  filterCount: number
  /** What they're counting, for screen readers, e.g. "types of edits". */
  filterNoun: string
  /** Subscribed threads; the bell shows only when there's at least one. */
  subscribedCount?: number
}>()

const mode = defineModel<FilterMode>({ required: true })

const emit = defineEmits<{ 'open-dialog': [] }>()

const buttons = computed<ButtonGroupItem[]>(() => {
  const items: ButtonGroupItem[] = [
    { value: 'all', label: 'All' },
    {
      value: 'filtered',
      label: String(props.filterCount),
      icon: cdxIconFunnel,
      ariaLabel: `${props.filterCount} ${props.filterNoun}`,
    },
  ]
  if (props.subscribedCount) {
    items.push({
      value: 'subscribed',
      label: String(props.subscribedCount),
      icon: cdxIconBell,
      ariaLabel: `${props.subscribedCount} subscribed`,
    })
  }
  return items
})

/*
 * CODEX+ CdxToggleButtonGroup: a tap on the selected button changes nothing and
 * emits nothing. Caught before the group handles it, while the mode is still
 * the one the tap was made in: on the selected filters button, it opens the dialog.
 */
function onClickCapture(event: MouseEvent): void {
  const button = (event.target as HTMLElement).closest('button')
  const all = [...(event.currentTarget as HTMLElement).querySelectorAll('button')]
  const tapped = buttons.value[all.indexOf(button as HTMLButtonElement)]
  if (tapped?.value === 'filtered' && mode.value === 'filtered') emit('open-dialog')
}
</script>

<template>
  <div class="home-filter-row" @click.capture="onClickCapture">
    <CdxToggleButtonGroup v-model="mode" :buttons="buttons" />
  </div>
</template>

<style scoped>
/* The cards follow 8px below, as the design's row (24px buttons in a 28px band, then a 4px gap). */
.home-filter-row {
  display: flex;
  margin-bottom: var(--spacing-50);
}

/*
 * CODEX+ CdxToggleButtonGroup: its inline buttons sit on the text baseline, so a
 * button with an icon rides 4px higher than "All" and pokes out of the group's
 * rounded clip. Aligned by their tops, they line up and the corners stay round.
 */
.home-filter-row :deep(.cdx-toggle-button) {
  vertical-align: top;
}
</style>
