<script setup lang="ts">
definePage({
  meta: {
    title: 'Discrepancy',
    platform: 'web',
  },
})

import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxIcon } from '@wikimedia/codex'
import { cdxIconAlert } from '@wikimedia/codex-icons'

import ArticleLive from '@/components/article/ArticleLive.vue'
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { preservedQueryFromLocationQuery } from '@/appearance/url-query'
import { useWikiPageTitleQuery } from '@/composables/useWikiPageTitleQuery'
import { WIKIPEDIA_MAIN_PAGE_TITLE } from '@/composables/useWordmarkMainPageLink'
import { SAVED_PAGES_TEMPLATE_PATH } from '@/composables/webTemplatePaths'
import { globalSkin } from '@/theme'

import DiscrepancyCard, { type DetailKey } from './DiscrepancyCard.vue'
import { highlightFirst, removeHighlight } from './highlightText'

const PROTOTYPE_PATH = '/discrepancy'
const EDIT_PATH = '/discrepancy/edit'

/**
 * Today's discrepancy. Swap these to feature another article; the rest of the
 * copy stays the same. Write each place as a whole lowercase phrase ("the infobox"),
 * and put values that are words or names in quotes ('"Nikolai"').
 */
const discrepancy = {
  article: 'George V station',
  placeA: 'the "History" section',
  valueA: '13 August 1900',
  /** Optional CSS selector to look for `valueA` in; the first match in the article otherwise. */
  inA: undefined as string | undefined,
  placeB: 'the infobox',
  valueB: '1 August 1900',
  inB: '.infobox' as string | undefined,
  /** Heading id of the section listing the article's sources (`References`, `Notes`, …). */
  sourcesSection: 'References',
}

/** Query flag on the box's article link: open the article with the dates highlighted. */
const DISCREPANCY_QUERY = 'discrepancy'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const cardTitle = 'Which is right?'

/** Underscored page name, as it appears in wiki URLs. */
const pageName = computed(() => discrepancy.article.trim().replace(/ /g, '_'))

/** Live Wikipedia history (ProtoWiki has no history page). */
const historyUrl = computed(
  () =>
    `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(pageName.value)}&action=history`,
)

/**
 * The Wikipedia list on the article's Wikidata item — every language edition of it.
 * Special:ItemByTitle redirects to the item; browsers keep the `#` across the redirect.
 */
const otherLanguagesUrl = computed(
  () =>
    `https://www.wikidata.org/wiki/Special:ItemByTitle/enwiki/${encodeURIComponent(pageName.value)}#sitelinks-wikipedia`,
)

const DISCREPANCY_SLOT_ID = 'mp-discrepancy-slot'
const SIDEBAR_SLOT_ID = 'discrepancy-sidebar-slot'
const BARS_SLOT_ID = 'discrepancy-bars-slot'
const HIGHLIGHT_CLASS = 'discrepancy-hl'
const PULSE_CLASS = 'discrepancy-hl--pulse'

const route = useRoute()
const router = useRouter()
const { titleFromQuery } = useWikiPageTitleQuery()

const isMobile = computed(() => globalSkin.value === 'mobile')

/** Main Page on load; `?title=` (set by in-article links) opens that article instead. */
const article = computed(() => titleFromQuery.value ?? WIKIPEDIA_MAIN_PAGE_TITLE)

/** Same `?title=` URL the page's own wikilinks are rewritten to. */
function wikiLink(
  title: string,
  options: { path?: string; section?: string; query?: Record<string, string> } = {},
) {
  return {
    path: options.path ?? PROTOTYPE_PATH,
    query: { ...preservedQueryFromLocationQuery(route.query), ...options.query, title },
    hash: options.section ? `#${options.section}` : '',
  }
}

