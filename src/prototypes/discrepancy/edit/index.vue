<script setup lang="ts">
/**
 * Visual Editor for the Discrepancy prototype — a trimmed copy of
 * `template-visual-editor/` whose Read tab and wikilinks return to `/discrepancy`.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import ArticleLive from '@/components/article/ArticleLive.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { useWikiPageTitleQuery } from '@/composables/useWikiPageTitleQuery'
import { SAVED_PAGES_TEMPLATE_PATH } from '@/composables/webTemplatePaths'
import { suggestionSettings } from '@/components/visual-editor/settings'
import { globalSkin } from '@/theme'

import { useDiscrepancyUserPage } from '../useDiscrepancyUserPage'

const PROTOTYPE_PATH = '/discrepancy'

// The header's username opens this prototype's Home.
useDiscrepancyUserPage()

const { titleFromQuery, setWikiPageTitle } = useWikiPageTitleQuery()

const isMobile = computed(() => globalSkin.value === 'mobile')

/**
 * Open with Suggestion Mode switched off.
 * - Desktop: start the lightbulb toggle off; people can still turn it on.
 * - Mobile: the editor always opens with suggestions showing, so switch the whole
 *   mode off there (no lightbulb, no Edit Check).
 * These are shared, saved settings, so put the reader's own values back on leave.
 */
const savedSuggestionToggle = suggestionSettings.rememberedToggle
const savedSuggestionsEnabled = suggestionSettings.enabled
suggestionSettings.rememberedToggle = false
watch(
  isMobile,
  (mobile) => {
    suggestionSettings.enabled = mobile ? false : savedSuggestionsEnabled
  },
  { immediate: true },
)
function restoreSuggestionSettings() {
  suggestionSettings.rememberedToggle = savedSuggestionToggle
  suggestionSettings.enabled = savedSuggestionsEnabled
}
// A reload or closed tab skips unmount; `pagehide` still lets the settings save.
window.addEventListener('pagehide', restoreSuggestionSettings)
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', restoreSuggestionSettings)
  restoreSuggestionSettings()
})

const editing = ref(false)

const article = computed(() => titleFromQuery.value)

function onTitleResolved(title: string) {
  if (title?.trim()) setWikiPageTitle(title)
}
</script>

<template>
  <ChromeWrapper
    :show-footer="!(isMobile && editing)"
    :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH"
  >
    <template v-if="isMobile && editing" #header><span /></template>

    <ArticleLive
      v-model:editing="editing"
      editable
      start-in-edit-mode
      :read-route="PROTOTYPE_PATH"
      :wiki-link-route="PROTOTYPE_PATH"
      :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH"
      :article="article"
      @title-resolved="onTitleResolved"
    />
  </ChromeWrapper>
</template>
