import { ref } from 'vue'

/** The Home's dialogs, opened from menus, messages and filter rows alike. */
export type HomeDialog =
  | 'personalization'
  | 'edit-types'
  | 'discussion-types'
  | 'module-settings'

/**
 * The open dialog, if any. Module-level, so anything on the page can open one,
 * and the page (the Home or a module's own page) draws them all once
 * (`HomeDialogs.vue`).
 */
export const openDialog = ref<HomeDialog | null>(null)

export function showDialog(dialog: HomeDialog): void {
  openDialog.value = dialog
}
