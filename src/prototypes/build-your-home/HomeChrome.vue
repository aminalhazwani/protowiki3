<script setup lang="ts">
/**
 * This prototype's chrome: `ChromeWrapper`, plus Minerva's bottom tab bar
 * (`HomeTabBar`) on mobile. The tab bar holds Search, so Minerva's header
 * drops its own search button. Vector is `ChromeWrapper` as it is.
 *
 * Mobile search gets one more row under its results: "Explore <query> on
 * Home", which opens a topic tab for the query (its first suggestion, when
 * there is one) and goes to it.
 *
 * The prototype is its own small wiki: the wordmark goes to its Main Page,
 * the (Vector) username to the Home, as Growth's Homepage does in production,
 * and a search pick opens the article here rather than in the article template.
 */
import { computed, useSlots } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { cdxIconHome } from '@wikimedia/codex-icons'

import ChromeFooter from '@/components/chrome/ChromeFooter.vue'
import ChromeHeader from '@/components/chrome/ChromeHeader.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { MINERVA_DEFAULT_RIGHT } from '@/components/chrome/minervaHeaderDefaults'
import { provideChromeSearchHandlers } from '@/composables/useChromeSearch'
import { provideChromeUserLink } from '@/composables/useChromeUserLink'
import { provideWordmarkMainPagePath } from '@/composables/useWordmarkMainPageLink'
import { useWikiPrototypeNavigation } from '@/composables/useWikiPrototypeNavigation'
import { useConfig } from '@/composables/useConfig'
import { globalSkin } from '@/theme'

import HomeTabBar from './HomeTabBar.vue'
import { ARTICLE_PATH, HOME_PATH, MAIN_PAGE_PATH, topicPath } from './homeRoutes'
import { useTopicTabs } from './useTopicTabs'

const props = withDefaults(
  defineProps<{
    /** Footer "last edited" notice, as `ChromeWrapper`'s. */
    lastEditedNotice?: boolean
    /** When `false`, no `ChromeFooter` (the tab bar still shows on mobile). */
    showFooter?: boolean
  }>(),
  { lastEditedNotice: false, showFooter: true },
)

const slots = useSlots()
const { displayName } = useConfig()

const route = useRoute()
const router = useRouter()
const { openTopic } = useTopicTabs()

provideWordmarkMainPagePath(MAIN_PAGE_PATH)
provideChromeUserLink(HOME_PATH)

const { navigateToWikiPrototype } = useWikiPrototypeNavigation()

function openArticle(title: string | undefined): void {
  if (title?.trim()) navigateToWikiPrototype(ARTICLE_PATH, title)
}

// A pick or Enter opens the article in this prototype; plus the Explore row.
provideChromeSearchHandlers({
  onSelect: openArticle,
  onSubmit: ({ title }) => openArticle(title),
  actions: [
    {
      key: 'explore-on-home',
      icon: cdxIconHome,
      prefix: 'Explore',
      suffix: 'on Home',
      onSelect(query, topTitle) {
        const topic = topTitle ?? query
        openTopic(topic)
        void router.push({ path: topicPath(topic), query: route.query })
      },
    },
  ],
})

const isMobile = computed(() => globalSkin.value === 'mobile')

/* Minerva's right-hand items without Search, which is in the tab bar. */
const MINERVA_RIGHT = MINERVA_DEFAULT_RIGHT.filter(
  (item) => !('icon' in item && item.icon === 'search'),
)
</script>

<template>
  <ChromeWrapper :last-edited-notice="props.lastEditedNotice" :show-footer="props.showFooter">
    <!-- A page's own header (a module's back bar) wins; on Minerva, the default bar minus its search; on Vector, ChromeWrapper's own. -->
    <template v-if="slots.header || isMobile" #header>
      <slot v-if="slots.header" name="header" />
      <ChromeHeader v-else :username="displayName" :right="MINERVA_RIGHT" />
    </template>

    <slot />

    <!-- PROTOWIKI+ ChromeWrapper has no slot after its footer, so the footer is rebuilt here. -->
    <template #footer>
      <ChromeFooter
        v-if="props.showFooter"
        :last-edited-notice="props.lastEditedNotice"
        :username="displayName"
      />
      <HomeTabBar v-if="isMobile" />
    </template>
  </ChromeWrapper>
</template>
