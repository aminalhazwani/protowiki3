/**
 * The filter rows' state: which button each row has selected, which kinds of
 * discussions the reader picked, and the discussions they subscribed to.
 * Module-level, so the Home and a module's own page share it; not stored, so a
 * reload starts over. (The types of edits are `useEditTypes`'s.)
 */
import { computed, reactive, ref } from 'vue'

import type { DiscussionCard } from './loadActiveDiscussions'
import { DEFAULT_DISCUSSION_TYPES } from './discussionTypes'

/** All: everything. Filtered: what the dialog picked. Subscribed: the bell's threads. */
export type FilterMode = 'all' | 'filtered' | 'subscribed'

/* The design's example state: Suggested edits starts on the picked types. */
export const suggestedEditsMode = ref<FilterMode>('filtered')
export const discussionsMode = ref<FilterMode>('all')

/** Kinds of discussions picked in the Active discussions dialog. */
export const discussionTypes = ref<string[]>([...DEFAULT_DISCUSSION_TYPES])

/** Subscribed threads by card key, as they were when subscribed (so the bell lists them whatever's loaded). */
const subscriptions = reactive(new Map<string, DiscussionCard>())

export const subscribedCards = computed(() => [...subscriptions.values()])

export function isSubscribed(key: string): boolean {
  return subscriptions.has(key)
}

export function toggleSubscription(card: DiscussionCard): void {
  if (subscriptions.has(card.key)) subscriptions.delete(card.key)
  else subscriptions.set(card.key, card)
  // The bell goes once nothing's subscribed, so its list can't stay selected.
  if (!subscriptions.size && discussionsMode.value === 'subscribed') discussionsMode.value = 'all'
}
