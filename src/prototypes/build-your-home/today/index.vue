<script setup lang="ts">
/**
 * Today (`/build-your-home/today`): the Home's second tab, where people build
 * a just-in-time Home from what they're interested in today. The Home's title
 * and tabs, over an empty page for now.
 */
import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import { useConfig } from '@/composables/useConfig'

import HomeChrome from '../HomeChrome.vue'
import HomePageHeader from '../HomePageHeader.vue'

const { pageTitle } = useConfig()
</script>

<template>
  <HomeChrome>
    <SpecialPageWrapper :title="null" class="home-today">
      <HomePageHeader :title="pageTitle" />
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
</style>
