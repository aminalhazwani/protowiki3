<script setup lang="ts">
/**
 * The Active discussions module's body: busy threads on English Wikipedia, most
 * recent reply first. Only shown to Experienced editor and Real user (see
 * `index.vue`). A filter row picks every kind of discussion ("All"), the kinds
 * picked in its dialog, or the threads the reader subscribed to (the bell, once
 * there's one). On the Home it shows three cards and a "Show more"; as a `feed`
 * (its own page) every thread, as divider rows.
 */
import { computed, ref, watch } from 'vue'
import { CdxButton } from '@wikimedia/codex'

import HomeDiscussionCards from './HomeDiscussionCards.vue'
import HomeFilterRow from './HomeFilterRow.vue'
import HomeShowMore from './HomeShowMore.vue'
import { ALL_DISCUSSION_TYPE_IDS } from './discussionTypes'
import { showDialog } from './homeDialogs'
import { hasFilters, hasShowMore } from './homeModules'
import { loadActiveDiscussions } from './loadActiveDiscussions'
import { discussionsMode, discussionTypes, subscribedCards } from './useHomeFilters'
import { useModuleLoad } from './useModuleLoad'

const props = defineProps<{
  /** The module's own page: every thread, as a feed. */
  feed?: boolean
}>()

/** Cards shown at first, and revealed by each "Show more". */
const PAGE_SIZE = 3

const showFilters = computed(() => hasFilters('active-discussions'))

/* Without the filter row: every kind, as before there were filters. */
const mode = computed(() => (showFilters.value ? discussionsMode.value : 'all'))

/* The kinds to load. The bell's threads are already at hand, so it loads nothing new. */
const typeIds = computed<readonly string[]>(() =>
  mode.value === 'filtered' ? discussionTypes.value : ALL_DISCUSSION_TYPE_IDS,
)

const sourceKey = () => typeIds.value.join(',')
const {
  items: loaded,
  loading,
  error,
  reload,
} = useModuleLoad(sourceKey, (signal) => loadActiveDiscussions(typeIds.value, signal))

const discussions = computed(() =>
  mode.value === 'subscribed' ? subscribedCards.value : loaded.value,
)
const isLoading = computed(() => mode.value !== 'subscribed' && loading.value)
const hasError = computed(() => mode.value !== 'subscribed' && error.value)

const shown = ref(PAGE_SIZE)
// Another filter starts back at the first cards.
watch(mode, () => {
  shown.value = PAGE_SIZE
})
watch(sourceKey, () => {
  shown.value = PAGE_SIZE
})

const visible = computed(() =>
  props.feed ? discussions.value : discussions.value.slice(0, shown.value),
)
const hasMore = computed(() => shown.value < discussions.value.length)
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
  <div ref="root" class="home-active-discussions">
    <HomeFilterRow
      v-if="showFilters"
      v-model="discussionsMode"
      :filter-count="discussionTypes.length"
      filter-noun="kinds of discussions"
      :subscribed-count="subscribedCards.length"
      @open-dialog="showDialog('discussion-types')"
    />

    <div v-if="hasError" class="home-active-discussions__error">
      <p>Couldn't load this section.</p>
      <CdxButton weight="quiet" @click="reload">Try again</CdxButton>
    </div>

    <p v-else-if="!isLoading && !discussions.length" class="home-active-discussions__empty">
      Nothing here right now.
    </p>

    <template v-else>
      <HomeDiscussionCards
        :cards="visible"
        :loading="isLoading"
        :skeletons="PAGE_SIZE"
        :feed="feed"
      />

      <HomeShowMore
        v-if="!feed && hasShowMore('active-discussions')"
        module="active-discussions"
        :has-more="hasMore"
        :expanded="expanded"
        :disabled="isLoading"
        @more="shown += PAGE_SIZE"
        @collapse="collapse"
      />
    </template>
  </div>
</template>

<style scoped>
.home-active-discussions__error,
.home-active-discussions__empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
  margin: 0;
  color: var(--color-subtle);
}

.home-active-discussions__error p {
  margin: 0;
}
</style>
