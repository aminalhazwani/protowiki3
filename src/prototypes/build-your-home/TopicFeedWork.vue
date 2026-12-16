<script setup lang="ts">
/**
 * A Wikisource text drawn as the thing it is, on a stage at the top of its
 * card: a book (cover, spine, depth, a soft shadow, after Stripe Press's book
 * objects) for a whole, long work, or a document page (a sheet with a folded
 * corner and its opening lines) for a short text or one part of a work.
 * Which one is `TopicWork.form`, decided in `topicFeed.ts`.
 *
 * Drawn with CSS only. Decorative (`aria-hidden`): the card names the work.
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

/** Widths of a page's stand-in lines when its text didn't load, ragged like prose. */
const PLACEHOLDER_LINES = [100, 92, 97, 88, 95, 60, 0, 94, 98, 80]
</script>

<template>
  <span class="topic-work" :class="`topic-work--${work.form}`" aria-hidden="true">
    <span v-if="work.form === 'book'" class="topic-work__book" :style="coverStyle">
      <span class="topic-work__spine">
        <span class="topic-work__spine-title">{{ title }}</span>
      </span>
      <span class="topic-work__pages" />
      <span class="topic-work__cover">
        <span class="topic-work__cover-title">{{ title }}</span>
        <span class="topic-work__rule" />
        <span v-if="work.author" class="topic-work__cover-author">{{ work.author }}</span>
      </span>
    </span>

    <span v-else class="topic-work__paper">
      <span class="topic-work__sheet">
        <span v-if="work.partOf" class="topic-work__running-head">{{ work.partOf }}</span>
        <span class="topic-work__sheet-title">{{ title }}</span>
        <span v-if="work.author" class="topic-work__sheet-author">{{ work.author }}</span>
        <span v-if="work.opening" class="topic-work__lines">{{ work.opening }}</span>
        <span v-else class="topic-work__lines topic-work__lines--placeholder">
          <span
            v-for="(w, i) in PLACEHOLDER_LINES"
            :key="i"
            class="topic-work__line"
            :style="{ width: `${w}%` }"
          />
        </span>
      </span>
    </span>
  </span>
</template>

<style scoped>
/*
 * The stage: the card's top, edge to edge like the other cards' pictures,
 * square, so the board can place it without measuring (see `estimate`).
 */
.topic-work {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  aspect-ratio: 1;
  perspective: 1000px;
  background-color: var(--background-color-neutral-subtle);
  font-weight: var(--font-weight-normal);
}

/* ── A book ──────────────────────────────────────────────────────────────── */

.topic-work__book {
  --topic-work-depth: 18px;
  position: relative;
  height: 84%;
  aspect-ratio: 7 / 10;
  transform-style: preserve-3d;
  /* Turned a little, so its spine shows. */
  transform: rotateY(24deg);
  transition: transform var(--transition-duration-medium) var(--transition-timing-function-system);
}

/* Its shadow on the stage's floor. */
.topic-work__book::after {
  content: '';
  position: absolute;
  right: 4%;
  bottom: -6px;
  left: -10%;
  height: 12px;
  border-radius: 50%;
  background-color: var(--box-shadow-color-base);
  opacity: 0.6;
  filter: blur(6px);
  transform: translateZ(calc(var(--topic-work-depth) * -1)) rotateX(90deg);
  transform-origin: bottom;
}

.topic-work__cover,
.topic-work__spine,
.topic-work__pages {
  position: absolute;
  box-sizing: border-box;
  backface-visibility: hidden;
}

.topic-work__cover {
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-50);
  padding: var(--spacing-75) var(--spacing-50) var(--spacing-75) var(--spacing-75);
  border-radius: 1px var(--border-radius-base) var(--border-radius-base) 1px;
  background-color: var(--topic-work-cover);
  /*
   * The hinge: a crease a few pixels in from the spine, then a soft sheen
   * across the board.
   */
  background-image:
    linear-gradient(
      90deg,
      rgb(0 0 0 / 12%) 0,
      rgb(255 255 255 / 14%) 3%,
      transparent 6%,
      rgb(0 0 0 / 8%) 7.5%,
      transparent 10%
    ),
    linear-gradient(115deg, rgb(255 255 255 / 18%), transparent 45%);
  /* A light lift off the stage, deeper than Codex's flat card shadows. */
  box-shadow:
    0 1px 2px rgb(0 0 0 / 10%),
    0 8px 16px -6px rgb(0 0 0 / 22%);
  color: var(--topic-work-ink);
  overflow: hidden;
}

/* Block quote style: serif, medium. */
.topic-work__cover-title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  flex-shrink: 0;
  overflow: hidden;
  font-family: var(--font-family-serif);
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-medium);
  /* Long words hyphenate rather than break anywhere (the card's text does). */
  hyphens: auto;
  overflow-wrap: normal;
  word-break: normal;
}

