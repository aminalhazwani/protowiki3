<script setup lang="ts">
/**
 * A topic's feed as a masonry board: vertical Codex cards (`CdxCard` with its
 * thumbnail on top) in as many columns as fit, two at least. Each card goes to
 * the shortest column so far, so reading order runs across the board, and the
 * columns end close to even.
 *
 * Cards keep their image's own shape (Codex crops a top thumbnail to 16:9), so
 * the columns get Pinterest's staggered rhythm; an article's picture is always
 * square, kept on the faces in it (`smartCrop.ts`). Commons images are the
 * exception: full bleed, their text over the picture's foot on the image's own
 * colour (`imageColor.ts`, after Wikipedia's Share card). Articles and
 * suggested edits open in the prototype; items from other projects open on
 * their wiki, in a new tab.
 *
 * Each kind follows fixed rules (`PRESENTATION`, after the Wikitab card
 * primitives): how many lines its title and description may take, and whether
 * it shows a picture. Each card has a ⋯ menu (`CdxMenuButton`): save the
 * article to the reading list, or hide the card (it leaves a "Hidden · Undo"
 * stub in its place, so the board doesn't reshuffle).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CdxButton,
  CdxCard,
  CdxIcon,
  CdxInfoChip,
  CdxMenuButton,
  CdxMessage,
  type MenuButtonItemData,
} from '@wikimedia/codex'
import {
  cdxIconBookmark,
  cdxIconBookmarkOutline,
  cdxIconCheck,
  cdxIconEllipsis,
  cdxIconHeart,
  cdxIconHeartOutline,
  cdxIconEyeClosed,
  cdxIconLightbulb,
  cdxIconLogoWikibooks,
  cdxIconLogoWikimediaCommons,
  cdxIconLogoWikipedia,
  cdxIconLogoWikiquote,
  cdxIconLogoWikisource,
  cdxIconQuotes,
  cdxIconSpeechBubbles,
  cdxIconUserAnonymous,
  cdxIconUserAvatar,
  cdxIconUserTemporary,
  type Icon,
} from '@wikimedia/codex-icons'

import { normalizeWikiPageTitleInput } from '@/config'
import { useConfig } from '@/composables/useConfig'
import { VISUAL_EDITOR_TEMPLATE_PATH } from '@/composables/webTemplatePaths'
import { useWikiPrototypeNavigation } from '@/composables/useWikiPrototypeNavigation'

import { changeSizeLabel } from './changeInWords'
import ChangeSize from './ChangeSize.vue'
import { ARTICLE_PATH } from './homeRoutes'
import { cachedImageColor, imageColor, type ImageColor } from './imageColor'
import { imageFile, type TopicItem, type TopicItemKind } from './topicFeed'
import TopicFeedWork from './TopicFeedWork.vue'
import { squareCropFocus, type CropFocus } from './smartCrop'

const props = defineProps<{
  items: readonly TopicItem[]
  loading?: boolean
  error?: string | null
}>()

/* ── Rules per kind ──────────────────────────────────────────────────────── */

interface Presentation {
  /** Most lines the title may take (the text, not a change's chips). */
  titleLines: number
  /** Most lines the description may take. */
  descriptionLines: number
  /** `optional`: a picture when there is one; `none`: never. */
  picture: 'optional' | 'none'
}

/**
 * After Wikitab's card primitives (PR 66, `wikitabCardPresentation.json`), in
 * portrait: titles 2 lines (4 for quotes, whose title is the quote),
 * descriptions 2. Text-only kinds never show a picture.
 */
const PRESENTATION: Record<TopicItemKind, Presentation> = {
  read: { titleLines: 2, descriptionLines: 2, picture: 'optional' },
  edit: { titleLines: 2, descriptionLines: 2, picture: 'optional' },
  image: { titleLines: 2, descriptionLines: 4, picture: 'optional' },
  recipe: { titleLines: 2, descriptionLines: 2, picture: 'optional' },
  // The quote is the title (4 lines); the speaker under it (1).
  quote: { titleLines: 4, descriptionLines: 1, picture: 'none' },
  text: { titleLines: 2, descriptionLines: 2, picture: 'none' },
  change: { titleLines: 2, descriptionLines: 2, picture: 'none' },
  discussion: { titleLines: 2, descriptionLines: 2, picture: 'none' },
}

function picture(item: TopicItem) {
  return PRESENTATION[item.kind].picture === 'none' ? undefined : item.image
}

