<script setup lang="ts">
/**
 * Full-screen mobile search, the way Minerva does it: the search icon swaps the
 * chrome for a search field over a list of title suggestions.
 *
 * Picks use `useChromeSearchHandlers` (defaults or `provideChromeSearchHandlers`), same as desktop
 * inline search: a plain click calls `onSelect`, Enter calls `onSubmit` with the
 * first suggestion. Rows stay real links to the wiki, so a modified click opens
 * a new tab — but a plain click never leaves the prototype.
 *
 * Under the results, as production has it: "Search for pages containing
 * <query>", which opens the wiki's full-text search in a new tab (the
 * prototype has no results page).
 *
 * A prototype's `actions` (from the handlers) are small buttons inside the
 * field, at its end, where the clear button would be.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CdxButton, CdxIcon, CdxProgressBar, CdxTextInput } from '@wikimedia/codex'
import { cdxIconArrowPrevious, cdxIconArticleSearch } from '@wikimedia/codex-icons'

import { useChromeSearchHandlers, type ChromeSearchAction } from '@/composables/useChromeSearch'
import { wikiHostFromLang } from '@/config'
import type { Theme } from '@/theme'

import TitleSearchResults from './TitleSearchResults.vue'
import { fetchTitleSearchResults, wikiPageUrl, type TitleSearchResult } from './titleSearch'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    /** Language of the wiki searched. */
    lang?: string
    limit?: number
    /** Local theme override. Sets `data-theme` on the root. */
    theme?: Theme
  }>(),
  { placeholder: 'Search Wikipedia', lang: 'en', limit: 6, theme: undefined },
)

const emit = defineEmits<{
  /** Back, Escape, or a pick. */
  close: []
}>()

const chromeSearchHandlers = useChromeSearchHandlers()

const DEBOUNCE_MS = 200

const query = ref('')
const results = ref<TitleSearchResult[]>([])
/** Query the current `results` were fetched for (guards Enter against stale rows). */
const resultsQuery = ref('')
const loading = ref(false)
const root = ref<HTMLElement | null>(null)

let controller: AbortController | null = null
let debounce: ReturnType<typeof setTimeout> | null = null

async function search(term: string): Promise<void> {
  controller?.abort()
  const trimmed = term.trim()
  if (!trimmed) {
    results.value = []
    resultsQuery.value = ''
    loading.value = false
    return
  }
  controller = new AbortController()
  const { signal } = controller
  loading.value = true
  try {
    const found = await fetchTitleSearchResults(trimmed, {
      signal,
      lang: props.lang,
      limit: props.limit,
      clientTag: 'mobile-search',
    })
    if (!signal.aborted) {
      results.value = found
      resultsQuery.value = trimmed
    }
  } catch {
    if (!signal.aborted) {
      results.value = []
      resultsQuery.value = ''
    }
  } finally {
    // A superseded request leaves the spinner to the one that replaced it.
    if (!signal.aborted) loading.value = false
  }
}

watch(query, (term) => {
  if (debounce) clearTimeout(debounce)
  // An emptied field clears now, rather than leaving stale rows up for the debounce.
  if (!term.trim()) void search('')
  else debounce = setTimeout(() => void search(term), DEBOUNCE_MS)
})

/*
 * `v-model` doesn't update during IME composition, so on predictive mobile
 * keyboards the query would wait for a committed word. Read the raw value on
 * every keystroke instead.
 */
function onInput(event: Event): void {
  query.value = (event.target as HTMLInputElement).value
}

const trimmedQuery = computed(() => query.value.trim())

const actions = computed(() => chromeSearchHandlers?.actions ?? [])

/** The wiki's full-text search for the query (Special:Search, articles only). */
const fulltextHref = computed(() => {
  const params = new URLSearchParams({
    search: trimmedQuery.value,
    title: 'Special:Search',
    profile: 'default',
    fulltext: '1',
  })
  return `https://${wikiHostFromLang(props.lang)}/w/index.php?${params.toString()}`
})

function runAction(action: ChromeSearchAction): void {
  const trimmed = trimmedQuery.value
  if (!trimmed) return
  const topTitle = resultsQuery.value === trimmed ? results.value[0]?.title : undefined
  action.onSelect(trimmed, topTitle)
  emit('close')
}

function resolveHref(title: string): string {
  return wikiPageUrl(props.lang, title)
}

function select(title: string, event: MouseEvent): void {
  // A modified click is a new tab: the row is a real link, so let it be.
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  chromeSearchHandlers?.onSelect?.(title)
  emit('close')
}

