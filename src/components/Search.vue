<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CdxTypeaheadSearch,
  type SearchResult,
  type SearchResultClickEvent,
} from '@wikimedia/codex'
import type { Icon } from '@wikimedia/codex-icons'

import type { ChromeSearchAction } from '@/composables/useChromeSearch'
import { wikimediaApiFetchHeaders, wikiHostFromLang } from '@/config'
import type { Skin, Theme } from '@/theme'

/** Payload for the `submit` event (Enter / search button without a row pick). */
export interface SearchSubmitPayload {
  query: string
  /** First typeahead suggestion when results exist for the current fetch query. */
  title?: string
}

interface Props {
  /** Wiki host for opensearch (no protocol). Defaults to en.wikipedia.org. */
  host?: string
  /** Placeholder text inside the input. */
  placeholder?: string
  /** Maximum number of suggestions to show. */
  limit?: number
  /** Local skin override. Sets `data-skin` on the root. */
  skin?: Skin
  /** Local theme override. Sets `data-theme` on the root. */
  theme?: Theme
  /** Show an integrated submit button (Vector chrome inline search). */
  useButton?: boolean
  /**
   * Widen the input on focus so result thumbnails align with the search icon.
   * Only applies when thumbnails are shown (`show-thumbnail`).
   */
  autoExpandWidth?: boolean
  /**
   * Root id for Codex (it derives the suggestion menu's ids from it). Give each
   * search on a page its own: the chrome's uses the default.
   */
  id?: string
  /**
   * Production's last row, "Search for pages containing <query>" (Codex's own
   * search footer). It opens the wiki's Special:Search in a new tab: ProtoWiki
   * has no full-text results page. On in the Vector chrome.
   */
  fulltextFooter?: boolean
  /**
   * Extra rows after the suggestions (`ChromeSearchAction`, from the chrome
   * search handlers): the action's icon where a thumbnail goes, then
   * "prefix query suffix". Picking one runs it instead of opening an article.
   */
  actions?: ChromeSearchAction[]
}

interface Emits {
  /** Emitted when a suggestion is selected. Carries the page title. */
  (event: 'select', title: string): void
  /**
   * Emitted when the user submits the search (Enter / search button) and the
   * first suggestion is used. Keyboard-highlighted rows emit `select` instead.
   */
  (event: 'submit', payload: SearchSubmitPayload): void
}

const props = withDefaults(defineProps<Props>(), {
  host: 'en.wikipedia.org',
  placeholder: 'Search Wikipedia',
  limit: 10,
  skin: undefined,
  theme: undefined,
  useButton: false,
  autoExpandWidth: false,
  id: 'protowiki-search',
  fulltextFooter: false,
  actions: () => [],
})

const emit = defineEmits<Emits>()

const suggestions = ref<SearchResult[]>([])
const isSearching = ref(false)
const lastQuery = ref('')
/** Query the current `suggestions` were fetched for (guards stale results). */
const suggestionsQuery = ref('')
const typeaheadRef = ref<InstanceType<typeof CdxTypeaheadSearch> | null>(null)

/** Enter pressed before opensearch finished — resolve when results arrive. */
let pendingSubmitQuery: string | null = null

const lang = computed(() => props.host.split('.')[0] ?? 'en')

let abortController: AbortController | null = null

/**
 * Codex TypeaheadSearch assigns `window.location` on form submit when `selection`
 * is set; in ProtoWiki that can throw (missing `url`) and must never navigate
 * off-site. Handle Enter / the search button here instead.
 */
function onFormSubmitCapture(event: Event) {
  event.preventDefault()
  event.stopImmediatePropagation()
  handleTypeaheadSubmit({
    searchResult: null,
    index: -1,
    numberOfResults: suggestions.value.length,
  })
}

onMounted(() => {
  void nextTick(() => {
    typeaheadRef.value?.form?.addEventListener('submit', onFormSubmitCapture, true)
  })
})

onBeforeUnmount(() => {
  typeaheadRef.value?.form?.removeEventListener('submit', onFormSubmitCapture, true)
})

class OpenSearchFetchError extends Error {
  constructor(
    message: string,
    public readonly code: 'aborted' | 'http',
  ) {
    super(message)
    this.name = 'OpenSearchFetchError'
  }
}

/* ── Footer and action rows ───────────────────────────────────────────────── */

