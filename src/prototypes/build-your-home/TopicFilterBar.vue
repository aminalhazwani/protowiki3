<script setup lang="ts">
/**
 * A topic board's filters, in Codex components only:
 *
 * - a second row of tabs (`CdxTabs`) for what to show: All, Read, Images,
 *   Edit, Review, Discuss. One at a time; the board is the selected tab's
 *   panel (this component's slot). Styled as the page tabs above it;
 * - at the row's end, a small quiet `CdxButton` with the funnel icon (and how
 *   many projects are picked) that opens the Filters dialog: which projects the
 *   cards come from, as checkboxes, with "Show N results" and "Clear all".
 *   Changes there apply on "Show".
 *
 * The tabs are fixed (every kind of card), so the row can show before the
 * cards load and the board never moves when they arrive; a tab with no cards
 * shows the page's "nothing matches" message. The dialog offers only the
 * projects the board has cards from.
 */
import { computed, ref, watch } from 'vue'
import {
  CdxButton,
  CdxCheckbox,
  CdxDialog,
  CdxField,
  CdxIcon,
  CdxTab,
  CdxTabs,
} from '@wikimedia/codex'
import { cdxIconFunnel } from '@wikimedia/codex-icons'

import { globalSkin } from '@/theme'

import type { TopicItem } from './topicFeed'
import {
  FROM_OPTIONS,
  SHOW_OPTIONS,
  filterTopicItems,
  optionsFor,
  type TopicFilters,
} from './topicFilters'
import './homeDialogs.css'

const props = defineProps<{ items: readonly TopicItem[] }>()
const filters = defineModel<TopicFilters>({ required: true })

const ALL = 'all'

const TABS = [
  { name: ALL, label: 'All' },
  ...SHOW_OPTIONS.map((option) => ({ name: option.value, label: option.label })),
]

/* A tab is the "Show" filter: one value, or none for All. */
const activeTab = computed<string>({
  get: () => filters.value.show[0] ?? ALL,
  set: (name) => {
    filters.value = { ...filters.value, show: name === ALL ? [] : [name] }
  },
})

/* ── The dialog: projects, a draft applied on "Show" ────────────────────── */

const fromOptions = computed(() => optionsFor(props.items, FROM_OPTIONS))
const count = computed(() => filters.value.from.length)

const open = ref(false)
const draftFrom = ref<string[]>([])

watch(open, (isOpen) => {
  if (isOpen) draftFrom.value = [...filters.value.from]
})

const draftMatches = computed(
  () => filterTopicItems(props.items, { show: filters.value.show, from: draftFrom.value }).length,
)

const primaryAction = computed(() => ({
  label:
    draftMatches.value === 0
      ? 'No results'
      : `Show ${draftMatches.value} ${draftMatches.value === 1 ? 'result' : 'results'}`,
  actionType: 'progressive' as const,
  disabled: draftMatches.value === 0,
}))

const isStacked = computed(() => globalSkin.value === 'mobile')

function apply(): void {
  filters.value = { ...filters.value, from: [...draftFrom.value] }
  open.value = false
}

function clearDraft(): void {
  draftFrom.value = []
}
</script>

<template>
  <div class="topic-filter-bar">
    <CdxTabs v-model:active="activeTab" class="topic-filter-bar__tabs">
      <CdxTab v-for="tab in TABS" :key="tab.name" :name="tab.name" :label="tab.label">
        <slot v-if="activeTab === tab.name" />
      </CdxTab>
    </CdxTabs>

    <CdxButton
      class="topic-filter-bar__open"
      size="small"
      weight="quiet"
      :aria-label="count ? `Filters, ${count} on` : 'Filters'"
      @click="open = true"
    >
      <CdxIcon :icon="cdxIconFunnel" size="small" />
      <template v-if="count">{{ count }}</template>
    </CdxButton>
  </div>

  <CdxDialog
    v-model:open="open"
    class="home-settings-dialog"
    title="Filters"
    :stacked-actions="isStacked"
    use-close-button
    :primary-action="primaryAction"
    :default-action="{ label: 'Clear all' }"
    @primary="apply"
    @default="clearDraft"
  >
    <CdxField is-fieldset>
      <template #label>From</template>
      <CdxCheckbox
        v-for="option in fromOptions"
        :key="option.value"
        v-model="draftFrom"
        :input-value="option.value"
      >
        {{ option.label }}
      </CdxCheckbox>
    </CdxField>
  </CdxDialog>
</template>

<style scoped>
/* The funnel sits at the end of the tab row, out of the flow (Codex's header has no slot for it). */
.topic-filter-bar {
  position: relative;
}

.topic-filter-bar__open.cdx-button {
  position: absolute;
  top: 6px;
  right: 0;
}

/*
 * CODEX+ CdxTabs: its own look. These echo the page tabs above them
 * (`HomePageHeader`): small labels 16px apart with no padding, a light rule
 * under the row (an inset shadow, so the selected tab's 2px bar paints over
 * it), room at the end for the funnel, and 16px to the board.
 * Vector: blue labels; the selected one base-coloured over a base bar; on
 * hover the bar turns progressive-hover (unselected text too).
 * Minerva: bold grey labels over a grey bar.
 * The doubled class outranks Codex's own tab rules.
 */
.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs :deep(.cdx-tabs__header) {
  margin: 0 0 var(--spacing-100);
  padding-right: calc(var(--size-150) + var(--spacing-50));
  border-bottom: 0;
  box-shadow: inset 0 -1px 0 0 var(--border-color-subtle);
}

/*
 * No scroll arrows (or their fades): like the page tabs, the row just scrolls
 * sideways when it doesn't fit, by swipe, trackpad or Tab.
 */
.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs :deep(.cdx-tabs__prev-scroller),
.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs :deep(.cdx-tabs__next-scroller) {
  display: none;
}

.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item) {
  margin: 0 var(--spacing-100) 0 0;
  /* As the page tabs: their line height, and their 2px bar (a border there) under the text. */
  padding: var(--spacing-25) 0 calc(var(--spacing-25) + 2px);
  font-size: var(--font-size-small);
  line-height: inherit;
  font-weight: var(--font-weight-normal);
  color: var(--color-progressive);
  box-shadow: inset 0 -2px 0 0 transparent;
}

.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item:last-child) {
  margin-right: 0;
}

.topic-filter-bar .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item[aria-selected='true']) {
  color: var(--color-base);
  box-shadow: inset 0 -2px 0 0 var(--color-base);
}

[data-skin='desktop']
  .topic-filter-bar
  .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item:hover) {
  box-shadow: inset 0 -2px 0 0 var(--color-progressive--hover);
}

[data-skin='desktop']
  .topic-filter-bar
  .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item:hover:not([aria-selected='true'])) {
  color: var(--color-progressive--hover);
}

[data-skin='mobile']
  .topic-filter-bar
  .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item) {
  color: var(--color-subtle);
  font-weight: var(--font-weight-bold);
}

[data-skin='mobile']
  .topic-filter-bar
  .topic-filter-bar__tabs.topic-filter-bar__tabs
  :deep(.cdx-tabs__header .cdx-tabs__list__item[aria-selected='true']) {
  box-shadow: inset 0 -2px 0 0 var(--color-subtle);
}
</style>
