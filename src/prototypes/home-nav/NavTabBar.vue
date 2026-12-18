<script setup lang="ts">
/**
 * "Home in tab bar" variant: Home · Saved · Search, fixed to the bottom of
 * every page (Figma T419358-Home, nodes 2221:72507 default and 2221:72686
 * Home selected). Home and Saved open their pages (and show as selected
 * there); Search opens Minerva's search. It slides away while the reader
 * scrolls down and back as soon as they scroll up (`./useHideOnScroll`).
 * At the end of the page it sits in its own slot under the footer and
 * scrolls in with it, as if it were the page's last block.
 *
 * Icons are `--color-icon-notice`, the selected one `--color-base`. Selected
 * tabs fill in: Home with the design's full house, Saved with Codex's
 * bookmark list. Unselected Saved is the design's empty "saved pages" icon,
 * drawn from Codex's bookmark list so the swap doesn't shift. Both custom
 * icons are SVGs in `./assets`, painted in the current colour through a CSS
 * mask, since Codex has neither.
 *
 * Saving an article echoes production (`./useSaveFeedback`): a bottom sheet
 * confirms it, with the bar out of the way; closing the sheet brings the bar
 * back and, the first time, a "Saved" tip points at its Saved button. In
 * "Home in tab bar 2" the Saved icon flashes filled instead, also the first time.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon, CdxPopover, CdxToast } from '@wikimedia/codex'
import {
  cdxIconBookmarkList,
  cdxIconClose,
  cdxIconHome,
  cdxIconSearch,
  cdxIconSuccess,
  type Icon,
} from '@wikimedia/codex-icons'

import MobileSearchOverlay from '@/components/search/MobileSearchOverlay.vue'
import { useConfig } from '@/composables/useConfig'

import fullHouseSvg from './assets/full-house.svg'
import savedPagesOutlineSvg from './assets/saved-pages-outline.svg'
import { HOME_NAV_HOME_PATH, HOME_NAV_SAVED_PATH, useNavVariant } from './navVariants'
import { useHideOnScroll } from './useHideOnScroll'
import { useSaveFeedback } from './useSaveFeedback'

/** An SVG at its own size (`width` × `height`), centred in the 20px icon box. */
interface CustomIcon {
  src: string
  width: number
  height: number
  /** Mirror in right-to-left text, as Codex's `shouldFlip`. */
  flip?: boolean
}

interface TabItem {
  id: 'home' | 'saved' | 'search'
  label: string
  icon: Icon | CustomIcon
  /** Icon while selected, when it changes. */
  selectedIcon?: Icon | CustomIcon
}

const FULL_HOUSE: CustomIcon = { src: fullHouseSvg, width: 20, height: 20 }
/* Flips like the Codex bookmark list it swaps with. */
const SAVED_PAGES_OUTLINE: CustomIcon = { src: savedPagesOutlineSvg, width: 20, height: 20, flip: true }

const TABS: TabItem[] = [
  { id: 'home', label: 'Home', icon: cdxIconHome, selectedIcon: FULL_HOUSE },
  { id: 'saved', label: 'Saved', icon: SAVED_PAGES_OUTLINE, selectedIcon: cdxIconBookmarkList },
  { id: 'search', label: 'Search', icon: cdxIconSearch },
]

const route = useRoute()
const router = useRouter()
const { lang } = useConfig()
const { variant } = useNavVariant()

const searchOpen = ref(false)

const hidden = useHideOnScroll(ref(true))

/* ── The article bookmark: production's sheets (saved / Unsave), then the "Saved" tip or flash ── */

const { sheet, tipOpen, closeSheet, takeFirstTip } = useSaveFeedback()

/** The bar's slide (`--transition-duration-medium`), and a little to settle. */
const SLIDE_MS = 300
/** The tip or flash, waiting for the bar to slide in. */
let followUpTimer = 0

/** The sheet, as a `v-model:open` for Codex's Popover; closing it may lead to the tip or flash. */
const sheetOpen = computed({
  get: () => sheet.value !== null,
  set: (open) => {
    if (!open) onSheetClosed(true)
  },
})

