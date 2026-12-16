<script setup lang="ts">
/**
 * Build your Home starts where a reader would: Wikipedia's Main Page, in this
 * prototype's chrome. Its links open articles here (`./article`), the Vector
 * username and Minerva's tab bar lead to the Home (`./home`).
 */
definePage({
  meta: {
    title: 'Build your Home',
    platform: 'web',
  },
})

import ArticleLive from '@/components/article/ArticleLive.vue'
import { WIKIPEDIA_MAIN_PAGE_TITLE } from '@/composables/useWordmarkMainPageLink'
import { VISUAL_EDITOR_TEMPLATE_PATH } from '@/composables/webTemplatePaths'

import HomeChrome from './HomeChrome.vue'
import { ARTICLE_PATH, SAVED_PATH } from './homeRoutes'
</script>

<template>
  <HomeChrome>
    <!-- ArticleWrapper detects "Main Page" and applies production's Main Page header. -->
    <ArticleLive
      :article="WIKIPEDIA_MAIN_PAGE_TITLE"
      :edit-route="VISUAL_EDITOR_TEMPLATE_PATH"
      :wiki-link-route="ARTICLE_PATH"
      :saved-pages-route="SAVED_PATH"
    />
  </HomeChrome>
</template>