const highlightedArticleLink = computed(() =>
  wikiLink(discrepancy.article, { query: { [DISCREPANCY_QUERY]: '1' } }),
)
const sourcesLink = computed(() =>
  wikiLink(discrepancy.article, { section: discrepancy.sourcesSection }),
)
const editLink = computed(() => wikiLink(discrepancy.article, { path: EDIT_PATH }))

/** The router doesn't scroll to `#section`, and the article loads after navigation. */
function scrollToSection(root: HTMLElement) {
  const id = decodeURIComponent(route.hash.slice(1))
  if (!id) return
  root.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView()
}

// ── Main Page: "Today's discrepancy" box ─────────────────────────────────────

/** Empty element placed just above "In the news"; the section is teleported into it. */
const discrepancySlot = ref<HTMLElement | null>(null)

function placeMainPageBox(root: HTMLElement) {
  const inTheNewsHeading = root.querySelector('#mp-itn-h2')
  if (!inTheNewsHeading) {
    discrepancySlot.value = null
    return
  }
  let slot = root.querySelector<HTMLElement>(`#${DISCREPANCY_SLOT_ID}`)
  if (!slot) {
    slot = document.createElement('div')
    slot.id = DISCREPANCY_SLOT_ID
    // Let the heading and box sit in the column like the Main Page's own sections.
    slot.style.display = 'contents'
    inTheNewsHeading.before(slot)
  }
  discrepancySlot.value = slot
}

// ── Article: highlighted details + Edit Check-style card ────────────────────

/** The two conflicting details, highlighted in the article (null when not found). */
const marks = ref<Record<DetailKey, HTMLElement | null>>({ a: null, b: null })
const highlights = computed(() => [marks.value.a, marks.value.b].filter((m): m is HTMLElement => !!m))
const found = computed(() => ({ a: !!marks.value.a, b: !!marks.value.b }))

const sidebarSlot = ref<HTMLElement | null>(null)
/** Card top inside the sidebar, level with the detail it is anchored to. */
const cardTop = ref(0)

/**
 * The editor's check rail, one bar per highlight spanning its lines. Desktop: 12px
 * left of the text column. Mobile: in a gutter on the right, with the check icon.
 */
const barsSlot = ref<HTMLElement | null>(null)
const bars = ref<{ key: DetailKey; top: number; left: number; height: number }[]>([])
/** Mobile gutter: level with the article body. */
const gutter = ref({ top: 0, height: 0 })
let parserRoot: HTMLElement | null = null
/** Detail the card lines up with; the topmost one until a value in the card is clicked. */
const anchor = ref<DetailKey | null>(null)
/** Mobile: sheet hidden with ✕; tapping a highlight brings it back. */
const sheetClosed = ref(false)

const cardVisible = computed(() => highlights.value.length > 0)
const sidebarOpen = computed(() => cardVisible.value && !isMobile.value)

let layoutObserver: ResizeObserver | null = null

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Space kept above a highlight when scrolling to it (clears the sticky header). */
const scrollOffset = () => (isMobile.value ? 96 : 160)

function topmost(list: HTMLElement[]): HTMLElement {
  return list.reduce((a, b) => (b.getBoundingClientRect().top < a.getBoundingClientRect().top ? b : a))
}

function anchorMark(): HTMLElement | null {
  const chosen = anchor.value && marks.value[anchor.value]
  return chosen || (highlights.value.length ? topmost(highlights.value) : null)
}

function positionCard() {
  const slot = sidebarSlot.value
  const mark = anchorMark()
  if (!slot || !mark) return
  cardTop.value = mark.getBoundingClientRect().top - slot.getBoundingClientRect().top
}

/**
 * A highlight inside a box set off from the text (infobox, table, figure floated
 * right) gets its bar in the gap just left of that box; at the text's left edge
 * it would sit beside an unrelated paragraph. Null: use the text column's edge.
 */
function barLeft(mark: HTMLElement, rootBox: DOMRect, origin: DOMRect): number | null {
  const box = mark.closest('table, figure')
  if (!box) return null
  const boxLeft = box.getBoundingClientRect().left
  if (boxLeft - rootBox.left < 24) return null
  return boxLeft - origin.left - 7
}

