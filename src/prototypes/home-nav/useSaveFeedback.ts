import { ref } from 'vue'

/**
 * The bookmark's bottom sheets in the tab bar variants, echoing production
 * Minerva:
 *
 * - **added** — saving an article confirms it; after the reader closes the
 *   sheet, the first time only, a "Saved" tip points at the tab bar's Saved
 *   button ("Home in tab bar 2" flashes that button's icon instead, also the
 *   first time only).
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

/** Has the tip (or flash) been shown yet (this page load)? */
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

  /** Close the sheet; returns the one that closed, if any. */
  function closeSheet(): SaveSheet | null {
    const closed = sheet.value
    sheet.value = null
    return closed
  }

  /** May the tip (or flash) show? Only the first time (this page load) — asking uses it up. */
  function takeFirstTip(): boolean {
    if (tipShown) return false
    tipShown = true
    return true
  }

  return { sheet, tipOpen, onSaved, onUnsaveRequest, closeSheet, takeFirstTip }
}
