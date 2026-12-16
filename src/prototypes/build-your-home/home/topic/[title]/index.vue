<script setup lang="ts">
/**
 * A topic tab (`/build-your-home/topic/<Title>`): the Home built around one
 * article picked from the + page's search: a masonry board mixing things to
 * read, edit and look at from across the projects (`../../topicFeed.ts`).
 * Opening the URL directly opens its tab too.
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import { useConfig } from '@/composables/useConfig'

import HomeChrome from '../../../HomeChrome.vue'
import HomePageHeader from '../../../HomePageHeader.vue'
import TopicFeed from '../../../TopicFeed.vue'
import { loadTopicFeed, type TopicItem } from '../../../topicFeed'
import { topicTitleFromParam } from '../../../homeRoutes'
import { useTopicTabs } from '../../../useTopicTabs'

const { pageTitle } = useConfig()
const route = useRoute()
const { openTopic } = useTopicTabs()

const topic = computed(() =>
  topicTitleFromParam((route.params as { title?: string | string[] }).title),
)

const items = ref<TopicItem[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

watch(
  topic,
  async (title) => {
    if (!title) return
    openTopic(title)
    loading.value = true
    error.value = null
    items.value = []
    const feed = loadTopicFeed(title)
    // Changes and discussions arrive later, below the cards already shown.
    feed.full
      .then((all) => {
        if (title === topic.value) items.value = all
      })
      .catch(() => {})
    try {
      const loaded = await feed.first
      if (title !== topic.value) return
      // `full` lands first for a topic already loaded: keep it.
      if (!items.value.length) items.value = loaded
    } catch {
      if (title !== topic.value) return
      items.value = []
      error.value = `Couldn’t load anything about ${title}. Try again later.`
    } finally {
      if (title === topic.value) loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <HomeChrome>
    <SpecialPageWrapper :title="null" class="home-topic">
      <HomePageHeader :title="pageTitle" />
      <TopicFeed :items="items" :loading="loading" :error="error" />
    </SpecialPageWrapper>
  </HomeChrome>
</template>

<style scoped>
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
