<script setup lang="ts">
/**
 * A Wikisource text's picture, filling the place a card's thumbnail takes: a
 * book cover, seen from the front, for a whole, long work, or a page with a
 * folded corner for a short text or one part of a work. Which one is
 * `TopicWork.form`, decided in `topicFeed.ts`. Its title and author are on
 * it, so the card's text below names only the source.
 *
 * Flat, drawn with CSS and Codex tokens. Decorative (`aria-hidden`).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import type { TopicWork } from './topicFeed'

const props = defineProps<{
  title: string
  work: TopicWork
  /** What picks the cover's shade: the page, so two editions of one work differ. */
  seed?: string
}>()

/**
 * Codex's neutral greys, so a book reads as a quiet object rather than a
 * colour swatch. Covers vary between the two neutral backgrounds and the three
 * lighter spine greys from the border ramp; the title is always the base text colour.
 * All follow the theme (pale covers with dark text in light, the reverse in
 * dark).
 */
const SHADES = [
  { cover: 'background-color-neutral-subtle', accent: 'border-color-subtle' },
  { cover: 'background-color-neutral-subtle', accent: 'border-color-base' },
  { cover: 'background-color-neutral', accent: 'border-color-subtle' },
  { cover: 'background-color-neutral', accent: 'border-color-base' },
  { cover: 'background-color-neutral', accent: 'border-color-interactive' },
] as const

/** A stable hash, so a title keeps its shade from one visit to the next. */
function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0
  return h
}

const coverStyle = computed(() => {
  const shade = SHADES[hash(props.seed ?? props.title) % SHADES.length]
  return {
    '--topic-work-cover': `var(--${shade.cover})`,
    '--topic-work-ink': 'var(--color-base)',
    '--topic-work-accent': `var(--${shade.accent})`,
  }
})

/*
 * The title at body size; one too long for the cover (or the page), beside its
 * byline, ends in an ellipsis on its last whole line.
 */
const titleEl = ref<HTMLElement | null>(null)
const clampLines = ref<number | null>(null)

const titleStyle = computed(() =>
  clampLines.value ? { '-webkit-line-clamp': String(clampLines.value) } : {},
)

const overflows = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1

async function fit(): Promise<void> {
  clampLines.value = null
  await nextTick()
  const el = titleEl.value
  if (!el || !el.clientHeight || !overflows(el)) return
  clampLines.value = Math.max(
    1,
    Math.floor(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
  )
}

// Again when the column changes width (the cover with it) or the title changes.
let observer: ResizeObserver | null = null
let lastWidth = 0
onMounted(() => {
  fit()
  const box = titleEl.value?.parentElement
  if (!box) return
  observer = new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - lastWidth) < 1) return
    lastWidth = entry.contentRect.width
    fit()
  })
  observer.observe(box)
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => [props.title, props.work.form], fit)

/** The author, and for a part the work it's from. */
const byline = computed(() =>
  [props.work.author, props.work.partOf && `from ${props.work.partOf}`].filter(Boolean).join(' · '),
)

/** A page's text, as grey bars: one paragraph, ragged like prose. */
const LINES = [100, 94, 98, 90, 96, 62]
</script>

<template>
  <span class="topic-work" :class="`topic-work--${work.form}`" aria-hidden="true">
    <span v-if="work.form === 'book'" class="topic-work__cover" :style="coverStyle">
      <span ref="titleEl" class="topic-work__title" :style="titleStyle">{{ title }}</span>
      <span v-if="byline" class="topic-work__byline">{{ byline }}</span>
    </span>

    <span v-else class="topic-work__page">
      <span ref="titleEl" class="topic-work__title" :style="titleStyle">{{ title }}</span>
      <span v-if="byline" class="topic-work__byline">{{ byline }}</span>
      <span class="topic-work__lines">
        <span
          v-for="(w, i) in LINES"
          :key="i"
          class="topic-work__line"
          :style="{ width: `${w}%` }"
        />
      </span>
    </span>
  </span>
</template>

