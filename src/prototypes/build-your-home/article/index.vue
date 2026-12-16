<script setup lang="ts">
/**
 * An article in this prototype (`?title=`), as the article template shows it
 * but in Build your Home's chrome, so the tab bar, the username's link to the
 * Home and the search's Explore row stay. Links inside open here too.
 */
import { computed } from 'vue'

import ArticleLive from '@/components/article/ArticleLive.vue'
import { useWikiPageTitleQuery } from '@/composables/useWikiPageTitleQuery'
import { VISUAL_EDITOR_TEMPLATE_PATH } from '@/composables/webTemplatePaths'

import HomeChrome from '../HomeChrome.vue'
import { ARTICLE_PATH, SAVED_PATH } from '../homeRoutes'

const { titleFromQuery, setWikiPageTitle } = useWikiPageTitleQuery()

/** The `?title=` article; a random one when there's none. */
const article = computed(() => titleFromQuery.value)

function onTitleResolved(title: string) {
  if (title?.trim()) setWikiPageTitle(title)
}
</script>

<template>
  <HomeChrome>
    <ArticleLive
      :article="article"
      :edit-route="VISUAL_EDITOR_TEMPLATE_PATH"
      :wiki-link-route="ARTICLE_PATH"
      :saved-pages-route="SAVED_PATH"
      @title-resolved="onTitleResolved"
    />
  </HomeChrome>
</template>