/**
 * The article just unsaved, for production's "removed from your saved items"
 * toast; `null` when it's gone. The toast floats just above the bar.
 */
const removedTitle = ref<string | null>(null)

/** The bar is out of the way under a sheet. */
const barAway = computed(() => sheetOpen.value)

/** Unsave from the manage sheet, close it (the bar comes back), and say so. */
function onUnsave(): void {
  const closing = sheet.value
  if (closing?.mode !== 'manage') return
  closing.unsave()
  onSheetClosed(false)
  removedTitle.value = closing.title
}

/** The removed toast went, on its own or dismissed. */
function onRemovedToastGone(): void {
  removedTitle.value = null
}

// Saving again (or anything else in a sheet) replaces the toast and any flash.
watch(sheetOpen, (open) => {
  if (!open) return
  removedTitle.value = null
  stopFlash()
})

/**
 * The sheet closed. With `followUp`, after the first save, once the bar has
 * slid in: the "Saved" tip, placed against where the bar rests — or, in
 * "Home in tab bar 2", the flash, so the slide and the flash play one after
 * the other.
 */
function onSheetClosed(followUp: boolean): void {
  const closed = closeSheet()
  // The bar comes back — even if the reader had scrolled it away before saving.
  hidden.value = false
  window.clearTimeout(followUpTimer)
  if (!followUp || closed?.mode !== 'added' || !takeFirstTip()) return
  followUpTimer = window.setTimeout(
    variant.value === 'tab-bar-2' ? flashSaved : () => (tipOpen.value = true),
    SLIDE_MS,
  )
}

/*
 * "Home in tab bar 2": one slow flash to show where saves go — first save
 * only, as it stands in for the "Saved" tip. Once the
 * bar has slid back in, Saved fades to filled, holds it a second, then slowly
 * fades back to the outline. Opacity only (a crossfade between the
 * outline and the filled icon stacked on it, which share their silhouette), so
 * it stays on the compositor and needs no reduced-motion variant: nothing
 * moves. Web Animations, so a new save or a page change can cancel it.
 */
/** Outline to filled (`ease`, a colour-like change). */
const FLASH_IN_MS = 200
/** Held filled. */
const FLASH_HOLD_MS = 1000
/** The slow fade back to the outline. */
const FLASH_OUT_MS = 500
const FLASH_MS = FLASH_IN_MS + FLASH_HOLD_MS + FLASH_OUT_MS
/** Filled icon's opacity at each offset; the outline does the opposite. */
const FLASH_FRAMES: [offset: number, filled: number][] = [
  [0, 0],
  [FLASH_IN_MS / FLASH_MS, 1],
  [(FLASH_IN_MS + FLASH_HOLD_MS) / FLASH_MS, 1],
  [1, 0],
]

const flashing = ref(false)
let flashAnimations: Animation[] = []

function stopFlash(): void {
  for (const animation of flashAnimations) animation.cancel()
  flashAnimations = []
  flashing.value = false
}

function flashSaved(): void {
  stopFlash()
  const button = savedButton.value?.$el as HTMLElement | undefined
  const filled = button?.querySelector<HTMLElement>('.nav-tab-bar__flash-filled')
  const outline = button?.querySelector<HTMLElement>('.nav-tab-bar__flash-outline')
  // No filled layer while Saved is the current page: it's filled already.
  if (!filled || !outline) return
  const frames = (layer: 'filled' | 'outline'): Keyframe[] =>
    FLASH_FRAMES.map(([offset, opacity]) => ({
      offset,
      opacity: layer === 'filled' ? opacity : 1 - opacity,
      easing: 'ease',
    }))
  flashing.value = true
  hidden.value = false
  flashAnimations = [
    filled.animate(frames('filled'), FLASH_MS),
    outline.animate(frames('outline'), FLASH_MS),
  ]
  flashAnimations[0].finished.then(
    () => (flashing.value = false),
    () => {}, // cancelled: `stopFlash` already reset it
  )
}

// While the tip points at Saved, the icon flashes, or the toast floats above the bar, scrolling doesn't take the bar away.
watch(hidden, (isHidden) => {
  if (isHidden && (tipOpen.value || flashing.value || removedTitle.value !== null)) {
    hidden.value = false
  }
})

