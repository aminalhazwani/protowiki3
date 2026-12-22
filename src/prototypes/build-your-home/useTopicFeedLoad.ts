/**
 * Loads a topic's feed for `TopicFeed`: the items, whether the first cards are
 * still on their way, and the error to show if nothing came. Shared by the topic
 * tab (`home/topic/[title]`) and Today's preview dialog, so both show the same
 * board. `loadTopicFeed` caches per topic, so a previewed topic's tab opens at once.
 */
import { ref, watch, type Ref } from 'vue'

import { loadTopicFeed, type TopicItem } from './topicFeed'

export function useTopicFeedLoad(topic: Readonly<Ref<string | null | undefined>>) {
  const items = ref<TopicItem[]>([])
  const loading = ref(true)
  const error = ref<string | null>(null)

  watch(
    topic,
    async (title) => {
      if (!title) return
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

  return { items, loading, error }
}
