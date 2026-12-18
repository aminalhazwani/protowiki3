<script setup lang="ts">
/**
 * Production Minerva's bookmark feedback (`./useSaveFeedback`): the bottom
 * sheets — "added" after a save, "manage" (with Unsave) on a saved article —
 * over the dimmed page, and the "removed from your saved items" toast after
 * Unsave. Shared by the Production and tab bar variants; the first-save cue
 * that follows the "added" sheet is each variant's own (`NavUserMenu`,
 * `NavTabBar`).
 *
 * Also the shared look of the "Saved" tip (`.nav-saved-tip`), whichever
 * button it points at.
 */
import { computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CdxButton, CdxIcon, CdxPopover, CdxToast } from '@wikimedia/codex'
import { cdxIconClose, cdxIconSuccess } from '@wikimedia/codex-icons'

import { HOME_NAV_SAVED_PATH } from './navVariants'
import { useSaveFeedback } from './useSaveFeedback'
import { tabBarShown } from './useTabBar'

const props = withDefaults(
  defineProps<{
    /** Float the toast above the bottom tab bar rather than at the screen's foot. */
    aboveTabBar?: boolean
  }>(),
  { aboveTabBar: false },
)

const route = useRoute()
const { sheet, removedTitle, closeSheet, unsave, reset } = useSaveFeedback()

/** The sheet, as a `v-model:open` for Codex's Popover; closing it may play the first-save cue. */
const sheetOpen = computed({
  get: () => sheet.value !== null,
  set: (open) => {
    if (!open) closeSheet(true)
  },
})

// A new page (the sheet's "saved items" link, say): nothing carries over.
watch(
  () => route.fullPath,
  () => reset(),
)
</script>

<template>
  <CdxPopover v-model:open="sheetOpen" use-bottom-sheet="always" class="nav-save-sheet">
    <template #header>
      <template v-if="sheet?.mode === 'added'">
        <CdxIcon class="cdx-popover__header__icon nav-save-sheet__icon" :icon="cdxIconSuccess" />
        <div class="cdx-popover__header__title">
          {{ sheet.title }} added to
          <RouterLink :to="HOME_NAV_SAVED_PATH">saved items</RouterLink>.
        </div>
      </template>
      <div v-else class="cdx-popover__header__title">{{ sheet?.title }}</div>
      <div class="cdx-popover__header__button-wrapper">
        <CdxButton weight="quiet" aria-label="Close" @click="sheetOpen = false">
          <CdxIcon :icon="cdxIconClose" />
        </CdxButton>
      </div>
    </template>
    <p class="nav-save-sheet__text">Organize your saved item into a collection</p>
    <a
      v-if="sheet?.mode === 'manage'"
      href="#"
      class="nav-save-sheet__action nav-save-sheet__action--destructive"
      @click.prevent="unsave"
    >
      Unsave
    </a>
    <!-- Inert for now: just closes the sheet. -->
    <a href="#" class="nav-save-sheet__action" @click.prevent="sheetOpen = false">
      Create collection
    </a>
  </CdxPopover>

  <!--
    Production's note after Unsave. Standalone on <body>: a standalone toast
    otherwise joins any CdxToastContainer on the page (the article header has
    one), where it's laid out in the stack rather than where we put it.
  -->
  <CdxToast
    v-if="removedTitle !== null"
    class="nav-removed-toast"
    :class="{
      'nav-removed-toast--above-tab-bar': props.aboveTabBar,
      'nav-removed-toast--tab-bar-away': props.aboveTabBar && !tabBarShown,
    }"
    standalone
    target="body"
    auto-dismiss
    @user-dismissed="removedTitle = null"
    @auto-dismissed="removedTitle = null"
  >
    <strong>{{ removedTitle }}</strong> has been removed from your
    <RouterLink :to="HOME_NAV_SAVED_PATH">saved items</RouterLink>.
  </CdxToast>
</template>