const ACTION_VALUE_PREFIX = 'protowiki-action:'

/** Codex's value for its search footer row (`MenuFooterValue`, not exported). */
const MenuFooterValue = 'cdx-menu-footer-item'

/** The query the current suggestions are for (what the rows below name). */
const rowsQuery = computed(() => suggestionsQuery.value || lastQuery.value)

/** Codex's search footer link: the wiki's full-text search for the query. */
const searchFooterUrl = computed(() => {
  if (!props.fulltextFooter || !rowsQuery.value) return undefined
  const params = new URLSearchParams({
    search: rowsQuery.value,
    title: 'Special:Search',
    profile: 'default',
    fulltext: '1',
  })
  return `https://${wikiHostFromLang(lang.value)}/w/index.php?${params.toString()}`
})

/**
 * A row's icon as an image Codex can show in the thumbnail slot (with
 * `show-thumbnail` on, menu items draw a thumbnail, never an icon): the 20px
 * glyph centred in a 40×20 strip, as the footer's icon sits in its 40px slot,
 * in Codex's subtle text colour.
 */
function iconThumbnail(icon: Icon): string {
  const glyph =
    typeof icon === 'string'
      ? icon
      : ((icon as { ltr?: string; default?: string }).ltr ??
        (icon as { default?: string }).default ??
        '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="-10 0 40 20" fill="#54595d">${glyph}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const actionItems = computed<SearchResult[]>(() => {
  const query = suggestionsQuery.value
  if (!query || !props.actions.length) return []
  return props.actions.map((action) => ({
    value: `${ACTION_VALUE_PREFIX}${action.key}`,
    // Codex draws these as three spans: "prefix", the query, then "suffix".
    label: action.prefix,
    match: query,
    supportingText: action.suffix,
    // Inert, like the suggestions' `#`; also the CSS hook for the row's icon.
    url: `#protowiki-action-${action.key}`,
    thumbnail: { url: iconThumbnail(action.icon) },
  }))
})

const menuItems = computed(() => [...suggestions.value, ...actionItems.value])

/*
 * Arrowing onto a row puts its label in the box (Codex does it for every
 * result, but not its footer). An action's label ("Explore") isn't a search:
 * keep the query there instead, as the footer does.
 */
watch(
  () => typeaheadRef.value?.inputValue,
  (value) => {
    const typeahead = typeaheadRef.value
    if (!typeahead || !value) return
    if (actionItems.value.some((item) => item.label === value)) {
      typeahead.inputValue = suggestionsQuery.value
    }
  },
)

function actionFor(value: unknown): ChromeSearchAction | undefined {
  const key = String(value ?? '')
  if (!key.startsWith(ACTION_VALUE_PREFIX)) return undefined
  return props.actions.find((action) => action.key === key.slice(ACTION_VALUE_PREFIX.length))
}

/** Runs a picked action row: the query it was shown for, and the first suggestion. */
function runAction(action: ChromeSearchAction): void {
  const query = suggestionsQuery.value
  const topTitle = firstSuggestionTitle()
  pendingSubmitQuery = null
  clearSearchInput()
  if (query) action.onSelect(query, topTitle)
}

function openFulltextSearch(): void {
  const url = searchFooterUrl.value
  if (!url) return
  window.open(url, '_blank', 'noopener')
  clearSearchInput()
}

/**
 * A row picked from the keyboard (Codex puts its value in `selection`): the
 * footer or an action, rather than an article. True when it was handled.
 */
function handleSpecialSelection(): boolean {
  const selection = typeaheadRef.value?.selection
  if (selection === MenuFooterValue) {
    openFulltextSearch()
    return true
  }
  const action = actionFor(selection)
  if (action) {
    runAction(action)
    return true
  }
  return false
}

/** Codex figures render at 40px; fetch larger for sharp downscaling on retina. */
const THUMBNAIL_SIZE = 120

interface PageMeta {
  description?: string
  thumbnail?: { source?: string }
}

function resultTitle(result: SearchResult): string | undefined {
  return result.label ?? (result.value != null ? String(result.value) : undefined)
}

function firstSuggestionTitle(): string | undefined {
  const first = suggestions.value[0]
  return first ? resultTitle(first) : undefined
}

