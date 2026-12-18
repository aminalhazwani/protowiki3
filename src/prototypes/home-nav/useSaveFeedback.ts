import { ref } from 'vue'

/**
 * The article bookmark's feedback, echoing production Minerva, in the
 * Production and tab bar variants:
 *
 * - **added** sheet — saving an article confirms it. After the reader closes
 *   it, the first time only, a cue shows where saved pages live: a "Saved" tip
 *   on the user menu (Production) or on the tab bar's Saved button ("Home in
 *   tab bar"), or a flash of that button's icon ("Home in tab bar 2").
 * - **manage** sheet — pressing the bookmark on a saved article doesn't unsave
 *   it at once: the sheet offers Unsave (and Create collection).
 * - **removed** toast — after Unsave.
 *
 * `NavChrome` feeds bookmark presses in; `NavSaveSheets` draws the sheets and
 * toast; `NavUserMenu` (Production) or `NavTabBar` plays the cue (`cue`).
 *
 * Module state, so it outlives page changes; a reload starts over (the cue
 * plays again), which keeps the flow easy to demo.
 */

export type SaveSheet =
  | { mode: 'added'; title: string }
  | { mode: 'manage'; title: string; unsave: () => void }

/** The open sheet; `null` when it's closed. */
const sheet = ref<SaveSheet | null>(null)

/** The article just unsaved, for the removed toast; `null` when it's gone. */
const removedTitle = ref<string | null>(null)

/** Goes up each time the first-save cue should play; whoever draws it watches. */
const cue = ref(0)

/** The "Saved" tip, wherever this variant points it. */
const tipOpen = ref(false)

/** Has the cue played yet (this page load)? */
let cuePlayed = false

export function useSaveFeedback() {
  /** An article was just saved: confirm it. */
  function onSaved(title: string): void {
    tipOpen.value = false
    removedTitle.value = null
    sheet.value = { mode: 'added', title }
  }

  /** The bookmark was pressed on a saved article: offer to unsave it. */
  function onUnsaveRequest(title: string, unsave: () => void): void {
    tipOpen.value = false
    removedTitle.value = null
    sheet.value = { mode: 'manage', title, unsave }
  }

  /**
   * Close the sheet. With `followUp`, closing the **added** sheet plays the
   * cue — the first time only.
   */
  function closeSheet(followUp: boolean): void {
    const closed = sheet.value
    sheet.value = null
    if (!followUp || closed?.mode !== 'added' || cuePlayed) return
    cuePlayed = true
    cue.value++
  }

  /** Unsave from the manage sheet, close it, and say so. */
  function unsave(): void {
    const closing = sheet.value
    if (closing?.mode !== 'manage') return
    closing.unsave()
    closeSheet(false)
    removedTitle.value = closing.title
  }

  /** A new page: nothing carries over. */
  function reset(): void {
    closeSheet(false)
    removedTitle.value = null
    tipOpen.value = false
  }

  return {
    sheet,
    removedTitle,
    cue,
    tipOpen,
    onSaved,
    onUnsaveRequest,
    closeSheet,
    unsave,
    reset,
  }
}