/** Height over width of a card's picture: an article's is always square. */
function pictureRatio(item: TopicItem): number {
  const image = picture(item)
  if (!image) return 0
  return item.kind === 'read' ? 1 : image.height / image.width
}

function clampStyle(item: TopicItem): Record<string, string> {
  const rules = PRESENTATION[item.kind]
  const image = picture(item)
  const focus = cropFocus.value[item.key]
  return {
    '--topic-card-title-lines': String(rules.titleLines),
    '--topic-card-description-lines': String(rules.descriptionLines),
    ...(image
      ? { '--topic-card-ratio': item.kind === 'read' ? '1 / 1' : `${image.width} / ${image.height}` }
      : {}),
    ...(focus ? { '--topic-card-focus': `${focus.x}% ${focus.y}%` } : {}),
  }
}

/* ── Square article pictures, kept on the faces in them ──────────────────── */

/** Per card; a card without one shows the centre of its picture. */
const cropFocus = ref<Record<string, CropFocus>>({})
const cropRequests = new AbortController()
onBeforeUnmount(() => cropRequests.abort())

watch(
  () => props.items,
  (items) => {
    for (const item of items) {
      if (item.kind !== 'read' || !item.image || !item.pageTitle || cropFocus.value[item.key]) continue
      squareCropFocus(item.pageTitle, imageFile(item.image.url), cropRequests.signal).then((focus) => {
        if (focus) cropFocus.value = { ...cropFocus.value, [item.key]: focus }
      })
    }
  },
  { immediate: true },
)

/* ── Commons images: full bleed, text over the picture ─────────────────── */

/*
 * The overlay takes the image's colour, as Wikipedia's Share card does (see
 * `imageColor.ts`). Until it's known the overlay is a neutral Codex background,
 * so the card's size never changes and the colour fades in.
 */
const imageColors = ref(new Map<string, ImageColor | null>())

watch(
  () => props.items,
  (items) => {
    for (const item of items) {
      const url = item.kind === 'image' ? item.image?.url : undefined
      if (!url || imageColors.value.has(url)) continue
      const known = cachedImageColor(url)
      if (known !== undefined) imageColors.value.set(url, known)
      else imageColor(url).then((color) => imageColors.value.set(url, color))
    }
  },
  { immediate: true },
)

function overlayStyle(item: TopicItem): Record<string, string> {
  const color = item.kind === 'image' && item.image ? imageColors.value.get(item.image.url) : null
  if (item.kind !== 'image' || !item.image) return {}
  return {
    // Height over width, for the overlay's pull over the picture's bottom quarter.
    '--topic-card-hw': String(item.image.height / item.image.width),
    ...(color ? { '--topic-image-overlay': color.background, '--topic-image-text': color.text } : {}),
  }
}

type SourceKind = Exclude<TopicItemKind, 'edit' | 'change' | 'discussion'>

/** Where each kind comes from, under its card. */
const SOURCES: Record<SourceKind, { label: string; icon: Icon }> = {
  read: { label: 'Wikipedia', icon: cdxIconLogoWikipedia },
  image: { label: 'Wikimedia Commons', icon: cdxIconLogoWikimediaCommons },
  quote: { label: 'Wikiquote', icon: cdxIconLogoWikiquote },
  recipe: { label: 'Wikibooks Cookbook', icon: cdxIconLogoWikibooks },
  text: { label: 'Wikisource', icon: cdxIconLogoWikisource },
}

/**
 * The card's bottom line, as the Home's modules have it: a suggested edit names
 * its task, a change its editor, a discussion its comments (both with the time
 * at the end), anything else its project.
 */
/** A change's editor icon, after Lu's Wikitab cards: temporary accounts and IPs read differently. */
const EDITOR_ICONS = {
  registered: cdxIconUserAvatar,
  temporary: cdxIconUserTemporary,
  anonymous: cdxIconUserAnonymous,
} as const

function supporting(item: TopicItem): { label: string; icon: Icon } {
  if (item.kind === 'edit') return { label: item.taskLabel ?? 'Edit', icon: cdxIconLightbulb }
  if (item.kind === 'change') {
    return { label: item.byline ?? 'Anonymous', icon: EDITOR_ICONS[item.userKind ?? 'registered'] }
  }
  if (item.kind === 'discussion') return { label: item.byline ?? '', icon: cdxIconSpeechBubbles }
  return SOURCES[item.kind]
}