/** Each bar spans its highlight's lines, like `measure()` in `VeEditor.vue`. */
function measureBars() {
  const slot = barsSlot.value
  if (!slot || !parserRoot) {
    bars.value = []
    return
  }
  const origin = slot.getBoundingClientRect()
  const rootBox = parserRoot.getBoundingClientRect()
  const left = rootBox.left - origin.left - 12
  gutter.value = { top: rootBox.top - origin.top, height: rootBox.height }
  const next: typeof bars.value = []
  for (const key of ['a', 'b'] as const) {
    const mark = marks.value[key]
    const rects = mark ? Array.from(mark.getClientRects()).filter((r) => r.width >= 1 && r.height >= 1) : []
    if (!mark || !rects.length) continue
    const top = Math.min(...rects.map((r) => r.top))
    const bottom = Math.max(...rects.map((r) => r.bottom))
    next.push({ key, top: top - origin.top, left: barLeft(mark, rootBox, origin) ?? left, height: bottom - top })
  }
  bars.value = next
}

function layout() {
  positionCard()
  measureBars()
}

/** Restarts the highlight's attention fade. */
function pulse(mark: HTMLElement) {
  mark.classList.remove(PULSE_CLASS)
  void mark.offsetWidth
  mark.classList.add(PULSE_CLASS)
  mark.addEventListener('animationend', () => mark.classList.remove(PULSE_CLASS), { once: true })
}

/**
 * Runs `done` once the page stops scrolling: on `scrollend`, or after a fallback
 * delay where that event is missing. A later call cancels an earlier one.
 */
let cancelAfterScroll: (() => void) | null = null
function afterScroll(done: () => void) {
  cancelAfterScroll?.()
  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    cancelAfterScroll = null
    window.removeEventListener('scrollend', finish)
    clearTimeout(timer)
    done()
  }
  window.addEventListener('scrollend', finish)
  const timer = setTimeout(finish, 900)
  cancelAfterScroll = () => {
    finished = true
    window.removeEventListener('scrollend', finish)
    clearTimeout(timer)
  }
}

/** A value in the card was clicked: scroll to it, slide the card level with it, then fade it. */
function focusDetail(key: DetailKey) {
  const mark = marks.value[key]
  if (!mark) return
  anchor.value = key
  expandSectionsAround([mark])
  const top = mark.getBoundingClientRect().top + window.scrollY - scrollOffset()
  const smooth = !prefersReducedMotion()
  layout()
  if (!smooth || Math.abs(top - window.scrollY) < 2) {
    window.scrollTo({ top })
    pulse(mark)
    return
  }
  // Fade once the highlight has arrived, so the eye lands on it as it changes.
  afterScroll(() => pulse(mark))
  window.scrollTo({ top, behavior: 'smooth' })
}

/** Mobile sections start collapsed; open any that hide a highlight. */
function expandSectionsAround(marks: HTMLElement[]) {
  for (const mark of marks) {
    const body = mark.closest('.protowiki-mobile-section-body--collapsed')
    const heading = body?.previousElementSibling
    if (heading instanceof HTMLElement) heading.click()
  }
}

function clearHighlights() {
  highlights.value.forEach((mark) => mark.isConnected && removeHighlight(mark))
  marks.value = { a: null, b: null }
  anchor.value = null
  sidebarSlot.value?.remove()
  sidebarSlot.value = null
  barsSlot.value?.remove()
  barsSlot.value = null
  bars.value = []
  parserRoot = null
  layoutObserver?.disconnect()
  layoutObserver = null
}

