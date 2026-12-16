<script setup lang="ts">
/**
 * A topic's feed as a masonry board: vertical Codex cards (`CdxCard` with its
 * thumbnail on top) in as many columns as fit, two at least. Each card goes to
 * the shortest column so far, so reading order runs across the board, and the
 * columns end close to even.
 *
 * Cards keep their image's own shape (Codex crops a top thumbnail to 16:9), so
 * the columns get Pinterest's staggered rhythm. Articles and suggested edits
 * open in the prototype; items from other projects open on their wiki, in a new
 * tab.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { CdxCard, CdxIcon, CdxInfoChip, CdxMessage } from '@wikimedia/codex'
import {
  cdxIconLightbulb,
  cdxIconLogoWikibooks,
  cdxIconLogoWikimediaCommons,
  cdxIconLogoWikipedia,
  cdxIconLogoWikiquote,
  cdxIconLogoWikisource,
  cdxIconSpeechBubbles,
  cdxIconUserAvatar,
  type Icon,
} from '@wikimedia/codex-icons'

import { VISUAL_EDITOR_TEMPLATE_PATH } from '@/composables/webTemplatePaths'
import { useWikiPrototypeNavigation } from '@/composables/useWikiPrototypeNavigation'

import { ARTICLE_PATH } from './homeRoutes'
import type { TopicItem, TopicItemKind } from './topicFeed'

const props = defineProps<{
  items: readonly TopicItem[]
  loading?: boolean
  error?: string | null
}>()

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
function supporting(item: TopicItem): { label: string; icon: Icon } {
  if (item.kind === 'edit') return { label: item.taskLabel ?? 'Edit', icon: cdxIconLightbulb }
  if (item.kind === 'change') return { label: item.byline ?? 'Anonymous', icon: cdxIconUserAvatar }
  if (item.kind === 'discussion') return { label: item.byline ?? '', icon: cdxIconSpeechBubbles }
  return SOURCES[item.kind]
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

/** A card's height, near enough to pick the shortest column without measuring. */
function estimate(item: TopicItem): number {
  const image = item.image ? (columnWidth.value * item.image.height) / item.image.width + 12 : 0
  return (
    image +
    (item.chips?.length ? 32 : 0) +
    2 * 12 +
    2 +
    lines(item.title, 8.5) * 22 +
    lines(item.description, 7.5) * 22 +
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
        <CdxCard
          v-for="item in col"
          :key="item.key"
          class="topic-feed__card"
          :class="{
            'topic-feed__card--edit': item.kind === 'edit',
            'topic-feed__card--change': item.kind === 'change',
          }"
          :style="item.image ? { '--topic-card-ratio': `${item.image.width} / ${item.image.height}` } : undefined"
          :url="url(item)"
          :target="item.pageTitle ? undefined : '_blank'"
          :rel="item.pageTitle ? undefined : 'noopener'"
          :thumbnail="item.image ? { url: item.image.url } : null"
          thumbnail-position="block-start"
          @click="onClick($event, item)"
        >
          <template #title>
            <!-- CODEX+ CdxCard: no slot above the title, so a change's chips lead the title slot. -->
            <span v-if="item.chips?.length" class="topic-feed__chips">
              <CdxInfoChip
                v-for="chip in item.chips"
                :key="chip.label"
                :status="chip.status"
                :icon="chip.icon"
              >
                {{ chip.label }}
              </CdxInfoChip>
            </span>
            {{ item.title }}
          </template>
          <template v-if="item.description" #description>{{ item.description }}</template>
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

/*
 * CODEX+ CdxCard: a block-start thumbnail is always cropped to 16:9. A board
 * keeps each image's own shape, from its width and height.
 */
.topic-feed__card :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__image),
.topic-feed__card :deep(.cdx-card__thumbnail.cdx-thumbnail .cdx-thumbnail__placeholder) {
  aspect-ratio: var(--topic-card-ratio, 16 / 9);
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

/* A change's description is its edit summary: the editor's own words, in base colour. */
.topic-feed__card--change :deep(.cdx-card__text__description) {
  color: var(--color-base);
  font-style: italic;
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

/* CODEX+ No skeleton component in Codex: the card's outline, empty, as on the Home. */
.topic-feed__skeleton {
  box-sizing: border-box;
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-base);
}
</style>
