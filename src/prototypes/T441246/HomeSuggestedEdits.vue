<script setup lang="ts">
/**
 * The Suggested edits module's body: articles with something to improve, each
 * labelled with its task. Grows from the Mock user's pages (`useHomeSeeds`); a
 * reader with none gets random suggestions. A filter row picks every type of
 * edit ("All") or only the ones picked in "Select types of edits". On the Home
 * it shows three cards and a "Show more"; as a `feed` (its own page) every
 * suggestion, as divider rows.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { CdxButton } from '@wikimedia/codex'
import { cdxIconLightbulb } from '@wikimedia/codex-icons'

import { VISUAL_EDITOR_TEMPLATE_PATH } from '@/composables/webTemplatePaths'

import HomeArticleCards from './HomeArticleCards.vue'
import HomeFilterRow from './HomeFilterRow.vue'
import HomeShowMore from './HomeShowMore.vue'
import { showDialog } from './homeDialogs'
import { activeMessage, hasFilters, hasShowMore, reportNoResults } from './homeModules'
import { loadSuggestedEdits } from './loadSuggestedEdits'
import { useEditTypes } from './useEditTypes'
import { suggestedEditsMode } from './useHomeFilters'
import { useHomeSeeds } from './useHomeSeeds'
import { useModuleLoad } from './useModuleLoad'

const props = defineProps<{
  /** The module's own page: every suggestion, as a feed. */
  feed?: boolean
}>()

/** Cards shown at first, and revealed by each "Show more". */
const PAGE_SIZE = 3

const { seeds } = useHomeSeeds()
const { selected: editTypes } = useEditTypes()

const showFilters = computed(() => hasFilters('suggested-edits'))

/*
 * The picked types, or none for "All". Without the filter row the picks still
 * apply: "Types of edits" in the "…" menu sets them.
 */
const typeFilter = computed<readonly string[] | null>(() =>
  showFilters.value && suggestedEditsMode.value === 'all' ? null : editTypes.value,
)

const sourceKey = () => `${seeds.value.join('\n')}|${typeFilter.value?.join(',') ?? 'all'}`
const {
  items: edits,
  loading,
  error,
  reload,
} = useModuleLoad(sourceKey, (signal) =>
  loadSuggestedEdits(seeds.value, typeFilter.value, signal),
)

const shown = ref(PAGE_SIZE)
// New pages to grow from, or other types, start back at the first cards.
watch(sourceKey, () => {
  shown.value = PAGE_SIZE
})

/* The "No results" message's rule: the picked types found nothing. */
const noResults = computed(
  () => typeFilter.value !== null && !loading.value && !error.value && !edits.value.length,
)
watch(noResults, (value) => reportNoResults('suggested-edits', value), { immediate: true })
onBeforeUnmount(() => reportNoResults('suggested-edits', false))

/* While the frame's message says why there's nothing, the body doesn't say it again. */
const isEmptyExplained = computed(() => {
  const message = activeMessage('suggested-edits')
  return message === 'no-results' || message === 'no-interests'
})

const visible = computed(() => (props.feed ? edits.value : edits.value.slice(0, shown.value)))
const hasMore = computed(() => shown.value < edits.value.length)
const expanded = computed(() => shown.value > PAGE_SIZE)

const root = ref<HTMLElement | null>(null)

/** Fold back, and bring the module into view if the reader had scrolled past it. */
function collapse(): void {
  shown.value = PAGE_SIZE
  const el = root.value
  if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <div ref="root" class="home-suggested-edits">
    <HomeFilterRow
      v-if="showFilters"
      v-model="suggestedEditsMode"
      :filter-count="editTypes.length"
      filter-noun="types of edits"
      @open-dialog="showDialog('edit-types')"
    />

    <div v-if="error" class="home-suggested-edits__error">
      <p>Couldn't load this section.</p>
      <CdxButton weight="quiet" @click="reload">Try again</CdxButton>
    </div>

    <template v-else-if="!loading && !edits.length">
      <p v-if="!isEmptyExplained" class="home-suggested-edits__empty">Nothing here right now.</p>
    </template>

    <template v-else>
      <HomeArticleCards
        :cards="visible"
        :to="VISUAL_EDITOR_TEMPLATE_PATH"
        :loading="loading"
        :skeletons="PAGE_SIZE"
        :supporting-icon="cdxIconLightbulb"
        progressive
        :feed="feed"
      />

      <HomeShowMore
        v-if="!feed && hasShowMore('suggested-edits')"
        module="suggested-edits"
        :has-more="hasMore"
        :expanded="expanded"
        :disabled="loading"
        @more="shown += PAGE_SIZE"
        @collapse="collapse"
      />
    </template>
  </div>
</template>

<style scoped>
.home-suggested-edits__error,
.home-suggested-edits__empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
  margin: 0;
  color: var(--color-subtle);
}

.home-suggested-edits__error p {
  margin: 0;
}
</style>