function showDiscrepancy(root: HTMLElement) {
  const scopeA = discrepancy.inA ? root.querySelector(discrepancy.inA) : root
  const scopeB = discrepancy.inB ? root.querySelector(discrepancy.inB) : root
  marks.value = {
    a: (scopeA && highlightFirst(scopeA, discrepancy.valueA, HIGHLIGHT_CLASS)) || null,
    b: (scopeB && highlightFirst(scopeB, discrepancy.valueB, HIGHLIGHT_CLASS)) || null,
  }
  const found = highlights.value
  if (!found.length) return

  found.forEach((mark) => mark.addEventListener('click', () => (sheetClosed.value = false)))
  sheetClosed.value = false

  // Desktop sidebar (a column just outside the article, like the editor's) and rail.
  parserRoot = root
  const articleEl = root.closest<HTMLElement>('.article')
  if (articleEl) {
    const slot = document.createElement('div')
    slot.id = SIDEBAR_SLOT_ID
    const railLayer = document.createElement('div')
    railLayer.id = BARS_SLOT_ID
    articleEl.append(railLayer, slot)
    sidebarSlot.value = slot
    barsSlot.value = railLayer
    layoutObserver = new ResizeObserver(layout)
    layoutObserver.observe(root)
  }

  // Wait for the sidebar room to open and mobile sections to be built.
  void nextTick(() => {
    requestAnimationFrame(() => {
      expandSectionsAround(found)
      layout()
      const first = topmost(found)
      window.scrollTo({ top: first.getBoundingClientRect().top + window.scrollY - scrollOffset() })
    })
  })
}

/** In-article links carry the whole query along, so the flag is dropped explicitly. */
function dropDiscrepancyFlag() {
  if (!(DISCREPANCY_QUERY in route.query)) return
  const { [DISCREPANCY_QUERY]: _flag, ...query } = route.query
  void router.replace({ query, hash: route.hash })
}

/** Mobile gutter icon: bring the sheet back and point at that detail. */
function showFromGutter(key: DetailKey) {
  sheetClosed.value = false
  anchor.value = key
  const mark = marks.value[key]
  if (mark) pulse(mark)
}

function dismissDiscrepancy() {
  clearHighlights()
  // A reload then shows the plain article.
  dropDiscrepancyFlag()
}

function openEditor() {
  void router.push(editLink.value)
}

const arrivedFromBox = computed(
  () =>
    route.query[DISCREPANCY_QUERY] === '1' &&
    titleFromQuery.value?.replace(/_/g, ' ') === discrepancy.article,
)

window.addEventListener('resize', layout)
onBeforeUnmount(() => {
  window.removeEventListener('resize', layout)
  layoutObserver?.disconnect()
})

function onParserReady(root: HTMLElement) {
  clearHighlights()
  scrollToSection(root)
  placeMainPageBox(root)
  if (arrivedFromBox.value) showDiscrepancy(root)
  else dropDiscrepancyFlag()
}
</script>