/** The tab bar's Saved button: what the tip points at, and what flashes. */
const savedButton = ref<ComponentPublicInstance | null>(null)

function setTabRef(item: TabItem, el: unknown): void {
  if (item.id === 'saved') savedButton.value = (el as ComponentPublicInstance | null) ?? null
}

// A new page starts with the bar in view; the sheet (its "saved items" link) and tip close.
watch(
  () => route.fullPath,
  () => {
    hidden.value = false
    if (sheetOpen.value) onSheetClosed(false)
    removedTitle.value = null
    window.clearTimeout(followUpTimer)
    tipOpen.value = false
    stopFlash()
  },
)

/*
 * The in-flow slot under the footer. While it's on screen and the bar has slid
 * away, the bar follows it instead (`--docked`): still the fixed bar, offset
 * down by however much of the slot is below the screen, so reaching the end of
 * the page scrolls it in with the footer rather than sliding it up. Scrolling
 * up from there reveals it at once — the offset (a few px at most) eases back
 * to 0 with the slide-in curve — so it never dips with the page first.
 */
const slot = ref<HTMLElement | null>(null)
/** px the docked bar sits below its resting place; `null` when not docked. */
const dockOffset = ref<number | null>(null)

let lastY = 0
let frame = 0

function measure(): void {
  frame = 0
  const y = window.scrollY
  const scrollingUp = y < lastY
  lastY = y
  // Scrolling up from the slot: show the bar where it is, no 16px dip first.
  if (dockOffset.value !== null && scrollingUp) hidden.value = false

  const el = slot.value
  if (!el) return
  const height = el.offsetHeight
  const top = el.getBoundingClientRect().top
  const below = top - (window.innerHeight - height)
  dockOffset.value =
    hidden.value && top < window.innerHeight ? Math.min(Math.max(below, 0), height) : null
}

function scheduleMeasure(): void {
  if (!frame) frame = requestAnimationFrame(measure)
}

watch(hidden, scheduleMeasure, { flush: 'post' })

onMounted(() => {
  lastY = window.scrollY
  window.addEventListener('scroll', scheduleMeasure, { passive: true })
  window.addEventListener('resize', scheduleMeasure, { passive: true })
  scheduleMeasure()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', scheduleMeasure)
  window.removeEventListener('resize', scheduleMeasure)
  if (frame) cancelAnimationFrame(frame)
  window.clearTimeout(followUpTimer)
  stopFlash()
})

/** Tabs that are pages, and where they lead. */
const TAB_PATHS: Partial<Record<TabItem['id'], string>> = {
  home: HOME_NAV_HOME_PATH,
  saved: HOME_NAV_SAVED_PATH,
}

function isSelected(item: TabItem): boolean {
  return route.path === TAB_PATHS[item.id]
}

function iconFor(item: TabItem): Icon | CustomIcon {
  return isSelected(item) && item.selectedIcon ? item.selectedIcon : item.icon
}

function isCustomIcon(icon: Icon | CustomIcon): icon is CustomIcon {
  return typeof icon === 'object' && icon !== null && 'src' in icon
}

function onClick(item: TabItem): void {
  if (item.id === 'search') {
    searchOpen.value = true
    return
  }
  const path = TAB_PATHS[item.id]
  if (path && route.path !== path) void router.push(path)
}
</script>