/** Live input text — may run ahead of debounced `@input` / `lastQuery`. */
function currentInputQuery(): string {
  return (typeaheadRef.value?.inputValue ?? lastQuery.value).trim()
}

function suggestionsMatchQuery(query: string): boolean {
  return query.length > 0 && suggestionsQuery.value === query
}

/** Opensearch term we fetched (or should fetch) for — not the label Codex copies on arrow keys. */
function searchTermForFetch(): string {
  const fromSuggestions = suggestionsQuery.value.trim()
  if (fromSuggestions) return fromSuggestions
  const fromLast = lastQuery.value.trim()
  if (fromLast) return fromLast
  return currentInputQuery()
}

interface EnterSuggestionResolution {
  title: string
  /** Input exactly matches a suggestion row (keyboard highlight). */
  pickedHighlightedRow: boolean
}

/** Codex sets `selection` when Enter confirms a keyboard-highlighted menu row. */
function titleFromTypeaheadSelection(): string | undefined {
  const typeahead = typeaheadRef.value
  if (!typeahead) return undefined

  const raw = typeahead.selection
  if (raw == null || raw === '') return undefined

  const key = String(raw)
  const matched = suggestions.value.find(
    (s) => String(s.value) === key || resultTitle(s) === key,
  )
  return matched ? resultTitle(matched) : key
}

function resolveSuggestionTitleForEnter(): EnterSuggestionResolution | undefined {
  const fetchQuery = suggestionsQuery.value.trim()
  if (!fetchQuery.length || suggestions.value.length === 0) return undefined

  const fromSelection = titleFromTypeaheadSelection()
  if (fromSelection) {
    return { title: fromSelection, pickedHighlightedRow: true }
  }

  const input = currentInputQuery()
  const matchedRow = suggestions.value.find((s) => resultTitle(s) === input)
  if (matchedRow) {
    const title = resultTitle(matchedRow)
    if (title) return { title, pickedHighlightedRow: true }
  }

  const first = firstSuggestionTitle()
  if (first) return { title: first, pickedHighlightedRow: false }
  return undefined
}

function confirmSuggestionEnter(): boolean {
  const fetchQuery = suggestionsQuery.value.trim()
  if (!fetchQuery || !suggestionsMatchQuery(fetchQuery)) return false

  const resolved = resolveSuggestionTitleForEnter()
  if (!resolved) return false

  clearSearchInput()
  if (resolved.pickedHighlightedRow) {
    emit('select', resolved.title)
  } else {
    emit('submit', { query: fetchQuery, title: resolved.title })
  }
  return true
}

function blurSearchInput(): void {
  const typeahead = typeaheadRef.value
  if (!typeahead) return

  typeahead.expanded = false
  typeahead.menu?.clearActive()
  typeahead.form?.querySelector('input')?.blur()
}

/**
 * A pick navigates to the article, so the box empties — as in production,
 * where the new page loads with a blank search.
 */
function clearSearchInput(): void {
  abortController?.abort()
  suggestions.value = []
  suggestionsQuery.value = ''
  lastQuery.value = ''

  const typeahead = typeaheadRef.value
  if (!typeahead) return

  typeahead.inputValue = ''
  typeahead.selection = null
  blurSearchInput()
}

function resolvePendingSubmit(query: string): void {
  if (!suggestionsMatchQuery(query)) return
  confirmSuggestionEnter()
}

