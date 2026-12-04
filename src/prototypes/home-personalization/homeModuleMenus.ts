/**
 * The modules' "…" menus (`HomeModuleMenu`), shared by the Home and the modules'
 * own pages. "Personalization" and "Types of edits" open their dialogs; the
 * other picks don't lead anywhere yet. Mentor's menu changes with its
 * state, so it lives with the module (`index.vue`).
 */
import { cdxIconConfigure, cdxIconLevelOne } from '@wikimedia/codex-icons'

import { selectedEditTypeCount } from './useEditTypes'
import { isPersonalizationOn } from './usePersonalization'

/**
 * Every module's "Personalization" item, with "On" / "Off" for the dialog's
 * saved settings. A getter, so the menu reads the current state each time it
 * renders and updates after Save.
 */
const PERSONALIZATION_ITEM = {
  value: 'personalization',
  label: 'Home personalization',
  icon: cdxIconConfigure,
  get description(): string {
    return isPersonalizationOn.value ? 'On' : 'Off'
  },
}

/** Suggested edits' "Types of edits" item, with how many types are selected (as Personalization's). */
const EDIT_TYPES_ITEM = {
  value: 'edit-types',
  label: 'Types of edits',
  icon: cdxIconLevelOne,
  get description(): string {
    return `${selectedEditTypeCount.value} selected`
  },
}

export const SUGGESTED_EDITS_MENU = {
  items: [PERSONALIZATION_ITEM, EDIT_TYPES_ITEM],
  footer: { value: 'about', label: 'About suggested edits' },
}

export const DAILY_READS_MENU = {
  items: [PERSONALIZATION_ITEM],
  footer: { value: 'about', label: 'About daily reads' },
}

export const REVIEW_CHANGES_MENU = {
  items: [PERSONALIZATION_ITEM],
  footer: { value: 'about', label: 'About review changes' },
}