<template>
  <!-- In-flow slot the bar's height, under the footer: the page's end is never covered, and the bar docks here at the end. -->
  <div ref="slot" class="nav-tab-bar">
    <!-- Out of the way while a save sheet or the removed toast is up, as in production. -->
    <nav
      class="nav-tab-bar__bar"
      :class="{
        'nav-tab-bar__bar--hidden': barAway || (hidden && dockOffset === null),
        'nav-tab-bar__bar--docked': !barAway && dockOffset !== null,
      }"
      :style="
        !barAway && dockOffset !== null ? { transform: `translateY(${dockOffset}px)` } : undefined
      "
      aria-label="Tab bar"
    >
      <CdxButton
        v-for="item in TABS"
        :key="item.id"
        :ref="(el) => setTabRef(item, el)"
        class="nav-tab-bar__item"
        :class="{ 'nav-tab-bar__item--selected': isSelected(item) }"
        weight="quiet"
        :aria-label="item.label"
        :aria-current="isSelected(item) ? 'page' : undefined"
        @click="onClick(item)"
      >
        <!-- Saved: the filled icon stacks on the outline, for the "tab bar 2" flash. -->
        <span class="nav-tab-bar__icon-stack">
          <span
            v-if="isCustomIcon(iconFor(item))"
            class="nav-tab-bar__icon nav-tab-bar__custom-icon"
            :class="{ 'nav-tab-bar__flash-outline': item.id === 'saved' }"
            aria-hidden="true"
          >
            <span
              class="nav-tab-bar__custom-icon-shape"
              :class="{ 'nav-tab-bar__custom-icon-shape--flip': (iconFor(item) as CustomIcon).flip }"
              :style="{
                width: `${(iconFor(item) as CustomIcon).width}px`,
                height: `${(iconFor(item) as CustomIcon).height}px`,
                '--nav-tab-bar-icon': `url(${JSON.stringify((iconFor(item) as CustomIcon).src)})`,
              }"
            />
          </span>
          <CdxIcon v-else class="nav-tab-bar__icon" :icon="iconFor(item) as Icon" />
          <CdxIcon
            v-if="item.id === 'saved' && variant === 'tab-bar-2' && !isSelected(item)"
            class="nav-tab-bar__icon nav-tab-bar__flash-filled"
            :icon="item.selectedIcon as Icon"
          />
        </span>
      </CdxButton>
      <!--
        First save only: where Saved lives now. Rendered in place, inside the
        fixed bar, so it's placed against the bar and stays put while the page
        scrolls; teleported to the page, it would scroll away with it and jump
        back on Codex's next position update.
      -->
      <CdxPopover
        v-model:open="tipOpen"
        class="nav-saved-tip"
        :anchor="savedButton"
        render-in-place
        placement="top"
        title="Saved"
        :primary-action="{ label: 'OK', actionType: 'progressive' }"
        stacked-actions
        @primary="tipOpen = false"
      >
        Access all your saved pages from this menu.
      </CdxPopover>
    </nav>
    <MobileSearchOverlay v-if="searchOpen" :lang="lang" @close="searchOpen = false" />

    <!--
      Production's bookmark sheets over the dimmed page: "added" confirms a save;
      "manage" (the bookmark on a saved article) offers Unsave.
    -->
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
        @click.prevent="onUnsave"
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
      otherwise joins any CdxToastContainer on the page (the article header
      has one), where it's laid out in the stack rather than over the bar.
    -->
    <CdxToast
      v-if="removedTitle !== null"
      class="nav-removed-toast"
      standalone
      target="body"
      auto-dismiss
      @user-dismissed="onRemovedToastGone"
      @auto-dismissed="onRemovedToastGone"
    >
      <strong>{{ removedTitle }}</strong> has been removed from your
      <RouterLink :to="HOME_NAV_SAVED_PATH">saved items</RouterLink>.
    </CdxToast>

  </div>
</template>

<style scoped>
.nav-tab-bar {
  --nav-tab-bar-height: 56px;
  position: relative;
  flex-shrink: 0;
  height: var(--nav-tab-bar-height);
}