/** Title suggestions from opensearch, enriched with descriptions and thumbnails. */
async function fetchOpenSearchSuggestions(
  query: string,
  options: { signal?: AbortSignal; lang?: string; limit?: number },
): Promise<SearchResult[]> {
  const trimmed = query.trim()
  if (!trimmed.length) return []

  if (options.signal?.aborted) {
    throw new OpenSearchFetchError('Request aborted', 'aborted')
  }

  const wikiHost = wikiHostFromLang(options.lang ?? 'en')
  const limit = options.limit ?? 10

  const openSearchParams = new URLSearchParams({
    action: 'opensearch',
    search: trimmed,
    limit: String(limit),
    namespace: '0',
    format: 'json',
    origin: '*',
  })

  const openSearchResponse = await fetch(
    `https://${wikiHost}/w/api.php?${openSearchParams.toString()}`,
    {
      signal: options.signal,
      headers: wikimediaApiFetchHeaders('opensearch'),
    },
  )

  if (!openSearchResponse.ok) {
    throw new OpenSearchFetchError(`HTTP ${openSearchResponse.status}`, 'http')
  }

  const openSearchData = (await openSearchResponse.json()) as [
    string,
    string[],
    string[],
    string[],
  ]
  const [, titles, descriptions] = openSearchData

  if (!titles.length) return []

  const metaParams = new URLSearchParams({
    action: 'query',
    titles: titles.join('|'),
    prop: 'pageimages|description',
    piprop: 'thumbnail',
    pithumbsize: String(THUMBNAIL_SIZE),
    pilicense: 'any',
    format: 'json',
    formatversion: '2',
    origin: '*',
  })

  const metaResponse = await fetch(`https://${wikiHost}/w/api.php?${metaParams.toString()}`, {
    signal: options.signal,
    headers: wikimediaApiFetchHeaders('opensearch'),
  })

  const metaByTitle = new Map<string, PageMeta>()
  if (metaResponse.ok) {
    const metaData = (await metaResponse.json()) as {
      query?: { pages?: Array<{ title?: string; description?: string; thumbnail?: PageMeta['thumbnail'] }> }
    }
    for (const page of metaData.query?.pages ?? []) {
      if (page.title) metaByTitle.set(page.title, page)
    }
  }

  return titles.map((title, i) => {
    const meta = metaByTitle.get(title)
    const description = meta?.description?.trim() || descriptions[i]?.trim() || undefined
    const thumbnailUrl = meta?.thumbnail?.source

    // Inert `#` — Codex requires `url` on submit but must not leave the prototype.
    return {
      value: title,
      label: title,
      description,
      url: '#',
      thumbnail: thumbnailUrl ? { url: thumbnailUrl } : null,
    }
  })
}

async function onInput(value: string) {
  const trimmed = (value ?? '').trim()
  if (pendingSubmitQuery && pendingSubmitQuery !== trimmed) {
    pendingSubmitQuery = null
  }

  lastQuery.value = trimmed
  if (!trimmed) {
    suggestions.value = []
    suggestionsQuery.value = ''
    isSearching.value = false
    pendingSubmitQuery = null
    return
  }

  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  const { signal } = controller

  isSearching.value = true
  try {
    const items = await fetchOpenSearchSuggestions(trimmed, {
      lang: lang.value,
      limit: props.limit,
      signal,
    })
    if (lastQuery.value !== trimmed) return
    suggestions.value = items
    suggestionsQuery.value = trimmed
  } catch (err) {
    if (
      (err as Error).name === 'AbortError' ||
      (err instanceof OpenSearchFetchError && err.code === 'aborted')
    ) {
      return
    }
    suggestions.value = []
    suggestionsQuery.value = ''
  } finally {
    isSearching.value = false

    if (signal.aborted) return

    if (pendingSubmitQuery && pendingSubmitQuery === lastQuery.value.trim()) {
      const query = pendingSubmitQuery
      pendingSubmitQuery = null
      resolvePendingSubmit(query)
    }
  }
}

/**
 * Each suggestion is a link to the inert `#` (see `url: '#'` above). Following it
 * changes the URL's hash, which the router reads as a navigation back to the
 * current page: while the picked article's route is still loading (its first
 * visit), that cancels the navigation `select` started. Keep the click, drop
 * the link-follow. Action rows link to `#protowiki-action-…`, the same way.
 *
 * The search footer is a real link to the wiki: it opens in a new tab, so the
 * prototype stays. Listened for while capturing: Codex stops the footer's
 * click from bubbling.
 */
function onRootClick(event: MouseEvent) {
  const target = event.target as Element | null
  if (target?.closest?.('a.cdx-typeahead-search__search-footer')) {
    event.preventDefault()
    openFulltextSearch()
    return
  }
  const link = target?.closest?.('a[href^="#"]')
  if (link) event.preventDefault()
}

function onSearchResultClick(payload: SearchResultClickEvent) {
  const result = payload.searchResult
  if (!result) return
  // The footer is handled where its click lands (`onRootClick`).
  if (result.value === MenuFooterValue) return
  const action = actionFor(result.value)
  if (action) {
    runAction(action)
    return
  }
  const title = resultTitle(result)
  if (!title) return

  pendingSubmitQuery = null
  clearSearchInput()
  emit('select', title)
}