<style scoped>
/*
 * The card's picture: its full width, in a fixed shape (a book 3:4, a page
 * 4:5) so the board can place the card without measuring (see `estimate` in
 * TopicFeed.vue). The cover or page sits in it tilted, a book to the left and a
 * page to the right, scaled so its turned corners stay inside:
 * 1 / (cos θ + (height / width) · sin θ).
 */
.topic-work {
  --topic-work-tilt: 4deg;
  position: relative;
  display: block;
  margin-bottom: var(--spacing-75);
  font-weight: var(--font-weight-normal);
}

.topic-work--book {
  aspect-ratio: 3 / 4;
}

.topic-work--document {
  aspect-ratio: 4 / 5;
}

.topic-work__cover,
.topic-work__page {
  position: absolute;
  inset: 0;
}

.topic-work__cover {
  transform: rotate(calc(var(--topic-work-tilt) * -1))
    scale(calc(1 / (cos(var(--topic-work-tilt)) + 4 / 3 * sin(var(--topic-work-tilt)))));
}

.topic-work__page {
  transform: rotate(var(--topic-work-tilt))
    scale(calc(1 / (cos(var(--topic-work-tilt)) + 5 / 4 * sin(var(--topic-work-tilt)))));
}

/*
 * The title in the system sans, bold at body size, spaced as the cards' own
 * text. It may shrink (to its ellipsis) so the byline always shows.
 */
.topic-work__title {
  display: -webkit-box;
  flex: 0 1 auto;
  -webkit-box-orient: vertical;
  min-height: 0;
  overflow: hidden;
  font-family: var(--font-family-system-sans);
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-small);
  /* Long words hyphenate; one that still can't fit breaks rather than spill. */
  hyphens: auto;
  overflow-wrap: break-word;
  word-break: normal;
}

/*
 * The byline: small, in the system sans, set tight (Codex's tightest line
 * height), always whole (the title gives way to it, then the page's lines).
 */
.topic-work__byline {
  flex-shrink: 0;
  font-family: var(--font-family-system-sans);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-x-small);
}

/* ── A book: its front cover, with a spine band ──────────────────────────── */

.topic-work__cover {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-50);
  box-sizing: border-box;
  padding: var(--spacing-75);
  border: var(--border-width-base) var(--border-style-base) var(--topic-work-accent);
  border-left-width: var(--spacing-75);
  border-radius: 0;
  background-color: var(--topic-work-cover);
  color: var(--topic-work-ink);
}

/* On a cover, the author at its foot. */
.topic-work__cover .topic-work__byline {
  margin-top: auto;
}

/* ── A document: a page with a folded corner ─────────────────────────────── */

.topic-work__page {
  --topic-work-fold: var(--spacing-125);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100);
  box-sizing: border-box;
  padding: var(--spacing-125) var(--spacing-100);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: 0;
  background-color: var(--background-color-base);
  color: var(--color-base);
  overflow: hidden;
}

/* The fold: the corner turned down (the card shows past it), cut across by its crease. */
.topic-work__page::after {
  content: '';
  position: absolute;
  top: -1px;
  right: -1px;
  width: var(--topic-work-fold);
  height: var(--topic-work-fold);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-left: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  background-image: linear-gradient(
    to bottom left,
    var(--background-color-base) 50%,
    var(--background-color-interactive) 50%
  );
}

/*
 * On a page, the title comes first, clear of the fold, the author under it in
 * subtle grey; the lines fill what's left.
 */
.topic-work__page .topic-work__title {
  padding-right: max(0px, calc(var(--topic-work-fold) - var(--spacing-100)));
}

.topic-work__page .topic-work__byline {
  margin-top: calc(var(--spacing-75) * -1);
  color: var(--color-subtle);
}

.topic-work__lines {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: var(--spacing-50);
  min-height: 0;
  overflow: hidden;
}

.topic-work__line {
  flex-shrink: 0;
  height: var(--spacing-35);
  border-radius: 0;
  background-color: var(--background-color-interactive);
}
</style>