.topic-work__rule {
  flex-shrink: 0;
  width: var(--spacing-150);
  border-top: var(--border-width-thick) var(--border-style-base) var(--topic-work-accent);
}

/* Small style; at the cover's foot. */
.topic-work__cover-author {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  margin-top: auto;
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-small);
}

/* The spine: turned back from the cover's left edge, a shade deeper than it. */
.topic-work__spine {
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--topic-work-depth);
  height: 100%;
  background-color: color-mix(in srgb, var(--topic-work-cover), var(--topic-work-ink) 22%);
  background-image: linear-gradient(90deg, rgb(0 0 0 / 10%), transparent 40%, rgb(0 0 0 / 6%));
  color: var(--topic-work-ink);
  transform: rotateY(-90deg);
  transform-origin: left;
  overflow: hidden;
}

/* Small style, set down the spine. */
.topic-work__spine-title {
  max-height: 86%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  writing-mode: vertical-rl;
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-small);
}

/* The page block's edge, on the far side: seen as the book turns to face you. */
.topic-work__pages {
  top: 2%;
  right: 0;
  width: var(--topic-work-depth);
  height: 96%;
  background-color: var(--background-color-base);
  background-image: repeating-linear-gradient(
    90deg,
    var(--border-color-subtle) 0 1px,
    transparent 1px 3px
  );
  transform: rotateY(90deg);
  transform-origin: right;
}

/* ── A document page ─────────────────────────────────────────────────────── */

/* The page rises from the stage's foot, cut off there, as a PDF preview shows a first page. */
.topic-work--document {
  align-items: flex-end;
  overflow: hidden;
}

/* The sheet's outline and shadow follow its folded corner (a box-shadow would be clipped). */
.topic-work__paper {
  --topic-work-fold: var(--spacing-150);
  width: 76%;
  height: 88%;
  min-width: 0;
  filter: drop-shadow(0 0 0.5px var(--border-color-base)) drop-shadow(0 4px 6px rgb(0 0 0 / 12%));
  transition: transform var(--transition-duration-medium) var(--transition-timing-function-system);
}

.topic-work__sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  height: 100%;
  padding: var(--spacing-100) var(--spacing-75) 0;
  background-color: var(--background-color-base);
  clip-path: polygon(
    0 0,
    calc(100% - var(--topic-work-fold)) 0,
    100% var(--topic-work-fold),
    100% 100%,
    0 100%
  );
  color: var(--color-base);
  overflow: hidden;
}

/* The fold: the corner turned down onto the page. */
.topic-work__sheet::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: var(--topic-work-fold);
  height: var(--topic-work-fold);
  background-image: linear-gradient(
    to bottom left,
    transparent 50%,
    var(--topic-work-fold-color, var(--background-color-interactive)) 50%
  );
  box-shadow: -1px 1px 2px rgb(0 0 0 / 8%);
}

/*
 * In dark, the page one step lighter than its stage (the base background would
 * sit darker than it), and its fold lighter still.
 */
[data-theme='dark'] .topic-work__sheet {
  --topic-work-fold-color: var(--border-color-subtle);
  background-color: var(--background-color-neutral);
}

/* Small style, subtle, with a rule under it: a running head, as a printed page has. */
.topic-work__running-head {
  flex-shrink: 0;
  margin: calc(var(--spacing-50) * -1) var(--topic-work-fold) var(--spacing-50) 0;
  padding-bottom: var(--spacing-25);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-subtle);
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-small);
}

/* Block quote style: serif, medium. */
.topic-work__sheet-title {
  flex-shrink: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  padding-right: var(--spacing-50);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-medium);
  overflow-wrap: break-word;
}

/* Small style, subtle. */
.topic-work__sheet-author {
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-subtle);
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-small);
}

/* The opening lines (a poem keeps its breaks), fading out at the page's foot. */
.topic-work__lines {
  flex: 1 1 0;
  min-height: 0;
  margin-top: var(--spacing-50);
  overflow: hidden;
  white-space: pre-line;
  color: var(--color-base);
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-small);
  -webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent);
  mask-image: linear-gradient(to bottom, #000 55%, transparent);
}

.topic-work__lines--placeholder {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-50);
  padding-top: var(--spacing-25);
}

.topic-work__line {
  flex-shrink: 0;
  height: var(--spacing-35);
  border-radius: var(--border-radius-pill);
  background-color: var(--background-color-interactive);
}

/* ── On hover: the book turns to face you, the page lifts ────────────────── */

@media (prefers-reduced-motion: no-preference) {
  .cdx-card:hover .topic-work__book,
  .cdx-card:focus-visible .topic-work__book {
    transform: rotateY(8deg);
  }

  .cdx-card:hover .topic-work__paper,
  .cdx-card:focus-visible .topic-work__paper {
    transform: translateY(calc(var(--spacing-25) * -1));
  }
}
</style>