<!-- The sheet, toast and tip are teleported out of their components, so these can't be scoped. -->
<style>
/*
 * CODEX+ Toast: production's "removed from your saved items" note has no icon,
 * and centred, smaller text (Codex's small text style).
 */
.nav-removed-toast .cdx-message__icon,
.nav-removed-toast .cdx-message__icon--vue {
  display: none;
}

.nav-removed-toast .cdx-message__content,
.nav-removed-toast .cdx-message__content > * {
  font-size: var(--font-size-small, 0.875rem);
  line-height: var(--line-height-small, 1.375rem);
}

/* No icon to clear (either side, for right-to-left). */
.nav-removed-toast .cdx-message__content {
  margin-inline: 0;
  text-align: center;
}

/*
 * With the tab bar, it floats above it: Codex's 16px gap, over the bar's 56px
 * (`--nav-tab-bar-height`, not in scope out here). While the bar is away it
 * drops by the bar's height to Codex's usual 16px from the foot, moving with
 * the bar's slide (its duration and strong ease-out). `translate`, so it
 * composes with Codex's centring `transform`; and not while Codex's own
 * enter / leave transition runs, which this would override.
 */
.cdx-toast.nav-removed-toast--above-tab-bar {
  bottom: calc(56px + var(--spacing-100, 16px));
}

.cdx-toast.nav-removed-toast--above-tab-bar:not([class*='cdx-toast-enter']):not(
    [class*='cdx-toast-leave']
  ) {
  transition: translate var(--transition-duration-medium, 250ms) cubic-bezier(0.23, 1, 0.32, 1);
}

.cdx-toast.nav-removed-toast--tab-bar-away {
  translate: 0 56px;
}

/* Reduced motion: the bar fades rather than slides; the toast just moves. */
@media (prefers-reduced-motion: reduce) {
  .cdx-toast.nav-removed-toast--above-tab-bar:not([class*='cdx-toast-enter']):not(
      [class*='cdx-toast-leave']
    ) {
    transition: none;
  }
}

.nav-save-sheet__icon.cdx-icon {
  color: var(--color-icon-success, #099979);
}

.nav-save-sheet__text {
  margin: 0;
}

/* Production: each action (Unsave, Create collection) sits under a rule. */
.nav-save-sheet__action {
  display: block;
  margin-top: var(--spacing-100, 16px);
  padding-top: var(--spacing-100, 16px);
  border-top: var(--border-width-base, 1px) var(--border-style-base, solid)
    var(--border-color-subtle, #c8ccd1);
}

/* CODEX+ Link: no destructive link in Codex; production's Unsave is red. */
.nav-save-sheet__action--destructive,
.nav-save-sheet__action--destructive:visited {
  color: var(--color-destructive, #bf3c2c);
}

.nav-save-sheet__action--destructive:hover {
  color: var(--color-destructive--hover, #9f3526);
}

.nav-save-sheet__action--destructive:active {
  color: var(--color-destructive--active, #612419);
}

/*
 * CODEX+ Popover: production's "Saved" tip is pale progressive blue, its arrow
 * too, and about 260px wide (the nearest size token, 256px). `width`, not
 * `max-width`: Codex sets an inline `max-width` from the space available.
 */
.cdx-popover.nav-saved-tip,
.nav-saved-tip .cdx-popover__arrow {
  background-color: var(--background-color-progressive-subtle, #f1f4fd);
}

.cdx-popover.nav-saved-tip {
  width: var(--size-1600, 256px);
}

/*
 * CODEX+ Popover: the arrow's base sits flush with the panel's outer edge, so
 * the panel's 1px border shows as a line across it. Moved 1px towards the
 * panel (the offset is inline, so a margin: only the side it's anchored to
 * counts, above or below), it covers the border and joins the panel.
 */
.nav-saved-tip .cdx-popover__arrow {
  margin-block: var(--border-width-base, 1px);
}
</style>
