<script setup lang="ts">
/**
 * Saved (`/build-your-home/saved`), where the tab bar's Saved tab leads:
 * `Special:ReadingLists` for a newcomer who hasn't saved anything yet — the
 * Saved template's title and empty state, inside this prototype's chrome.
 * From PR 14 (`home-nav` branch, `src/prototypes/home-nav/saved/index.vue`).
 */
import { CdxIcon } from '@wikimedia/codex'
import { cdxIconLock } from '@wikimedia/codex-icons'

import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import SavedPagesEmptyState from '@/prototypes/template-saved-pages/SavedPagesEmptyState.vue'

import HomeChrome from '../HomeChrome.vue'
</script>

<template>
  <HomeChrome>
    <SpecialPageWrapper class="home-saved">
      <template #title>
        <span>Saved</span>
        <CdxIcon class="home-saved__lock" :icon="cdxIconLock" size="small" aria-hidden="true" />
      </template>
      <SavedPagesEmptyState />
    </SpecialPageWrapper>
  </HomeChrome>
</template>

<style scoped>
/* As the Saved template: the lock sits beside the title. */
.home-saved :deep(.special-page-wrapper__title) {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-50, 8px);
}

.home-saved__lock {
  color: var(--color-subtle, #54595d);
}
</style>