<template>
  <div
    class="discrepancy-page"
    :class="{ 'discrepancy-page--sidebar': sidebarOpen, 'discrepancy-page--marked': cardVisible }"
  >
    <ChromeWrapper :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH">
      <ArticleLive
        :article="article"
        :edit-route="EDIT_PATH"
        :wiki-link-route="PROTOTYPE_PATH"
        :saved-pages-route="SAVED_PAGES_TEMPLATE_PATH"
        @parser-ready="onParserReady"
      />

      <!-- Mirrors the Main Page's own section markup: `h2.mp-h2` + `div.mp-contains-float`. -->
      <Teleport v-if="discrepancySlot" :to="discrepancySlot">
        <h2 id="mp-discrepancy-h2" class="mp-h2">Today's discrepancy</h2>
        <div id="mp-discrepancy" class="mp-contains-float">
          <p>
            In
            <b><RouterLink :to="highlightedArticleLink">{{ discrepancy.article }}</RouterLink></b>,
            {{ discrepancy.placeA }} says {{ discrepancy.valueA }}, but {{ discrepancy.placeB }}
            says {{ discrepancy.valueB }}. Which is right?
          </p>
          <p><b>Places to start:</b></p>
          <ul>
            <li>
              The
              <RouterLink :to="sourcesLink">sources</RouterLink>
              cited in the article
            </li>
            <li>
              Earlier versions in the
              <a :href="historyUrl" target="_blank" rel="noopener">article's history</a>
            </li>
            <li>
              The same article in
              <a :href="otherLanguagesUrl" target="_blank" rel="noopener">other languages</a>
            </li>
          </ul>
          <p>
            Found a
            <RouterLink :to="wikiLink('Wikipedia:Reliable sources')">reliable source</RouterLink>?
            <RouterLink :to="editLink">Correct the article</RouterLink>
            and cite it. Not sure? Share what you found on the
            <RouterLink :to="wikiLink(`Talk:${discrepancy.article}`)">talk page</RouterLink>.
          </p>
        </div>
      </Teleport>

      <!-- Desktop: card in a sidebar beside the article, level with the detail it points to. -->
      <Teleport v-if="sidebarOpen && sidebarSlot" :to="sidebarSlot">
        <div class="discrepancy-page__card" :style="{ top: `${cardTop}px` }">
          <DiscrepancyCard
            skin="desktop"
            :title="cardTitle"
            :place-a="capitalize(discrepancy.placeA)"
            :value-a="discrepancy.valueA"
            :place-b="discrepancy.placeB"
            :value-b="discrepancy.valueB"
            :found="found"
            action-label="Edit"
            @focus="focusDetail"
            @act="openEditor"
            @dismiss="dismissDiscrepancy"
          />
        </div>
      </Teleport>

      <!-- Check rail beside each highlight: left of the text (desktop), right gutter (mobile). -->
      <Teleport v-if="cardVisible && barsSlot" :to="barsSlot">
        <template v-if="!isMobile">
          <div
            v-for="bar in bars"
            :key="bar.key"
            class="discrepancy-page__bar"
            :style="{ top: `${bar.top}px`, left: `${bar.left}px`, height: `${bar.height}px` }"
          />
        </template>
        <div
          v-else
          class="discrepancy-page__gutter"
          :style="{ top: `${gutter.top}px`, height: `${gutter.height}px` }"
        >
          <template v-for="bar in bars" :key="bar.key">
            <div
              class="discrepancy-page__gutter-bar"
              :style="{ top: `${bar.top - gutter.top}px`, height: `${bar.height}px` }"
            />
            <button
              type="button"
              class="discrepancy-page__gutter-mark"
              :style="{ top: `${bar.top - gutter.top}px` }"
              aria-label="Show check"
              @click="showFromGutter(bar.key)"
            >
              <CdxIcon :icon="cdxIconAlert" />
            </button>
          </template>
        </div>
      </Teleport>

      <!-- Mobile: bottom sheet. -->
      <Teleport v-if="cardVisible && isMobile && !sheetClosed" to="body">
        <DiscrepancyCard
          skin="mobile"
          :title="cardTitle"
          :place-a="capitalize(discrepancy.placeA)"
          :value-a="discrepancy.valueA"
          :place-b="discrepancy.placeB"
          :value-b="discrepancy.valueB"
          :found="found"
          action-label="Edit"
          @focus="focusDetail"
          @act="openEditor"
          @dismiss="dismissDiscrepancy"
          @close="sheetClosed = true"
        />
      </Teleport>
    </ChromeWrapper>
  </div>
</template>

<style scoped>
/*
 * Desktop with the card: the article keeps its reading width and moves left; the
 * 325px sidebar sits 24px to its right. Same room as the editor's
 * `VisualEditorPageLayout`.
 */