/* ── Changes, after Lu's Wikitab activity cards ─────────────────────────── */

/** One chip per change, the most telling first. */
const CHIP_PRIORITY = [
  'Reverted',
  'High revert risk',
  'Needs a reference check',
  'Tone issue',
  "User's first edit",
  'Needs review',
  'Major change',
]

function chip(item: TopicItem) {
  const chips = item.chips ?? []
  return (
    CHIP_PRIORITY.map((label) => chips.find((c) => c.label === label)).find(Boolean) ?? chips[0]
  )
}

/** Between a change's size and its summary ("(Added 2 sentences) “…”"). */
function sizeSeparator(item: TopicItem): string {
  return item.description && changeSizeLabel(item.words, item.delta) ? ' ' : ''
}

/** A card's description as plain text: a change's size, then the summary. */
function changeText(item: TopicItem): string {
  return changeSizeLabel(item.words, item.delta) + sizeSeparator(item) + (item.description ?? '')
}

/* ── Columns ─────────────────────────────────────────────────────────────── */

/** Narrowest a column gets before the board drops one (never below two). */
const MIN_COLUMN = 200
/** Codex `--spacing-75`, the gap between cards and columns. */
const GAP = 12

const root = ref<HTMLElement | null>(null)
const width = ref(0)
let observer: ResizeObserver | null = null

onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth
  observer = new ResizeObserver(([entry]) => {
    width.value = entry.contentRect.width
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const columnCount = computed(() =>
  Math.max(2, Math.floor((width.value + GAP) / (MIN_COLUMN + GAP)) || 2),
)
const columnWidth = computed(() =>
  width.value ? (width.value - GAP * (columnCount.value - 1)) / columnCount.value : MIN_COLUMN,
)

/** Rough rendered lines of `text` in a card's text column. */
function lines(text: string | undefined, charWidth: number): number {
  if (!text) return 0
  const textWidth = columnWidth.value - 2 * 12 - 2
  return Math.ceil((text.length * charWidth) / Math.max(textWidth, 60))
}

/**
 * A Commons card: the image in its own shape, then its text, which rises over
 * the picture's bottom quarter (by the fade at least) and carries on below.
 */
function imageEstimate(item: TopicItem): number {
  const rules = PRESENTATION[item.kind]
  const shown = picture(item)!
  const image = (columnWidth.value * shown.height) / shown.width
  const text =
    32 + // --spacing-200, the fade
    Math.min(lines(item.title, 8.5), rules.titleLines) * 22 +
    Math.min(lines(item.description, 7.5), rules.descriptionLines) * 22 +
    (item.description ? 4 : 0) +
    8 +
    22 +
    12
  return image + text - Math.max(32, image / 4)
}

/** A card's height, near enough to pick the shortest column without measuring. */
function estimate(item: TopicItem): number {
  const rules = PRESENTATION[item.kind]
  const shown = picture(item)
  if (item.kind === 'image' && shown) return imageEstimate(item)
  // A Wikisource text's book (3:4) or page (4:5), the card's inner width (TopicFeedWork.vue).
  const work = item.work
    ? (columnWidth.value - 2 * 12 - 2) * (item.work.form === 'book' ? 4 / 3 : 5 / 4) + 12
    : 0
  const image = shown ? columnWidth.value * pictureRatio(item) + 12 : work
  return (
    image +
    (chip(item) ? 32 : 0) +
    // A quote's icon sits on its own row above the text.
    (item.kind === 'quote' ? 26 : 0) +
    2 * 12 +
    2 +
    // A Wikisource text's title is on its cover, not under it.
    (item.work ? 0 : Math.min(lines(item.title, 8.5), rules.titleLines) * 22) +
    // …and its author too.
    (item.work ? 0 : Math.min(lines(changeText(item), 7.5), rules.descriptionLines) * 22) +
    4 +
    22
  )
}

const columns = computed(() => {
  const cols = Array.from({ length: columnCount.value }, () => ({
    height: 0,
    items: [] as TopicItem[],
  }))
  for (const item of props.items) {
    const shortest = cols.reduce((a, b) => (b.height < a.height ? b : a))
    shortest.items.push(item)
    shortest.height += estimate(item) + GAP
  }
  return cols.map((col) => col.items)
})

/** Loading placeholders, staggered like a board. */
const SKELETON_HEIGHTS = [220, 140, 180, 260, 120, 200, 160, 240]
const skeletonColumns = computed(() => {
  const cols: number[][] = Array.from({ length: columnCount.value }, () => [])
  SKELETON_HEIGHTS.forEach((height, i) => cols[i % columnCount.value].push(height))
  return cols
})

/* ── The ⋯ menu: save, hide ─────────────────────────────────────────────── */

const { user, currentUserPageLists, toggleCurrentUserPageInList } = useConfig()

function isSaved(item: TopicItem): boolean {
  if (!item.pageTitle) return false
  const key = normalizeWikiPageTitleInput(item.pageTitle)
  return currentUserPageLists.value.readingList.includes(key)
}

/* Thanks sent from this board (a mock: nothing is sent). */
const thanked = ref(new Set<string>())

/**
 * A change: Thank (once) and Dismiss, as Lu's activity cards have it. Anything
 * else: Save, only for articles (the reading list holds pages) and only when
 * logged in, and Hide.
 */
function menuItems(item: TopicItem): MenuButtonItemData[] {
  if (item.kind === 'change') {
    const done = thanked.value.has(item.key)
    return [
      done
        ? { value: 'thank', label: 'Thanked', icon: cdxIconHeart, disabled: true }
        : { value: 'thank', label: 'Thank', icon: cdxIconHeartOutline },
      { value: 'hide', label: 'Dismiss', icon: cdxIconCheck },
    ]
  }
  const items: MenuButtonItemData[] = []
  if (item.pageTitle && user.value !== 'logged-out') {
    items.push(
      isSaved(item)
        ? { value: 'save', label: 'Remove from saved', icon: cdxIconBookmark }
        : { value: 'save', label: 'Save', icon: cdxIconBookmarkOutline },
    )
  }
  items.push({ value: 'hide', label: 'Hide', icon: cdxIconEyeClosed })
  return items
}

/** The ⋯ button's name: a quote's title is the whole quote, so it goes by its speaker. */
function menuLabel(item: TopicItem): string {
  if (item.kind === 'quote') return `More options for the quote by ${item.description}`
  return `More options for ${item.title}`
}

/* Hidden for this view of the board; the stub keeps the card's slot. */
const hidden = ref(new Set<string>())

function onMenuSelect(item: TopicItem, value: string | number | null): void {
  if (value === 'save' && item.pageTitle) {
    toggleCurrentUserPageInList('readingList', item.pageTitle, { prepend: true })
  }
  if (value === 'thank') thanked.value = new Set([...thanked.value, item.key])
  if (value === 'hide') hidden.value = new Set([...hidden.value, item.key])
}

function undoHide(item: TopicItem): void {
  const next = new Set(hidden.value)
  next.delete(item.key)
  hidden.value = next
}

/* ── Links ───────────────────────────────────────────────────────────────── */

const { navigateToWikiPrototype, resolveWikiPrototypeUrl } = useWikiPrototypeNavigation()

function target(item: TopicItem): string {
  return item.kind === 'edit' ? VISUAL_EDITOR_TEMPLATE_PATH : ARTICLE_PATH
}

function taskQuery(item: TopicItem) {
  return item.task ? { task: item.task } : undefined
}

function url(item: TopicItem): string | undefined {
  if (item.pageTitle) return resolveWikiPrototypeUrl(target(item), item.pageTitle, taskQuery(item)) ?? undefined
  return item.externalUrl
}

/** In-prototype cards navigate in place; modified clicks still open a new tab. */
function onClick(event: MouseEvent, item: TopicItem): void {
  if (!item.pageTitle) return
  if (event.defaultPrevented || event.button !== 0) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigateToWikiPrototype(target(item), item.pageTitle, taskQuery(item))
}
</script>

<template>
  <div ref="root" class="topic-feed" :aria-busy="loading">
    <CdxMessage v-if="error && !loading" type="error">{{ error }}</CdxMessage>

    <div v-else-if="loading" class="topic-feed__board" aria-hidden="true">
      <div v-for="(col, c) in skeletonColumns" :key="c" class="topic-feed__column">
        <div
          v-for="(height, i) in col"
          :key="i"
          class="topic-feed__skeleton"
          :style="{ height: `${height}px` }"
        />
      </div>
    </div>

    <div v-else class="topic-feed__board">
      <div v-for="(col, c) in columns" :key="c" class="topic-feed__column">
        <div
          v-for="item in col"
          :key="item.key"
          class="topic-feed__item"
          :class="{ 'topic-feed__item--text': !picture(item) }"
        >
          <div v-if="hidden.has(item.key)" class="topic-feed__hidden">
            <span>Hidden</span>
            <CdxButton weight="quiet" action="progressive" size="small" @click="undoHide(item)">
              Undo
            </CdxButton>
          </div>

          <template v-else>
            <CdxCard
              class="topic-feed__card"
              :class="{
                'topic-feed__card--edit': item.kind === 'edit',
                'topic-feed__card--change': item.kind === 'change',
                'topic-feed__card--quote': item.kind === 'quote',
                'topic-feed__card--read': item.kind === 'read',
                'topic-feed__card--image': item.kind === 'image' && !!picture(item),
                'topic-feed__card--work': !!item.work,
              }"
              :style="[clampStyle(item), overlayStyle(item)]"
              :url="url(item)"
              :target="item.pageTitle ? undefined : '_blank'"
              :rel="item.pageTitle ? undefined : 'noopener'"
              :thumbnail="picture(item) ? { url: picture(item)!.url } : null"
              :icon="item.kind === 'quote' ? cdxIconQuotes : undefined"
              thumbnail-position="block-start"
              @click="onClick($event, item)"
            >
              <template #title>
                <!-- CODEX+ CdxCard: a thumbnail is an image, so a text's book or page leads the title slot. -->
                <TopicFeedWork v-if="item.work" :title="item.title" :work="item.work" :seed="item.key" />
                <!-- CODEX+ CdxCard: no slot above the title, so a change's chips lead the title slot. -->
                <span v-if="chip(item)" class="topic-feed__chips">
                  <CdxInfoChip :status="chip(item)!.status">
                    {{ chip(item)!.label }}
                  </CdxInfoChip>
                </span>
                <span
                  class="topic-feed__title-text"
                  :class="{ 'topic-feed__visually-hidden': item.work }"
                  >{{ item.title
                  }}<template v-if="item.section"> →{{ item.section }}</template></span
                >
              </template>
              <template v-if="changeText(item)" #description>
                <ChangeSize :words="item.words" :delta="item.delta" />{{ sizeSeparator(item)
                }}{{ item.description }}
              </template>
              <template #supporting-text>
                <span class="topic-feed__supporting">
                  <span class="topic-feed__supporting-icon">
                    <CdxIcon :icon="supporting(item).icon" size="small" />
                  </span>
                  <span>{{ supporting(item).label }}</span>
                  <span v-if="item.ago" class="topic-feed__time">{{ item.ago }}</span>
                </span>
              </template>
            </CdxCard>

            <!-- A sibling of the card (a link can't hold a button), over its top corner. -->
            <CdxMenuButton
              class="topic-feed__menu"
              :menu-items="menuItems(item)"
              :weight="picture(item) ? 'normal' : 'quiet'"
              :selected="null"
              :aria-label="menuLabel(item)"
              @update:selected="onMenuSelect(item, $event)"
            >
              <CdxIcon :icon="cdxIconEllipsis" size="small" />
            </CdxMenuButton>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.topic-feed__board {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-75);
}

.topic-feed__column {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: var(--spacing-75);
  min-width: 0;
}

/* ── Rules per kind: line limits ─────────────────────────────────────────── */

.topic-feed__title-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: var(--topic-card-title-lines);
  overflow: hidden;
}

