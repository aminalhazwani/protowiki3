<script setup lang="ts">
/**
 * Every Home dialog, drawn once per page (the Home, a module's own page) and
 * opened from anywhere through `showDialog` (`homeDialogs.ts`): menus,
 * messages, filter rows, ☰.
 */
import { computed } from 'vue'

import DiscussionTypesDialog from './DiscussionTypesDialog.vue'
import EditTypesDialog from './EditTypesDialog.vue'
import HomeModuleSettingsDialog from './HomeModuleSettingsDialog.vue'
import PersonalizationDialog from './PersonalizationDialog.vue'
import { openDialog, type HomeDialog } from './homeDialogs'

/** One dialog's `v-model:open`, on the shared state. */
function dialogModel(dialog: HomeDialog) {
  return computed({
    get: () => openDialog.value === dialog,
    set: (isOpen: boolean) => {
      if (isOpen) openDialog.value = dialog
      else if (openDialog.value === dialog) openDialog.value = null
    },
  })
}

const personalization = dialogModel('personalization')
const editTypes = dialogModel('edit-types')
const discussionTypes = dialogModel('discussion-types')
const moduleSettings = dialogModel('module-settings')
</script>

<template>
  <PersonalizationDialog v-model:open="personalization" />
  <EditTypesDialog v-model:open="editTypes" />
  <DiscussionTypesDialog v-model:open="discussionTypes" />
  <HomeModuleSettingsDialog v-model:open="moduleSettings" />
</template>
