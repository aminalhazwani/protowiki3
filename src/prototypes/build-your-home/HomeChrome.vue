<script setup lang="ts">
/**
 * This prototype's chrome: `ChromeWrapper`, plus Minerva's bottom tab bar
 * (`HomeTabBar`) on mobile. The tab bar holds Search, so Minerva's header
 * drops its own search button. Vector is `ChromeWrapper` as it is.
 */
import { computed, useSlots } from 'vue'

import ChromeFooter from '@/components/chrome/ChromeFooter.vue'
import ChromeHeader from '@/components/chrome/ChromeHeader.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { MINERVA_DEFAULT_RIGHT } from '@/components/chrome/minervaHeaderDefaults'
import { useConfig } from '@/composables/useConfig'
import { globalSkin } from '@/theme'

import HomeTabBar from './HomeTabBar.vue'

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