.topic-feed__card :deep(.cdx-card__text__description) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: var(--topic-card-description-lines);
  overflow: hidden;
}

/* ── The ⋯ menu ───────────────────────────────────────────────────────────── */

.topic-feed__item {
  position: relative;
}

/*
 * Out of the flow, so the card's text keeps its full width; 8px from the
 * card's top-right corner on every card. Over a picture (it overlaps its
 * corner) it's a framed button, so it reads on any image; over text it's
 * quiet, on the card's own background so the words under it don't show
 * through. On Vector it shows on hover or focus, and while its menu is open;
 * on touch (Minerva) always.
 */
.topic-feed__menu {
  position: absolute;
  top: var(--spacing-50);
  right: var(--spacing-50);
  z-index: 1;
}

.topic-feed__item--text .topic-feed__menu :deep(.cdx-button:not(:hover):not(:active)) {
  background-color: var(--background-color-base);
}

[data-skin='desktop'] .topic-feed__menu {
  opacity: 0;
}

[data-skin='desktop'] .topic-feed__item:is(:hover, :focus-within) .topic-feed__menu {
  opacity: 1;
}

/* A hidden card's stub: the card's outline, one line, with Undo. */
.topic-feed__hidden {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-50);
  padding: var(--spacing-50) var(--spacing-50) var(--spacing-50) var(--spacing-75);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  border-radius: var(--border-radius-base);
  color: var(--color-subtle);
  font-size: var(--font-size-small);
}

