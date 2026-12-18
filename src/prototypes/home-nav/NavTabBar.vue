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
 * Saving an article echoes production (`./useSaveFeedback`, `NavSaveSheets`):
 * a bottom sheet confirms it, with the bar out of the way; closing the sheet brings the bar
 * back and, the first time, a "Saved" tip points at its Saved button. In
 * "Home in tab bar 2" the Saved icon flashes filled instead, also the first time.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon, CdxPopover } from '@wikimedia/codex'
import {
  cdxIconBookmarkList,
  cdxIconHome,
  cdxIconSearch,
  type Icon,
} from '@wikimedia/codex-icons'

import MobileSearchOverlay from '@/components/search/MobileSearchOverlay.vue'
import { useConfig } from '@/composables/useConfig'

import fullHouseSvg from './assets/full-house.svg'
import savedPagesOutlineSvg from './assets/saved-pages-outline.svg'
import { HOME_NAV_HOME_PATH, HOME_NAV_SAVED_PATH, useNavVariant } from './navVariants'
import { useHideOnScroll } from './useHideOnScroll'
import { useSaveFeedback } from './useSaveFeedback'
import { tabBarShown } from './useTabBar'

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

/** Hide on scroll, unless something below holds the bar in place (`holdBar`). */
const hideOnScroll = ref(true)
const hidden = useHideOnScroll(hideOnScroll)

/*
 * ── The article bookmark (`./useSaveFeedback`; sheets and toast in `NavSaveSheets`) ──
 * The bar keeps out of the way under a sheet. When it closes, the bar goes
 * back to how it was: still away if the reader had scrolled it away (the
 * removed toast, say, then shows on its own). Except after the first save:
 * the bar comes back for the cue — once it has slid in, the "Saved" tip,
 * placed against where the bar rests, or, in "Home in tab bar 2", the flash,
 * so the slide and the flash play one after the other.
 */

const { sheet, cue, tipOpen } = useSaveFeedback()

/** The bar's slide (`--transition-duration-medium`), and a little to settle. */
const SLIDE_MS = 300
/** The tip or flash, waiting for the bar to slide in. */
let cueTimer = 0

/** The bar is out of the way under a sheet. */
const barAway = computed(() => sheet.value !== null)

/*
 * Just after a sheet closes, the page may jump: on iPhone and iPad, Codex's
 * bottom sheet locks scrolling by fixing <body> at `top: -scrollY`, then on
 * close puts it back and scrolls to where it was, a frame later. Read as a
 * scroll down, that would hide the bar again right after it came back, under
 * the tip or flash. So scrolling is ignored until the bar has settled.
 */
const settling = ref(false)
let settleTimer = 0

/** Was the bar scrolled away when the sheet opened? */
let awayBeforeSheet = false
/** After a sheet: the bar stays away, as it was before it. */
const staysAway = ref(false)

/** The bar is off screen for the sheets: under one, or staying away after it. */
const barOut = computed(() => barAway.value || staysAway.value)

watch(barAway, (away) => {
  window.clearTimeout(cueTimer)
  window.clearTimeout(settleTimer)
  if (away) {
    // A new sheet replaces any flash. (Runs before the hold below resets `hidden`.)
    awayBeforeSheet = hidden.value && dockOffset.value === null
    stopFlash()
    return
  }
  // Back as it was; the cue (below, same tick) brings it in regardless.
  staysAway.value = awayBeforeSheet
  hidden.value = false
  settling.value = true
  settleTimer = window.setTimeout(() => {
    // Hand back to hide-on-scroll, still away if it stayed away.
    hidden.value = staysAway.value
    staysAway.value = false
    settling.value = false
  }, SLIDE_MS)
})

watch(cue, () => {
  // The first save's cue needs the bar, even if it was away.
  staysAway.value = false
  window.clearTimeout(cueTimer)
  cueTimer = window.setTimeout(
    variant.value === 'tab-bar-2' ? flashSaved : () => (tipOpen.value = true),
    SLIDE_MS,
  )
})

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

/*
 * The bar holds still — scrolling doesn't take it away — under a sheet, while
 * it settles after one, and while the icon flashes (briefly). When the hold
 * ends, hide-on-scroll starts over from wherever the page is then.
 *
 * Not for the "Saved" tip, nor the removed toast: the tip lives inside the bar,
 * so it slides away and back with it, as production's tip scrolls away with
 * the header it hangs from; the toast drops down to the screen's foot while
 * the bar is away (`tabBarShown`).
 */
const holdBar = computed(() => barAway.value || settling.value || flashing.value)
watch(holdBar, (hold) => (hideOnScroll.value = !hold), { immediate: true })

/** The tab bar's Saved button: what the tip points at, and what flashes. */
const savedButton = ref<ComponentPublicInstance | null>(null)

function setTabRef(item: TabItem, el: unknown): void {
  if (item.id === 'saved') savedButton.value = (el as ComponentPublicInstance | null) ?? null
}

// A new page starts with the bar in view, and no cue (`NavSaveSheets` resets the rest).
watch(
  () => route.fullPath,
  () => {
    hidden.value = false
    // Not away after a sheet either: the new page starts with the bar.
    awayBeforeSheet = false
    staysAway.value = false
    window.clearTimeout(cueTimer)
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
/* On screen: not slid away (docked at the page's end counts as on screen). */
watch(
  () => !barOut.value && !(hidden.value && dockOffset.value === null),
  (shown) => (tabBarShown.value = shown),
  { immediate: true },
)

onBeforeUnmount(() => {
  tabBarShown.value = false
  window.removeEventListener('scroll', scheduleMeasure)
  window.removeEventListener('resize', scheduleMeasure)
  if (frame) cancelAnimationFrame(frame)
  window.clearTimeout(cueTimer)
  window.clearTimeout(settleTimer)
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
    <!-- Out of the way while a save sheet is up, as in production. -->
    <nav
      class="nav-tab-bar__bar"
      :class="{
        'nav-tab-bar__bar--hidden': barOut || (hidden && dockOffset === null),
        'nav-tab-bar__bar--docked': !barOut && dockOffset !== null,
      }"
      :style="
        !barOut && dockOffset !== null ? { transform: `translateY(${dockOffset}px)` } : undefined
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
        fixed bar, so it's placed against the bar and moves with it: still while
        the page scrolls, sliding away and back when the bar does. Teleported to
        the page, it would scroll away with the page and jump back on Codex's
        next position update.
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

/*
 * The "Saved" tip rides along, but it sits above the bar, so the slide alone
 * leaves it on screen until `visibility` cuts it at the end. It fades out over
 * the same slide — same duration and curve, so they finish together — and
 * back in as the bar returns.
 */
.nav-tab-bar__bar :deep(.nav-saved-tip) {
  transition: opacity var(--transition-duration-medium, 250ms) cubic-bezier(0.23, 1, 0.32, 1);
}

.nav-tab-bar__bar--hidden :deep(.nav-saved-tip) {
  opacity: 0;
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
