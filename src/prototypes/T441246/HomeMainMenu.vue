<script setup lang="ts">
/**
 * The ☰ menu, with "Module settings" (the prototype's own control) in it.
 * Minerva: the usual drawer, with the row pinned to its foot (as home-nav's
 * variant picker), closing the drawer before the dialog opens. Vector: a menu
 * under ☰ with the one row.
 */
import { CdxIcon, CdxMenuButton } from '@wikimedia/codex'
import type { MenuButtonItemData, MenuItemValue } from '@wikimedia/codex'
import { cdxIconMenu, cdxIconSettings } from '@wikimedia/codex-icons'

import MinervaChromeMainMenu from '@/components/chrome/MinervaChromeMainMenu.vue'
import { useSkin } from '@/composables/useSkin'

import { showDialog } from './homeDialogs'

const skin = useSkin()

const MENU_ITEMS: MenuButtonItemData[] = [
  { value: 'module-settings', label: 'Module settings', icon: cdxIconSettings },
]

function onVectorSelect(value: MenuItemValue): void {
  if (value === 'module-settings') showDialog('module-settings')
}

function onMinervaClick(event: MouseEvent, close: () => void): void {
  event.preventDefault()
  close()
  showDialog('module-settings')
}
</script>

<template>
  <MinervaChromeMainMenu v-if="skin === 'mobile'">
    <template #prototype-footer="{ close }">
      <li class="minerva-chrome-main-menu__item">
        <a
          class="minerva-chrome-main-menu__anchor"
          href="#"
          role="button"
          aria-haspopup="dialog"
          @click="onMinervaClick($event, close)"
        >
          <CdxIcon class="minerva-chrome-main-menu__icon" :icon="cdxIconSettings" />
          <span class="minerva-chrome-main-menu__label">Module settings</span>
        </a>
      </li>
    </template>
  </MinervaChromeMainMenu>

  <!-- A fresh `selected` each time: picking the row again must still open the dialog. -->
  <CdxMenuButton
    v-else
    class="home-main-menu"
    :selected="null"
    :menu-items="MENU_ITEMS"
    aria-label="Main menu"
    @update:selected="onVectorSelect"
  >
    <CdxIcon :icon="cdxIconMenu" />
  </CdxMenuButton>
</template>

<style scoped>
/* Vector: ☰ where the header's mock icon stands, its menu opening under it. */
.home-main-menu {
  flex-shrink: 0;
}
</style>
