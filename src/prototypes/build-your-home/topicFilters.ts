/**
 * Filters for a topic board: what to show (by what you'd do with it; the
 * board's second row of tabs, one at a time) and where it's from (the project;
 * the Filters dialog). An empty selection means everything; a card shows when
 * it passes both.
 */

import type { TopicItem, TopicItemKind } from './topicFeed'

export interface FilterOption {
  value: string
  label: string
  kinds: readonly TopicItemKind[]
}

/** What you'd do with a card. */
export const SHOW_OPTIONS: readonly FilterOption[] = [
  { value: 'read', label: 'Read', kinds: ['read', 'quote', 'text', 'recipe'] },
  { value: 'images', label: 'Images', kinds: ['image'] },
  { value: 'edit', label: 'Edit', kinds: ['edit'] },
  { value: 'review', label: 'Review', kinds: ['change'] },
  { value: 'discuss', label: 'Discuss', kinds: ['discussion'] },
]

/** The project a card comes from. */
export const FROM_OPTIONS: readonly FilterOption[] = [
  { value: 'wikipedia', label: 'Wikipedia', kinds: ['read', 'edit', 'change', 'discussion'] },
  { value: 'commons', label: 'Wikimedia Commons', kinds: ['image'] },
  { value: 'wikiquote', label: 'Wikiquote', kinds: ['quote'] },
  { value: 'wikisource', label: 'Wikisource', kinds: ['text'] },
  { value: 'wikibooks', label: 'Wikibooks Cookbook', kinds: ['recipe'] },
]

export interface TopicFilters {
  show: string[]
  from: string[]
}

export const NO_FILTERS: TopicFilters = { show: [], from: [] }

/** How many filters are on (the filter button's count). */
export function activeFilterCount(filters: TopicFilters): number {
  return filters.show.length + filters.from.length
}

function passes(item: TopicItem, picked: string[], options: readonly FilterOption[]): boolean {
  if (!picked.length) return true
  return options.some((option) => picked.includes(option.value) && option.kinds.includes(item.kind))
}

export function filterTopicItems(items: readonly TopicItem[], filters: TopicFilters): TopicItem[] {
  return items.filter(
    (item) => passes(item, filters.show, SHOW_OPTIONS) && passes(item, filters.from, FROM_OPTIONS),
  )
}

/** Only the options this board has cards for: a filter that can't match isn't offered. */
export function optionsFor(
  items: readonly TopicItem[],
  options: readonly FilterOption[],
): FilterOption[] {
  const kinds = new Set(items.map((item) => item.kind))
  return options.filter((option) => option.kinds.some((kind) => kinds.has(kind)))
}
