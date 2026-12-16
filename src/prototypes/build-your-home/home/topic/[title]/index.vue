<script setup lang="ts">
/**
 * A topic tab (`/build-your-home/topic/<Title>`): the Home built around one
 * article picked from the + page's search: a masonry board mixing things to
 * read, edit and look at from across the projects (`../../topicFeed.ts`).
 * Opening the URL directly opens its tab too.
 *
 * Filters sit between the tabs and the board (`TopicFilterBar`): a second row
 * of tabs, and the board is its selected tab's panel. They start empty for
 * each topic.
 */
import { computed, ref, watch } from 'vue'
import { CdxButton, CdxMessage } from '@wikimedia/codex'
import { useRoute } from 'vue-router'

import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import { useConfig } from '@/composables/useConfig'

import HomeChrome from '../../../HomeChrome.vue'
import HomePageHeader from '../../../HomePageHeader.vue'
import TopicFeed from '../../../TopicFeed.vue'
import TopicFilterBar from '../../../TopicFilterBar.vue'
import { NO_FILTERS, filterTopicItems, type TopicFilters } from '../../../topicFilters'
import { topicTitleFromParam } from '../../../homeRoutes'
import { useTopicFeedLoad } from '../../../useTopicFeedLoad'
import { useTopicTabs } from '../../../useTopicTabs'

const { pageTitle } = useConfig()
const route = useRoute()
const { openTopic } = useTopicTabs()

const topic = computed(() =>
  topicTitleFromParam((route.params as { title?: string | string[] }).title),
)

const { items, loading, error } = useTopicFeedLoad(topic)

const filters = ref<TopicFilters>({ ...NO_FILTERS })
const shownItems = computed(() => filterTopicItems(items.value, filters.value))
const filteredOut = computed(() => items.value.length > 0 && shownItems.value.length === 0)

function clearFilters(): void {
  filters.value = { show: [], from: [] }
}

// Opening the URL directly opens its tab too; filters start empty for each topic.
watch(
  topic,
  (title) => {
    if (!title) return
    openTopic(title)
    clearFilters()
  },
  { immediate: true },
)
</script>

<template>
  <HomeChrome>
    <SpecialPageWrapper :title="null" class="home-topic">
      <HomePageHeader :title="pageTitle" />
      <!--
        The filter tabs show at once, the board (skeletons first) as the selected
        tab's panel, so nothing moves when the cards arrive.
      -->
      <TopicFilterBar v-model="filters" :items="items">
        <TopicFeed v-if="loading || error" :items="[]" :loading="loading" :error="error" />
        <CdxMessage v-else-if="filteredOut" class="home-topic__empty">
          Nothing on this board matches these filters.
          <CdxButton
            class="home-topic__clear"
            weight="quiet"
            action="progressive"
            @click="clearFilters"
          >
            Clear filters
          </CdxButton>
        </CdxMessage>
        <TopicFeed v-else :items="shownItems" />
      </TopicFilterBar>
    </SpecialPageWrapper>
  </HomeChrome>
</template>

<style scoped>
/* The filter tabs sit right under the page tabs: no gap between the two rows. */
.home-topic .home-page-header {
  margin-bottom: 0;
}

/* The message's button sits under its line, its text aligned with the message's. */
.home-topic__clear.cdx-button {
  display: flex;
  margin-top: var(--spacing-25);
  margin-inline-start: calc(-1 * var(--spacing-75));
}

/* As the Home (`../../index.vue`): its bottom padding, mobile gutter and Vector column. */
.home-topic {
  padding-bottom: var(--spacing-300);
}

.home-topic[data-skin='mobile'] {
  padding-inline: var(--spacing-100);
}

.home-topic[data-skin='desktop'] {
  max-width: calc(984px + 2 * var(--spacing-150));
}
</style>
