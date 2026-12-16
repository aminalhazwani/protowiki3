<script setup lang="ts">
/**
 * The Home's title over its tabs — For You (the Home), a tab per open topic,
 * then + (Today) — styled as each skin's page tabs: Vector 2022's under the
 * title rule, Minerva's bold grey strip. Each tab keeps the URL's query
 * (`?skin=` and the like).
 *
 * A topic tab is a link (its title, truncated) and a small close button side by
 * side; a button can't sit inside a link. Closing the tab you're on moves to the
 * tab on its left.
 */
import { nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconAdd, cdxIconClose } from '@wikimedia/codex-icons'

import {
  HOME_PATH,
  TODAY_PATH,
  topicPath,
  topicTitleFromParam,
  TOPIC_PATH,
} from './homeRoutes'
import { useTopicTabs } from './useTopicTabs'

defineProps<{ title: string }>()

const route = useRoute()
const router = useRouter()

/* Minerva's tab row scrolls sideways: keep the current tab in view. */
const tabsEl = ref<HTMLElement | null>(null)

function revealCurrentTab(): void {
  const current = tabsEl.value?.querySelector('.home-page-header__tab--active')
  current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

onMounted(revealCurrentTab)
watch(() => route.fullPath, () => nextTick(revealCurrentTab))
const { topics, closeTopic } = useTopicTabs()

function isCurrent(path: string): boolean {
  return route.path.replace(/\/$/, '') === path
}

function isCurrentTopic(topic: string): boolean {
  return (
    route.path.startsWith(`${TOPIC_PATH}/`) &&
    topicTitleFromParam((route.params as { title?: string | string[] }).title) === topic
  )
}

function onClose(topic: string): void {
  const wasCurrent = isCurrentTopic(topic)
  const left = closeTopic(topic)
  if (!wasCurrent) return
  void router.push({ path: left ? topicPath(left) : HOME_PATH, query: route.query })
}
</script>

<template>
  <header class="home-page-header">
    <h1 class="home-page-header__title">{{ title }}</h1>
    <nav ref="tabsEl" class="home-page-header__tabs" aria-label="Page tabs">
      <RouterLink
        :to="{ path: HOME_PATH, query: route.query }"
        class="home-page-header__tab"
        :class="{ 'home-page-header__tab--active': isCurrent(HOME_PATH) }"
        :aria-current="isCurrent(HOME_PATH) ? 'page' : undefined"
      >
        For You
      </RouterLink>

      <span
        v-for="topic in topics"
        :key="topic"
        class="home-page-header__tab home-page-header__tab--topic"
        :class="{ 'home-page-header__tab--active': isCurrentTopic(topic) }"
      >
        <RouterLink
          :to="{ path: topicPath(topic), query: route.query }"
          class="home-page-header__topic-link"
          :title="topic"
          :aria-current="isCurrentTopic(topic) ? 'page' : undefined"
        >
          {{ topic }}
        </RouterLink>
        <CdxButton
          class="home-page-header__topic-close"
          weight="quiet"
          size="small"
          :aria-label="`Close ${topic}`"
          @click="onClose(topic)"
        >
          <CdxIcon :icon="cdxIconClose" size="small" />
        </CdxButton>
      </span>

      <RouterLink
        :to="{ path: TODAY_PATH, query: route.query }"
        class="home-page-header__tab home-page-header__tab--icon cdx-button cdx-button--fake-button cdx-button--fake-button--enabled cdx-button--weight-quiet cdx-button--action-default cdx-button--size-small cdx-button--icon-only"
        :class="{ 'home-page-header__tab--active': isCurrent(TODAY_PATH) }"
        :aria-current="isCurrent(TODAY_PATH) ? 'page' : undefined"
        aria-label="Explore a topic"
      >
        <CdxIcon :icon="cdxIconAdd" size="small" />
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
/* The gap `SpecialPageWrapper` leaves under its own header. */
.home-page-header {
  margin-bottom: var(--spacing-100);
}

/*
 * Serif on both skins, as in production: Vector 2022's `#firstHeading`, and on
 * Minerva GrowthExperiments forces it over Minerva's sans special-page titles
 * (`Homepage.less`, `.growthexperiments-homepage-mobile-summary`).
 */
.home-page-header__title {
  margin: 0;
  padding: 0;
  border-bottom: 1px solid var(--border-color-base);
  font-family: var(--font-family-serif);
  font-size: 1.8rem;
  font-weight: var(--font-weight-normal);
  line-height: 1.375;
  color: var(--color-base);
}

.home-page-header__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-100);
  border-bottom: 1px solid var(--border-color-subtle);
  font-family: var(--font-family-base);
  font-size: var(--font-size-small);
}

/* Vector 2022: blue link tabs; the current one is base-coloured over a 2px rule. */
.home-page-header__tab {
  margin-bottom: -1px;
  padding-block: var(--spacing-25);
  border-bottom: 2px solid transparent;
  color: var(--color-progressive);
  text-decoration: none;
}

