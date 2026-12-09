<script setup lang="ts">
definePage({
  meta: {
    title: 'Discrepancy',
    platform: 'web',
  },
})

import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import ArticleLive from '@/components/article/ArticleLive.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { preservedQueryFromLocationQuery } from '@/appearance/url-query'
import { useWikiPageTitleQuery } from '@/composables/useWikiPageTitleQuery'
import { WIKIPEDIA_MAIN_PAGE_TITLE } from '@/composables/useWordmarkMainPageLink'
import { SAVED_PAGES_TEMPLATE_PATH } from '@/composables/webTemplatePaths'

const PROTOTYPE_PATH = '/discrepancy'
const EDIT_PATH = '/discrepancy/edit'
/**
 * Today's discrepancy. Swap these to feature another article; the rest of the
 * box copy stays the same. Write each place as a whole phrase ("the infobox").
 */
const discrepancy = {
  article: 'George V station',
  fact: 'opening date',
  placeA: 'The "History" section',
  valueA: '13 August 1900',
  placeB: 'the infobox',
  valueB: '1 August 1900',
  /** Heading id of the section listing the article's sources (`References`, `Notes`, …). */
  sourcesSection: 'References',
}

/** Underscored page name, as it appears in wiki URLs. */
const pageName = computed(() => discrepancy.article.trim().replace(/ /g, '_'))

/** Live Wikipedia history (ProtoWiki has no history page). */
const historyUrl = computed(
  () =>
    `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(pageName.value)}&action=history`,
)

/**
 * The Wikipedia list on the article's Wikidata item — every language edition of it.
 * Special:ItemByTitle redirects to the item; browsers keep the `#` across the redirect.
 */
const otherLanguagesUrl = computed(
  () =>
    `https://www.wikidata.org/wiki/Special:ItemByTitle/enwiki/${encodeURIComponent(pageName.value)}#sitelinks-wikipedia`,
)

const DISCREPANCY_SLOT_ID = 'mp-discrepancy-slot'

const route = useRoute()
const { titleFromQuery } = useWikiPageTitleQuery()

/** Main Page on load; `?title=` (set by in-article links) opens that article instead. */
const article = computed(() => titleFromQuery.value ?? WIKIPEDIA_MAIN_PAGE_TITLE)

/** Same `?title=` URL the page's own wikilinks are rewritten to. */
function wikiLink(title: string, options: { path?: string; section?: string } = {}) {
  return {
    path: options.path ?? PROTOTYPE_PATH,
    query: { ...preservedQueryFromLocationQuery(route.query), title },
    hash: options.section ? `#${options.section}` : '',
  }
}

const sourcesLink = computed(() =>
  wikiLink(discrepancy.article, { section: discrepancy.sourcesSection }),
)
const editLink = computed(() => wikiLink(discrepancy.article, { path: EDIT_PATH }))

/** The router doesn't scroll to `#section`, and the article loads after navigation. */
function scrollToSection(root: HTMLElement) {
  const id = decodeURIComponent(route.hash.slice(1))
  if (!id) return
  root.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView()
}

/** Empty element placed just above "In the news"; the section is teleported into it. */
const discrepancySlot = ref<HTMLElement | null>(null)

function onParserReady(root: HTMLElement) {
  scrollToSection(root)
  const inTheNewsHeading = root.querySelector('#mp-itn-h2')
  if (!inTheNewsHeading) {
    discrepancySlot.value = null
    return
  }
  let slot = root.querySelector<HTMLElement>(`#${DISCREPANCY_SLOT_ID}`)
  if (!slot) {
    slot = document.createElement('div')
    slot.id = DISCREPANCY_SLOT_ID
    // Let the heading and box sit in the column like the Main Page's own sections.
    slot.style.display = 'contents'
    inTheNewsHeading.before(slot)
  }
  discrepancySlot.value = slot
}
</script>

<template>
  <ChromeWrapper :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH">
    <ArticleLive
      :article="article"
      :edit-route="EDIT_PATH"
      :wiki-link-route="PROTOTYPE_PATH"
      :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH"
      @parser-ready="onParserReady"
    />

    <!-- Mirrors the Main Page's own section markup: `h2.mp-h2` + `div.mp-contains-float`. -->
    <Teleport v-if="discrepancySlot" :to="discrepancySlot">
      <h2 id="mp-discrepancy-h2" class="mp-h2">Today's discrepancy</h2>
      <div id="mp-discrepancy" class="mp-contains-float">
        <p>
          <b><RouterLink :to="wikiLink(discrepancy.article)">{{ discrepancy.article }}</RouterLink></b>
          gives two answers for its {{ discrepancy.fact }}. {{ discrepancy.placeA }} says
          {{ discrepancy.valueA }}, but {{ discrepancy.placeB }} says {{ discrepancy.valueB }}.
          Which is right?
        </p>
        <p><b>Places to start:</b></p>
        <ul>
          <li>
            The
            <RouterLink :to="sourcesLink">sources</RouterLink>
            cited in the article
          </li>
          <li>
            Earlier versions in the
            <a :href="historyUrl" target="_blank" rel="noopener">article's history</a>
          </li>
          <li>
            The same article in
            <a :href="otherLanguagesUrl" target="_blank" rel="noopener">other languages</a>
          </li>
        </ul>
        <p>
          Found the answer?
          <RouterLink :to="editLink">Correct the article</RouterLink>
          and explain what you found in your edit summary. Not sure? Share what you found on the
          <RouterLink :to="wikiLink(`Talk:${discrepancy.article}`)">talk page</RouterLink>.
        </p>
      </div>
    </Teleport>
  </ChromeWrapper>
</template>
