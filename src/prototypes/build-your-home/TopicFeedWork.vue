<script setup lang="ts">
/**
 * A Wikisource text's picture, in the place a card's thumbnail takes: a book
 * cover, seen from the front, for a whole, long work, or a page with a folded
 * corner for a short text or one part of a work. Which one is
 * `TopicWork.form`, decided in `topicFeed.ts`. Only the title is on it; the
 * card's text below names the work, its author and its source.
 *
 * Flat, drawn with CSS and Codex tokens. Decorative (`aria-hidden`).
 */
import { computed } from 'vue'

import type { TopicWork } from './topicFeed'

const props = defineProps<{
  title: string
  work: TopicWork
  /** What picks the cover's colour: the page, so two editions of one work differ. */
  seed?: string
}>()

/**
 * Codex's presentational colour options. Each hue's background and text
 * tokens are made to pair, and both follow the theme: a pale cover with a deep
 * title in light, a deep cover with a pale title in dark.
 */
const HUES = [
  'red',
  'orange',
  'yellow',
  'lime',
  'green',
  'blue',
  'purple',
  'pink',
  'maroon',
] as const

/** A stable hash, so a title keeps its colour from one visit to the next. */
function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0
  return h
}

const coverStyle = computed(() => {
  const hue = HUES[hash(props.seed ?? props.title) % HUES.length]
  return {
    '--topic-work-cover': `var(--background-color-option-${hue})`,
    '--topic-work-ink': `var(--color-option-${hue})`,
    '--topic-work-accent': `var(--border-color-option-${hue})`,
  }
})

/** A page's lines of text, as grey bars: ragged like prose. */
const LINES = [100, 94, 98, 90, 96, 62, 0, 97, 92, 99, 85]
</script>

<template>
  <span class="topic-work" :class="`topic-work--${work.form}`" aria-hidden="true">
    <span v-if="work.form === 'book'" class="topic-work__cover" :style="coverStyle">
      <span class="topic-work__title">{{ title }}</span>
    </span>

    <span v-else class="topic-work__page">
      <span class="topic-work__title">{{ title }}</span>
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
 * As Codex's thumbnail placeholder: a subtle field with a hairline border,
 * square, so the board can place the card without measuring (see `estimate`).
 */
.topic-work {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  aspect-ratio: 1;
  margin-bottom: var(--spacing-75);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-interactive-subtle);
  font-weight: var(--font-weight-normal);
}

/* Block quote style (serif, medium): the title, as on a title page. */
.topic-work__title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-family: var(--font-family-serif);
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-medium);
  hyphens: auto;
  overflow-wrap: normal;
  word-break: normal;
}

/* ── A book: its front cover, with a spine band ──────────────────────────── */

.topic-work__cover {
  display: flex;
  box-sizing: border-box;
  height: 84%;
  aspect-ratio: 3 / 4;
  padding: var(--spacing-75) var(--spacing-50) var(--spacing-75) var(--spacing-75);
  border: var(--border-width-base) var(--border-style-base) var(--topic-work-accent);
  border-left-width: var(--spacing-50);
  border-radius: var(--border-radius-base);
  background-color: var(--topic-work-cover);
  color: var(--topic-work-ink);
}

.topic-work__cover .topic-work__title {
  -webkit-line-clamp: 4;
  align-self: flex-start;
}

/* ── A document: a page with a folded corner ─────────────────────────────── */

.topic-work__page {
  --topic-work-fold: var(--spacing-150);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-75);
  box-sizing: border-box;
  height: 84%;
  aspect-ratio: 3 / 4;
  padding: var(--spacing-75);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: var(--border-radius-base);
  border-top-right-radius: 0;
  background-color: var(--background-color-base);
  color: var(--color-base);
  overflow: hidden;
}

/* The fold: the corner turned down, a triangle cut across by its crease. */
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
    var(--background-color-interactive-subtle) 50%,
    var(--background-color-interactive) 50%
  );
}

.topic-work__page .topic-work__title {
  flex-shrink: 0;
  -webkit-line-clamp: 3;
  padding-right: var(--spacing-100);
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
  border-radius: var(--border-radius-pill);
  background-color: var(--background-color-interactive);
}
</style>
