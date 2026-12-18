import { ref } from 'vue'

/**
 * The bookmark's bottom sheets in the "Home in tab bar" variant, echoing
 * production Minerva:
 *
 * - **added** — saving an article confirms it; after the reader closes the
 *   sheet, the first time only, a "Saved" tip points at the tab bar's Saved
 *   button.
 * - **manage** — pressing the bookmark on a saved article doesn't unsave it
 *   at once: the sheet offers Unsave (and Create collection).
 *
 * `NavChrome` feeds bookmark presses in; `NavTabBar` renders the sheet and tip.
 *
 * Module state, so it outlives page changes; a reload starts over (the tip
 * shows again), which keeps the flow easy to demo.
 */

export type SaveSheet =
  | { mode: 'added'; title: string }
  | { mode: 'manage'; title: string; unsave: () => void }

/** The open sheet; `null` when it's closed. */
const sheet = ref<SaveSheet | null>(null)

/** The "Saved" tip pointing at the tab bar's Saved button. */
const tipOpen = ref(false)

/** Has the tip been shown yet (this page load)? */
let tipShown = false

export function useSaveFeedback() {
  /** An article was just saved: confirm it. */
  function onSaved(title: string): void {
    tipOpen.value = false
    sheet.value = { mode: 'added', title }
  }

  /** The bookmark was pressed on a saved article: offer to unsave it. */
  function onUnsaveRequest(title: string, unsave: () => void): void {
    tipOpen.value = false
    sheet.value = { mode: 'manage', title, unsave }
  }

  /**
   * The sheet closed. Returns whether to show the tip next: only after an
   * **added** sheet, with `showTip`, the first time — once the tab bar is back
   * in view (the caller waits for it).
   */
  function closeSheet(showTip: boolean): boolean {
    const closed = sheet.value
    if (closed === null) return false
    sheet.value = null
    if (closed.mode !== 'added' || !showTip || tipShown) return false
    tipShown = true
    return true
  }

  return { sheet, tipOpen, onSaved, onUnsaveRequest, closeSheet }
}