.discrepancy-page--sidebar :deep(.article[data-skin='desktop']) {
  --discrepancy-sidebar-room: calc(325px + 24px);
  position: relative;
  max-width: min(
    calc(984px + 2 * var(--spacing-100, 16px)),
    calc(100% - var(--discrepancy-sidebar-room) - 32px)
  );
  margin-inline-start: max(
    16px,
    calc((100% - (984px + 2 * var(--spacing-100, 16px)) - var(--discrepancy-sidebar-room)) / 2)
  );
  margin-inline-end: auto;
  transition: margin 250ms ease;
}

.discrepancy-page--sidebar {
  overflow-x: clip;
}

.discrepancy-page :deep(#discrepancy-sidebar-slot),
.discrepancy-page :deep(#discrepancy-bars-slot) {
  display: none;
}

.discrepancy-page--marked :deep(.article) {
  position: relative;
}

.discrepancy-page--marked :deep(#discrepancy-bars-slot) {
  display: block;
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/*
 * Mobile: the editor's gutter (`.ve-gutter`, `.ve-editor__layout::after`) — a
 * 44px grey column on the right; the text gives up room for it.
 */
.discrepancy-page--marked :deep(.article[data-skin='mobile'] .mw-parser-output) {
  padding-right: 44px;
}

.discrepancy-page__gutter {
  position: absolute;
  right: 0;
  width: 44px;
  background-color: var(--background-color-neutral-subtle, #f8f9fa);
  border-left: 1px solid var(--border-color-muted, #dadde3);
}

/* The bar spans the highlight's lines, as in production. */
.discrepancy-page__gutter-bar {
  position: absolute;
  left: -1px;
  width: 2px;
  border-radius: 2px;
  background-color: var(--color-icon-warning, #ab7f2a);
}

/* `.ve-gutter__mark--check` */
.discrepancy-page__gutter-mark {
  position: absolute;
  left: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.discrepancy-page__gutter-mark .cdx-icon {
  color: var(--color-icon-warning, #ab7f2a);
}

/* `.ve-hl-bar.ve-hl-bar--check` */
.discrepancy-page__bar {
  position: absolute;
  width: 2px;
  border-radius: 1px;
  background-color: var(--border-color-warning, #987027);
}

.discrepancy-page--sidebar :deep(#discrepancy-sidebar-slot) {
  display: block;
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(100% + 24px);
  width: 325px;
}

/* Slides when a value in the card is clicked; the page scrolls at the same time. */
.discrepancy-page__card {
  position: absolute;
  left: 0;
  width: 100%;
  transition: top 350ms cubic-bezier(0.23, 1, 0.32, 1);
}

/* The two conflicting values: the editor's selected check highlight (`.ve-hl--check`). */
.discrepancy-page :deep(mark.discrepancy-hl) {
  padding: 0 1px;
  border-radius: 2px;
  background-color: var(--background-color-warning-subtle, #fdf2d5);
  color: inherit;
  cursor: pointer;
}

.discrepancy-page :deep(.article[data-skin='mobile'] mark.discrepancy-hl) {
  border-radius: 0;
}

/*
 * Jumped to from the card (once scrolling stops): the fill deepens quickly, holds,
 * then eases back. Colour only, no movement, so it also plays under reduced motion.
 * Codex has no stronger warning fill, so it mixes the warning border into the subtle fill.
 */
.discrepancy-page :deep(mark.discrepancy-hl--pulse) {
  animation: discrepancy-fade 1000ms both;
}

@keyframes discrepancy-fade {
  0% {
    background-color: var(--background-color-warning-subtle, #fdf2d5);
    animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
  }

  15%,
  45% {
    background-color: color-mix(
      in srgb,
      var(--border-color-warning, #ab7f2a) 35%,
      var(--background-color-warning-subtle, #fdf2d5)
    );
  }

  45% {
    animation-timing-function: ease;
  }

  100% {
    background-color: var(--background-color-warning-subtle, #fdf2d5);
  }
}

@media (prefers-reduced-motion: reduce) {
  .discrepancy-page__card {
    transition: none;
  }
}
</style>