function handleTypeaheadSubmit(payload: SearchResultClickEvent) {
  if (handleSpecialSelection()) return
  const fromPayload = payload.searchResult ? resultTitle(payload.searchResult) : undefined
  if (fromPayload) {
    pendingSubmitQuery = null
    clearSearchInput()
    emit('select', fromPayload)
    return
  }

  const fetchTerm = searchTermForFetch()
  if (!currentInputQuery() && !fetchTerm) return

  if (confirmSuggestionEnter()) {
    pendingSubmitQuery = null
    return
  }

  if (!fetchTerm) return

  const hasSuggestionsForTerm = suggestionsMatchQuery(fetchTerm)

  // Codex debounces `@input` — Enter may arrive before our fetch starts.
  if (!hasSuggestionsForTerm) {
    void onInput(fetchTerm)
  }

  pendingSubmitQuery = fetchTerm
}
</script>

<template>
  <div
    class="search-bar"
    :class="{ 'search-bar--has-actions': fulltextFooter && actionItems.length }"
    :data-skin="props.skin"
    :data-theme="props.theme"
    @click.capture="onRootClick"
  >
    <CdxTypeaheadSearch
      ref="typeaheadRef"
      :id="props.id"
      :placeholder="props.placeholder"
      form-action="#"
      :search-results="menuItems"
      :search-footer-url="searchFooterUrl"
      :use-button="props.useButton"
      :auto-expand-width="props.autoExpandWidth"
      show-thumbnail
      @input="onInput"
      @search-result-click="onSearchResultClick"
    >
      <template #search-footer-text="{ searchQuery }">
        Search for pages containing <strong>{{ searchQuery }}</strong>
      </template>
    </CdxTypeaheadSearch>
  </div>
</template>

<style scoped>
.search-bar {
  display: block;
  width: 100%;
}

/*
 * An action row reads like Codex's footer, "Search for pages containing
 * <query>": regular text with only the query in bold (the label, Codex's
 * `match` and `supportingText` spans, restyled), and its icon bare in a 40×20
 * slot (no thumbnail frame), so the row is the footer's height.
 */
.search-bar :deep(a[href^='#protowiki-action-'] .cdx-menu-item__text__label) {
  font-weight: var(--font-weight-normal);
}

.search-bar :deep(a[href^='#protowiki-action-'] .cdx-menu-item__text__match) {
  font-weight: var(--font-weight-bold);
}

.search-bar :deep(a[href^='#protowiki-action-'] .cdx-menu-item__text__supporting-text) {
  font-size: inherit;
  color: inherit;
}

.search-bar :deep(a[href^='#protowiki-action-'] .cdx-thumbnail),
.search-bar :deep(a[href^='#protowiki-action-'] .cdx-thumbnail__image),
.search-bar :deep(a[href^='#protowiki-action-'] .cdx-thumbnail__placeholder) {
  width: var(--size-250);
  min-width: var(--size-250);
  height: var(--size-125);
  min-height: var(--size-125);
  border-color: transparent;
  background-color: transparent;
}

/*
 * CODEX+ CdxTypeaheadSearch: one footer row only. With the full-text footer
 * on, the action row joins it in the strip Codex pins under the results:
 * the footer row grows by one row (Codex measures it and keeps that much room
 * under the list), and the action row sits in that space, under "Search for
 * pages containing". One divider above both. 38px: Codex's footer row (8px
 * padding around a 22px line). Room for one action row.
 */
.search-bar--has-actions
  :deep(.cdx-menu--has-footer .cdx-menu__listbox > .cdx-menu-item:last-of-type) {
  padding-bottom: 38px;
}

.search-bar--has-actions
  :deep(.cdx-menu__listbox > .cdx-menu-item:has(> a[href^='#protowiki-action-'])) {
  position: absolute;
  bottom: 0;
  left: 0;
  z-index: 1;
  box-sizing: border-box;
  width: 100%;
  height: 38px;
}

/* Opaque, so the footer's highlight (its row now runs under this one) stays in its own row. */
.search-bar--has-actions
  :deep(
    .cdx-menu__listbox
      > .cdx-menu-item:has(> a[href^='#protowiki-action-']):not(.cdx-menu-item--highlighted)
  ) {
  background-color: var(--background-color-base);
}
</style>
