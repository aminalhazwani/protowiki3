<script setup lang="ts">
/**
 * Today (`/build-your-home/today`, the + tab): where people build a
 * just-in-time Home from what they're interested in today. A placeholder for
 * now, after Figma `T419358-Home` (node 2526:34039): the question over an
 * article search, then the modules the page will hold, drawn as empty cards.
 *
 * The search is the shipped `Search` (Codex TypeaheadSearch over Wikipedia's
 * opensearch), so it suggests articles. A pick, or Enter on a suggestion,
 * previews that topic's board in a dialog (`TopicPreviewDialog`). Its one
 * action, "Pin to Home", opens a topic tab for the article (between For You
 * and +) and goes to it; closing it any other way pins nothing.
 */
import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconEllipsis } from '@wikimedia/codex-icons'

import Search from '@/components/Search.vue'
import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import type { SearchSubmitPayload } from '@/components/Search.vue'
import { useConfig } from '@/composables/useConfig'

import HomeChrome from '../../HomeChrome.vue'
import HomePageHeader from '../../HomePageHeader.vue'
import HomeSectionFrame from '../../HomeSectionFrame.vue'
import TopicPreviewDialog from '../../TopicPreviewDialog.vue'
import { topicPath } from '../../homeRoutes'
import { useTopicTabs } from '../../useTopicTabs'

const { pageTitle } = useConfig()
const route = useRoute()
const router = useRouter()
const { openTopic } = useTopicTabs()

/** The topic being previewed; kept after closing, so the dialog fades out whole. */
const previewTopic = ref<string | null>(null)
const previewOpen = ref(false)

function previewTopicFeed(title: string | undefined): void {
  const trimmed = title?.trim()
  if (!trimmed) return
  previewTopic.value = trimmed
  previewOpen.value = true
}

function onSubmit({ title }: SearchSubmitPayload): void {
  previewTopicFeed(title)
}

/** Dismissed with nothing pinned: back to the search, where the preview came from. */
let pinned = false
watch(previewOpen, async (isOpen) => {
  if (isOpen) {
    pinned = false
    return
  }
  if (pinned) return
  await nextTick()
  document.querySelector<HTMLInputElement>('#home-today-search input')?.focus()
})

function openTopicTab(title: string): void {
  pinned = true
  openTopic(title)
  void router.push({ path: topicPath(title), query: route.query })
}

/** The placeholder modules, and how many empty cards each shows. */
const MODULES = [
  { id: 'continue', title: 'Continue', cards: 1 },
  { id: 'based-on-activity', title: 'Based on your activity', cards: 3 },
]
</script>

<template>
  <HomeChrome>
    <SpecialPageWrapper :title="null" class="home-today">
      <HomePageHeader :title="pageTitle" />

      <div class="home-today__body">
        <div class="home-today__ask">
          <h2 class="home-today__question">What you’re into, today?</h2>
          <Search
            id="home-today-search"
            placeholder="Search articles"
            @select="previewTopicFeed"
            @submit="onSubmit"
          />
        </div>

        <TopicPreviewDialog v-model:open="previewOpen" :topic="previewTopic" @pin="openTopicTab" />

        <HomeSectionFrame v-for="module in MODULES" :id="module.id" :key="module.id" :title="module.title">
          <template #actions>
            <CdxButton weight="quiet" aria-label="Module actions">
              <CdxIcon :icon="cdxIconEllipsis" />
            </CdxButton>
          </template>
          <div class="home-today__cards">
            <div v-for="n in module.cards" :key="n" class="home-today__card" aria-hidden="true" />
          </div>
        </HomeSectionFrame>
      </div>
    </SpecialPageWrapper>
  </HomeChrome>
</template>

<style scoped>
/* As the Home (`../index.vue`): its bottom padding, mobile gutter and Vector column. */
.home-today {
  padding-bottom: var(--spacing-300);
}

.home-today[data-skin='mobile'] {
  padding-inline: var(--spacing-100);
}

.home-today[data-skin='desktop'] {
  max-width: calc(984px + 2 * var(--spacing-150));
}

/*
 * Figma: 24px between the ask and each module, 24px under the tabs (16px header
 * margin + 8px). Capped and centred under the full-width tabs, so the search and
 * cards don't stretch across Vector's whole column.
 */
.home-today__body {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-150);
  max-width: var(--size-4000);
  margin-inline: auto;
  padding-top: var(--spacing-50);
}

.home-today__ask {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-50);
}

/* Codex Heading 3. */
.home-today__question {
  margin: 0;
  font-family: var(--font-family-base);
  font-size: var(--font-size-x-large);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-x-large);
  color: var(--color-base);
  text-align: center;
}

.home-today__cards {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-50);
}

/*
 * An empty card, the size of the Home's article cards: a 96px thumbnail inside
 * 12px padding and a 1px border.
 */
.home-today__card {
  height: calc(96px + 2 * var(--spacing-75) + 2px);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-base);
}
</style>
