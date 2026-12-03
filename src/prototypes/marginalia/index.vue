<script setup lang="ts">
definePage({
  meta: {
    title: 'Marginalia',
    description: 'Visualizing editing activity inside VE',
    platform: 'web',
  },
})

import { computed } from 'vue'

import ArticleLive from '@/components/article/ArticleLive.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { useWikiPageTitleQuery } from '@/composables/useWikiPageTitleQuery'

import EditHistoryMargin from './EditHistoryMargin.vue'

const DEFAULT_ARTICLE = 'Bruno Munari'

const { titleFromQuery, setWikiPageTitle } = useWikiPageTitleQuery()
const article = computed(() => titleFromQuery.value ?? DEFAULT_ARTICLE)

function onTitleResolved(title: string) {
  if (title?.trim()) setWikiPageTitle(title)
}
</script>

<template>
  <ChromeWrapper>
    <!-- Edit opens the Visual Editor with suggestions off; the edit-history strip takes their column. -->
    <ArticleLive
      editable
      :suggestions="false"
      :article="article"
      @title-resolved="onTitleResolved"
    >
      <template #editor-margin="{ surface }">
        <EditHistoryMargin
          :surface="surface"
          :title="article"
        />
      </template>
    </ArticleLive>
  </ChromeWrapper>
</template>
