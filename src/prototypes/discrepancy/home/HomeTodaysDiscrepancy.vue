<script setup lang="ts">
/**
 * "Today's quest" on Home: one card for the featured article. The whole card
 * opens the article with the two details highlighted and the check card showing.
 * Values come from `../discrepancy.ts`, shared with the Main Page box.
 */
import { onBeforeUnmount, ref } from 'vue'
import { CdxCard } from '@wikimedia/codex'

import { useWikiPrototypeNavigation } from '@/composables/useWikiPrototypeNavigation'

import { fetchThumbnailUrl } from '../../template-app-activity/fetchThumbnail'
import { discrepancy, DISCREPANCY_PATH, DISCREPANCY_QUERY } from '../discrepancy'

const { navigateToWikiPrototype, resolveWikiPrototypeUrl } = useWikiPrototypeNavigation()

const checkQuery = { [DISCREPANCY_QUERY]: '1' }
const url = resolveWikiPrototypeUrl(DISCREPANCY_PATH, discrepancy.article, checkQuery) ?? undefined

/** The article's own lead image, as Home's other cards show. */
const thumbnailUrl = ref<string | null>(null)
const controller = new AbortController()
void fetchThumbnailUrl(discrepancy.article, { signal: controller.signal }).then((src) => {
  thumbnailUrl.value = src
})
onBeforeUnmount(() => controller.abort())

/** Plain clicks stay in the app; modified clicks still open a new tab. */
function onClick(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigateToWikiPrototype(DISCREPANCY_PATH, discrepancy.article, checkQuery)
}
</script>

<template>
  <CdxCard
    class="home-todays-discrepancy"
    :url="url"
    :thumbnail="thumbnailUrl ? { url: thumbnailUrl } : null"
    thumbnail-size="large"
    force-thumbnail
    @click="onClick"
  >
    <template #description>
      In <b class="home-todays-discrepancy__article">{{ discrepancy.article }}</b>, {{ discrepancy.placeA }} says {{ discrepancy.valueA }},
      but {{ discrepancy.placeB }} says {{ discrepancy.valueB }}. Which is right?
    </template>
  </CdxCard>
</template>

<style scoped>
/* No title line: the sentence names the article, so it reads as the card's main text. */
.home-todays-discrepancy :deep(.cdx-card__text__description) {
  margin-top: 0;
  color: var(--color-base);
}

/* The article reads as where the card leads (the whole card is the link). */
.home-todays-discrepancy__article {
  color: var(--color-progressive);
}
</style>