/*
 * CODEX+ CdxCard: a block-start thumbnail is always cropped to 16:9. A board
 * keeps each image's own shape, from its width and height.
 */
.topic-feed__card :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__image),
.topic-feed__card :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__placeholder) {
  aspect-ratio: var(--topic-card-ratio, 16 / 9);
}

/*
 * CODEX+ CdxThumbnail centres its picture. An article's square shows the part
 * the Image Service picked; it eases there if the answer comes after the picture.
 */
.topic-feed__card--read :deep(.cdx-thumbnail__image) {
  background-position: var(--topic-card-focus, center);
  transition: background-position var(--transition-duration-medium)
    var(--transition-timing-function-system);
}

@media (prefers-reduced-motion: reduce) {
  .topic-feed__card--read :deep(.cdx-thumbnail__image) {
    transition: none;
  }
}

/* CODEX+ CdxCard: no progressive supporting text. A suggestion's task reads as a call to action. */
.topic-feed__card--edit :deep(.cdx-card__text__supporting-text),
.topic-feed__card--edit .topic-feed__supporting-icon .cdx-icon {
  color: var(--color-progressive);
}

/* As the Home's change cards: chips on their own row above the title, in regular weight. */
.topic-feed__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-25);
  margin-bottom: var(--spacing-50);
  font-weight: var(--font-weight-normal);
}

/*
 * Without a picture a CdxCard is a row and its text only as wide as its words:
 * fill the card, so a change's or discussion's time reaches the right edge.
 */
.topic-feed__card :deep(.cdx-card__text) {
  flex-grow: 1;
  min-width: 0;
}

/* A change's description: its size (`ChangeSize`), then the editor's own words, in base colour. */
.topic-feed__card--change :deep(.cdx-card__text__description) {
  color: var(--color-base);
}

/*
 * A quote: Codex's card icon on its own row at the top, so the quote takes the
 * card's full width; the quote in regular base-coloured text, the speaker
 * under it in subtle grey (Codex's description colour).
 */
.topic-feed__card--quote.cdx-card {
  flex-direction: column;
}

.topic-feed__card--quote :deep(.cdx-card__icon) {
  margin: 0 0 var(--spacing-25);
}

.topic-feed__card--quote :deep(.cdx-card__text__title) {
  font-weight: var(--font-weight-normal);
  color: var(--color-base);
}

.topic-feed__card--quote :deep(.cdx-card__text__description) {
  color: var(--color-subtle);
}

/*
 * A Wikisource text: its book or page on top, where the other cards have their
 * picture, then its source. The title and author are on the cover, so the
 * card's own title and description are for screen readers.
 */
.topic-feed__card--work.cdx-card {
  flex-direction: column;
}

.topic-feed__card--work :deep(.cdx-card__text) {
  align-self: stretch;
}

.topic-feed__card--work :deep(.cdx-card__text__title) {
  display: block;
}

.topic-feed__card--work :deep(.cdx-card__text__description),
.topic-feed__visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* A suggestion's task is its call to action: bold, as Lu's cards have it. */
.topic-feed__card--edit .topic-feed__supporting > span:not(.topic-feed__supporting-icon) {
  font-weight: var(--font-weight-bold);
}

/*
 * As the Home's cards: when the label wraps, the icon stays with its first
 * line. The line runs the card's width so a time lands in the far corner; in a
 * narrow column the time moves to its own line rather than squeezing the label
 * into broken words.
 */
.topic-feed__supporting {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--spacing-25);
}

.topic-feed__supporting-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  height: 1lh;
}

/*
 * The label takes what's left beside its icon and wraps between words (card
 * text otherwise breaks anywhere); only the time moves down when they don't fit.
 */
.topic-feed__supporting > span:not(.topic-feed__supporting-icon, .topic-feed__time) {
  flex: 1 1 0;
  overflow-wrap: normal;
  word-break: normal;
}

/* CODEX+ CdxCard: no slot for a timestamp. On the label's last line, at the far end. */
.topic-feed__time {
  flex-shrink: 0;
  align-self: flex-end;
  margin-inline-start: auto;
  padding-inline-start: var(--spacing-50);
  white-space: nowrap;
}