/* Figma: 56px tall, 48px side padding, subtle top border, three equal buttons. */
.nav-tab-bar__bar {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: var(--z-index-fixed, 200);
  display: flex;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  height: var(--nav-tab-bar-height);
  padding-inline: var(--spacing-300, 48px);
  border-top: var(--border-width-base, 1px) var(--border-style-base, solid)
    var(--border-color-subtle, #c8ccd1);
  background-color: var(--background-color-base, #fff);
  /*
   * Slides out straight down and back up, as the floating Home button on the
   * `home-navigation` branch: a transition (not keyframes), so flicking back
   * up mid-slide reverses it from where it is; `visibility` rides along to
   * take the parked bar out of hit testing and the tab order. Codex's easings
   * are too soft for this — a strong ease-out.
   */
  transition:
    transform var(--transition-duration-medium, 250ms) cubic-bezier(0.23, 1, 0.32, 1),
    visibility var(--transition-duration-medium, 250ms);
}

/* Its full height, top border included (border-box), so it clears the screen. */
.nav-tab-bar__bar--hidden {
  visibility: hidden;
  transform: translateY(100%);
}

/* At the end of the page: over its slot under the footer, following the scroll exactly — placed, not animated. */
.nav-tab-bar__bar--docked {
  transition: none;
}

/* Reduced motion: no travel, just a fade. */
@media (prefers-reduced-motion: reduce) {
  .nav-tab-bar__bar {
    transition:
      opacity var(--transition-duration-medium, 250ms) ease-out,
      visibility var(--transition-duration-medium, 250ms);
  }

  .nav-tab-bar__bar--hidden {
    transform: none;
    opacity: 0;
  }
}

/*
 * CODEX+ Button: no tab-bar item — full-height, equal-width quiet buttons,
 * capped at about twice the bar's height (56px → 128px, the nearest size token)
 * and centred as a group on wide screens.
 */
.nav-tab-bar__item.cdx-button {
  flex: 1 0 0;
  min-width: 0;
  max-width: var(--size-800, 128px);
  height: 100%;
  min-height: 0;
  padding: var(--spacing-25, 4px);
  border: 0;
  border-radius: 0;
}

/* CODEX+ Button: no background on hover or press — the icon darkens instead (below). */
.nav-tab-bar__item.cdx-button:enabled:hover,
.nav-tab-bar__item.cdx-button:enabled:active {
  background-color: transparent;
}

/* Press looks like hover, on touch screens too. */
.nav-tab-bar__item.cdx-button:enabled:active .nav-tab-bar__icon {
  color: var(--color-base, #202122);
}

/* CODEX+ Button: quiet buttons colour their icon; the bar's icons are notice grey, base when selected. */
.nav-tab-bar__icon {
  color: var(--color-icon-notice, #72777d);
}

.nav-tab-bar__item--selected .nav-tab-bar__icon {
  color: var(--color-base, #202122);
}

/* Hover: base colour, same icon (Home stays the outline house until selected). Pointer devices only, so a tap doesn't leave it dark. */
@media (hover: hover) {
  .nav-tab-bar__item.cdx-button:enabled:hover .nav-tab-bar__icon {
    color: var(--color-base, #202122);
  }
}

/* Each tab's icon, with Saved's filled icon stacked on it for the "tab bar 2" flash. */
.nav-tab-bar__icon-stack {
  position: relative;
  display: inline-flex;
}

/* Hidden until it flashes; in the selected colour, so it reads as "Saved, filled in". */
.nav-tab-bar__icon.nav-tab-bar__flash-filled {
  position: absolute;
  inset: 0;
  color: var(--color-base, #202122);
  opacity: 0;
  pointer-events: none;
}

/* The 20px icon box; the Figma shape sits centred in it, overhang and all. */
.nav-tab-bar__custom-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--size-icon-medium, 20px);
  height: var(--size-icon-medium, 20px);
}

/* The SVG is a mask, so it paints in the icon colour above. */
.nav-tab-bar__custom-icon-shape {
  flex-shrink: 0;
  background-color: currentColor;
  mask: var(--nav-tab-bar-icon) center / 100% 100% no-repeat;
}

.nav-tab-bar__custom-icon-shape--flip:dir(rtl) {
  transform: scaleX(-1);
}
</style>

<!-- The sheet and toast are teleported out of this component, so these can't be scoped. -->
<style>
/*
 * CODEX+ Toast: production's "removed from your saved items" note has no icon,
 * and centred, smaller text (Codex's small text style). It floats above the
 * tab bar — Codex's 16px gap, over the bar's 56px (`--nav-tab-bar-height`,
 * not in scope out here).
 */
.cdx-toast.nav-removed-toast {
  bottom: calc(56px + var(--spacing-100, 16px));
}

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
 * the panel's 1px border shows as a line across it. Raised by that 1px (the
 * offset is inline, so a margin), it covers the border and joins the panel.
 */
.nav-saved-tip .cdx-popover__arrow {
  margin-bottom: var(--border-width-base, 1px);
}
</style>