.home-page-header__tab--active {
  border-bottom-color: var(--color-base);
  color: var(--color-base);
}

/*
 * Vector 2022 tab hover, as `ArticleHeader` has it: no text underline; the 2px
 * bar turns progressive-hover on every tab, selected included. Unselected text
 * takes the hover colour too; selected text stays base.
 */
[data-skin='desktop'] .home-page-header__tab:is(:hover, :focus-visible) {
  border-bottom-color: var(--color-progressive--hover);
  text-decoration: none;
}

[data-skin='desktop']
  .home-page-header__tab:not(.home-page-header__tab--active):is(:hover, :focus-visible) {
  color: var(--color-progressive--hover);
}

/*
 * The + tab is a small Codex quiet icon-only button (a link styled as one), 24px
 * square in every state, 16px from the tab before it like every tab. It sits
 * 7px above the row's bottom edge so its icon lines up with the text tabs. The
 * current-page underline is drawn under it with `::after`, where the text tabs
 * draw their 2px border, so nothing moves when the state changes.
 */
.home-page-header__tab--icon.cdx-button {
  position: relative;
  align-self: flex-end;
  margin-bottom: 6px;
  padding-block: 0;
  border: 0;
  overflow: visible;
}

/*
 * Hit area: the whole tab column, as tall as the text tabs (5px above the button
 * down to its bar) and as wide as the 32px button was, so the hover isn't lost
 * in the gap between the + and its bar.
 */
.home-page-header__tab--icon::before {
  content: '';
  position: absolute;
  top: -5px;
  right: -4px;
  bottom: -7px;
  left: -4px;
}

.home-page-header__tab--icon::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: -7px;
  left: 0;
  height: 2px;
  background-color: transparent;
}

.home-page-header__tab--icon.home-page-header__tab--active::after {
  background-color: var(--color-base);
}

[data-skin='desktop'] .home-page-header__tab--icon:is(:hover, :focus-visible)::after {
  background-color: var(--color-progressive--hover);
}

/* The + keeps the Codex quiet button's base colour, hovered or not. */
.home-page-header__tabs .home-page-header__tab--icon.cdx-button,
.home-page-header__tabs .home-page-header__tab--icon.cdx-button:is(:hover, :focus-visible) {
  color: var(--color-base);
  text-decoration: none;
}

/*
 * A topic tab: its link and close button in one tab, which carries the bar and
 * the hover. The title truncates at ~20 characters (the full title is the
 * link's tooltip); the close button is a small quiet Codex button (24px) with
 * a small (16px) icon like the +, centred in the row as the text is.
 */
.home-page-header__tab--topic {
  display: flex;
  align-items: center;
  gap: var(--spacing-25);
}

.home-page-header__topic-link {
  display: block;
  max-width: 20ch;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-page-header__topic-close.cdx-button {
  color: var(--color-base);
}

/* Minerva: GrowthExperiments' 1.7em title with no rule under it, then bold grey tabs. */
[data-skin='mobile'] .home-page-header__title {
  border-bottom: 0;
  font-size: 1.7rem;
}

/*
 * Minerva's column is narrow: the tabs stay on one row and it scrolls sideways
 * (no scrollbar) rather than wrapping. Scrolling clips what overflows, so the
 * row's rule is an inset shadow the tabs' 2px bars paint over, rather than a
 * border they overlap by 1px.
 */
[data-skin='mobile'] .home-page-header__tabs {
  flex-wrap: nowrap;
  overflow-x: auto;
  padding-top: var(--spacing-35);
  border-bottom: 0;
  box-shadow: inset 0 -1px 0 var(--border-color-subtle);
  scrollbar-width: none;
}

[data-skin='mobile'] .home-page-header__tab {
  flex-shrink: 0;
  margin-bottom: 0;
}

/* The + stays 7px above the row's bottom edge, where its bar lines up with the others. */
[data-skin='mobile'] .home-page-header__tab--icon.cdx-button {
  margin-bottom: 7px;
}

[data-skin='mobile'] .home-page-header__tab,
[data-skin='mobile'] .home-page-header__tab:hover {
  color: var(--color-subtle);
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

[data-skin='mobile'] .home-page-header__tab--active {
  border-bottom-color: var(--color-subtle);
}

[data-skin='mobile'] .home-page-header__tab--icon.home-page-header__tab--active::after {
  background-color: var(--color-subtle);
}

/* Minerva: the + and the topic tabs' × are grey like the tab labels. */
[data-skin='mobile'] .home-page-header__tabs .home-page-header__tab--icon.cdx-button,
[data-skin='mobile']
  .home-page-header__tabs
  .home-page-header__tab--icon.cdx-button:is(:hover, :focus-visible),
[data-skin='mobile'] .home-page-header__tabs .home-page-header__topic-close.cdx-button {
  color: var(--color-subtle);
}
</style>