/*
 * CODEX+ CdxCard: no full-bleed variant. A Commons card is its picture, edge to
 * edge and in its own shape, with no border (Codex's corner radius stays; a
 * focus ring stands in for the border's focus colour). Its text sits on the
 * image's colour, which carries on below the picture, so the overlay covers
 * at most the bottom quarter of the image.
 */
.topic-feed__card--image.cdx-card {
  overflow: clip;
  padding: 0;
  border-width: 0;
  background-color: var(--topic-image-overlay, var(--background-color-neutral-subtle));
  transition: background-color var(--transition-duration-medium) var(--transition-timing-function-system);
}

.topic-feed__card--image.cdx-card:focus-visible {
  outline: var(--border-width-thick) var(--border-style-base) var(--outline-color-progressive--focus);
  outline-offset: var(--border-width-thick);
}

.topic-feed__card--image :deep(.cdx-card__thumbnail.cdx-thumbnail) {
  margin: 0;
}

.topic-feed__card--image :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__image),
.topic-feed__card--image :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__placeholder) {
  border: 0;
  border-radius: 0;
}

/*
 * The overlay: full width (Codex aligns a card's parts to the start), pulled
 * up over the picture by a quarter of the image's height (a vertical margin's
 * percentage is of the card's width, hence × height / width), or by the fade at
 * least, on very wide images. Its colour fades in from transparent over
 * --spacing-400, so it grows out of the picture: an eased fade (an ease-in-out
 * sine in eleven stops, after Andreas Larsen's "easing gradients"), so it has
 * no visible edge where a linear one starts and stops; half of it is above
 * the text box, a near-invisible tail over the picture. It sits on a masked layer
 * behind the text, so the text isn't faded and the colour can ease in from
 * the neutral background.
 */
.topic-feed__card--image :deep(.cdx-card__text) {
  position: relative;
  isolation: isolate;
  align-self: stretch;
  flex-grow: 0;
  margin-top: min(calc(var(--topic-card-hw) * -25%), calc(-1 * var(--spacing-200)));
  padding: var(--spacing-200) var(--spacing-75) var(--spacing-75);
}

.topic-feed__card--image :deep(.cdx-card__text)::before {
  content: '';
  position: absolute;
  /* The fade's top half rises above the text box, over the picture. */
  inset: calc(-1 * var(--spacing-200)) 0 0;
  z-index: -1;
  background-color: var(--topic-image-overlay, var(--background-color-neutral-subtle));
  mask-image: linear-gradient(
    to bottom,
    rgb(0 0 0 / 0.000) calc(var(--spacing-400) * 0),
    rgb(0 0 0 / 0.024) calc(var(--spacing-400) * 0.1),
    rgb(0 0 0 / 0.095) calc(var(--spacing-400) * 0.2),
    rgb(0 0 0 / 0.206) calc(var(--spacing-400) * 0.3),
    rgb(0 0 0 / 0.345) calc(var(--spacing-400) * 0.4),
    rgb(0 0 0 / 0.500) calc(var(--spacing-400) * 0.5),
    rgb(0 0 0 / 0.655) calc(var(--spacing-400) * 0.6),
    rgb(0 0 0 / 0.794) calc(var(--spacing-400) * 0.7),
    rgb(0 0 0 / 0.905) calc(var(--spacing-400) * 0.8),
    rgb(0 0 0 / 0.976) calc(var(--spacing-400) * 0.9),
    rgb(0 0 0 / 1.000) calc(var(--spacing-400) * 1)
  );
  transition: background-color var(--transition-duration-medium) var(--transition-timing-function-system);
}

/* One colour for all its text, chosen for AA contrast on the overlay (`imageColor.ts`). */
.topic-feed__card--image :deep(.cdx-card__text__title),
.topic-feed__card--image :deep(.cdx-card__text__description),
.topic-feed__card--image :deep(.cdx-card__text__supporting-text),
.topic-feed__card--image :deep(.cdx-card__text__supporting-text .cdx-icon) {
  color: var(--topic-image-text, var(--color-base));
  transition: color var(--transition-duration-medium) var(--transition-timing-function-system);
}

/* CODEX+ No skeleton component in Codex: the card's outline, empty, as on the Home. */
.topic-feed__skeleton {
  box-sizing: border-box;
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-base);
}
</style>