/** Enter picks the first suggestion, like the desktop search's `submit`. */
function submit(): void {
  const trimmed = query.value.trim()
  if (!trimmed) return
  const title = resultsQuery.value === trimmed ? results.value[0]?.title : undefined
  chromeSearchHandlers?.onSubmit?.({ query: trimmed, title })
  if (title) emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

/*
 * The page under the overlay doesn't scroll while search is open: a wheel or
 * swipe over the overlay (empty, or at the end of the results) would otherwise
 * chain through to it.
 */
let pageOverflow = ''

// The keyboard should be up the moment search opens.
onMounted(() => {
  root.value?.querySelector('input')?.focus()
  pageOverflow = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
})

onBeforeUnmount(() => {
  controller?.abort()
  if (debounce) clearTimeout(debounce)
  document.documentElement.style.overflow = pageOverflow
})
</script>

<template>
  <div
    ref="root"
    class="mobile-search"
    data-skin="mobile"
    :data-theme="props.theme"
    role="dialog"
    :aria-label="props.placeholder"
    @keydown="onKeydown"
  >
    <div class="mobile-search__bar">
      <CdxButton
        class="mobile-search__back"
        weight="quiet"
        aria-label="Close search"
        @click="emit('close')"
      >
        <CdxIcon :icon="cdxIconArrowPrevious" />
      </CdxButton>

      <form class="mobile-search__field" @submit.prevent="submit">
        <CdxTextInput
          v-model="query"
          input-type="search"
          :placeholder="props.placeholder"
          :aria-label="props.placeholder"
          :clearable="!actions.length"
          :class="{ 'mobile-search__input--has-actions': actions.length }"
          @input="onInput"
        />
        <!-- mousedown.prevent: the field keeps focus (and the keyboard stays up) until the action runs. -->
        <span v-if="actions.length && trimmedQuery" class="mobile-search__actions">
          <CdxButton
            v-for="action in actions"
            :key="action.key"
            size="small"
            @mousedown.prevent
            @click="runAction(action)"
          >
            {{ action.label }}
          </CdxButton>
        </span>
      </form>

      <!--
        Just under the bar, out of the flow: the field keeps its width and the rows
        don't shift. Gone once the results are in.
      -->
      <div v-if="loading" class="mobile-search__loading">
        <CdxProgressBar inline aria-label="Loading search results" />
      </div>
    </div>

    <div class="mobile-search__results">
      <TitleSearchResults
        v-if="results.length"
        :results="results"
        :resolve-href="resolveHref"
        @select="select"
      />

      <ul v-if="trimmedQuery" class="mobile-search__footer">
        <li>
          <a
            class="mobile-search__footer-item"
            :href="fulltextHref"
            target="_blank"
            rel="noopener"
          >
            <span class="mobile-search__footer-icon">
              <CdxIcon :icon="cdxIconArticleSearch" />
            </span>
            <span class="mobile-search__footer-label">
              Search for pages containing <strong>{{ trimmedQuery }}</strong>
            </span>
          </a>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
/* Fixed, not in the flow: it stands in for the whole screen, covering the chrome that opened it. */
.mobile-search {
  position: fixed;
  inset: 0;
  z-index: var(--z-index-overlay);
  display: flex;
  flex-direction: column;
  background-color: var(--background-color-base);
  color: var(--color-base);
}

/* Styled like the Minerva bar it replaces, so the swap reads as one surface. */
.mobile-search__bar {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--spacing-50);
  padding: var(--spacing-50) var(--spacing-50) var(--spacing-50) var(--spacing-25);
  padding-top: calc(var(--spacing-50) + env(safe-area-inset-top, 0px));
  background-color: var(--background-color-interactive);
  box-shadow: inset 0 -1px 3px 0 rgba(0, 0, 0, 0.08);
}

/* A 40px target, like the bar's own icon buttons. */
.mobile-search__back.cdx-button {
  flex-shrink: 0;
  width: var(--size-250);
  min-width: var(--size-250);
  height: var(--size-250);
  padding: 0;
  color: var(--color-subtle);
}

.mobile-search__field {
  position: relative;
  flex: 1;
  min-width: 0;
}

/* Field actions sit inside the input, at its end, centred on its height; the text stops short of them. */
.mobile-search__actions {
  position: absolute;
  top: 0;
  bottom: 0;
  inset-inline-end: var(--spacing-25);
  display: flex;
  align-items: center;
  gap: var(--spacing-25);
}

.mobile-search__input--has-actions :deep(.cdx-text-input__input) {
  padding-inline-end: var(--size-500);
}

/*
 * A wrapper, not a class on CdxProgressBar: Codex's own inline-bar rules
 * (`position: relative`, `width: 100%`) outrank ours on its root, and made it a
 * flex item that squeezed the field.
 */
.mobile-search__loading {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  z-index: 1;
}

.mobile-search__results {
  flex: 1;
  overflow-y: auto;
  /* The end of the results doesn't hand the scroll on to the page. */
  overscroll-behavior: contain;
}

/*
 * Rows after the results, as production's search footer (Codex TypeaheadSearch,
 * measured on en.wikipedia.org's Minerva): a rule above, rows 6px tall top and
 * bottom with a 20px icon at the thumbnails' left edge and the label 6px after
 * it, so each row is one line high. No rules between them.
 */
.mobile-search__footer {
  margin: 0;
  padding: 0;
  border-top: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  list-style: none;
}

.mobile-search__footer-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-35);
  width: 100%;
  padding: var(--spacing-35) var(--spacing-100);
  color: var(--color-base);
  text-decoration: none;
}

.mobile-search__footer-item:visited,
.mobile-search__footer-item:hover {
  color: var(--color-base);
  text-decoration: none;
}

.mobile-search__footer-item:hover {
  background-color: var(--background-color-interactive-subtle);
}

.mobile-search__footer-icon {
  display: inline-flex;
  flex-shrink: 0;
}

.mobile-search__footer-icon .cdx-icon {
  color: var(--color-subtle);
}

.mobile-search__footer-label {
  min-width: 0;
  font-size: var(--font-size-medium);
  line-height: var(--line-height-small);
  overflow-wrap: anywhere;
}
</style>
