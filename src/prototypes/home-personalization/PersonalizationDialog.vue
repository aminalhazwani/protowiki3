<script setup lang="ts">
/**
 * "Home personalization": which signals the Home's suggestions draw on — the
 * reader's interests (articles they pick) and their recent contributions.
 * Changes are a draft until Done; Cancel, ✕ and Escape drop them.
 *
 * Figma: T419358 Home, node 2420:87075.
 */
import { computed, ref, watch } from 'vue'
import { CdxButton, CdxDialog, CdxIcon, CdxMultiselectLookup, CdxToggleSwitch } from '@wikimedia/codex'
import type { ChipInputItem, MenuItemData } from '@wikimedia/codex'
import { cdxIconClose } from '@wikimedia/codex-icons'

import { useConfig } from '@/composables/useConfig'
import { wikimediaApiFetchHeaders, wikiHostFromLang } from '@/config'
import { globalSkin } from '@/theme'
import { MAX_INTERESTS, usePersonalization } from './usePersonalization'

import './homeDialogs.css'

const open = defineModel<boolean>('open', { default: false })

const { settings, save } = usePersonalization()
const { lang, displayName } = useConfig()

/* Minerva stacks the actions full width; Vector keeps Codex's side-by-side footer. */
const isStacked = computed(() => globalSkin.value === 'mobile')

const SUGGESTIONS_HELP_URL = 'https://www.mediawiki.org/wiki/Home/Recommendations'
const contributionsUrl = computed(
  () =>
    `https://${wikiHostFromLang(lang.value)}/wiki/Special:Contributions/${encodeURIComponent(displayName.value)}`,
)

/* The draft: a copy of the saved settings, taken each time the dialog opens. */
const interestsEnabled = ref(true)
const contributionsEnabled = ref(true)
const interestChips = ref<ChipInputItem[]>([])
const interestValues = ref<string[]>([])
const searchValue = ref<string | number>('')
const searchResults = ref<MenuItemData[]>([])

watch(
  open,
  (isOpen) => {
    if (!isOpen || !settings.value) return
    interestsEnabled.value = settings.value.interestsEnabled
    contributionsEnabled.value = settings.value.contributionsEnabled
    interestChips.value = settings.value.interests.map((i) => ({ ...i }))
    interestValues.value = settings.value.interests.map((i) => i.value)
    searchValue.value = ''
    searchResults.value = []
  },
  { immediate: true },
)

const isFull = computed(() => interestValues.value.length >= MAX_INTERESTS)
/* At the limit, the menu offers nothing more to add. */
const menuItems = computed(() => (isFull.value ? [] : searchResults.value))

let searchAbort: AbortController | null = null
let searchDebounce: ReturnType<typeof setTimeout> | undefined

async function fetchArticles(query: string, signal: AbortSignal): Promise<MenuItemData[]> {
  const params = new URLSearchParams({ q: query, limit: '8' })
  const response = await fetch(
    `https://${wikiHostFromLang(lang.value)}/w/rest.php/v1/search/title?${params}`,
    { signal, headers: wikimediaApiFetchHeaders('home-personalization-interests') },
  )
  if (!response.ok) return []
  const data = (await response.json()) as {
    pages?: Array<{ title: string; description?: string | null }>
  }
  return (data.pages ?? []).map((page) => ({
    value: page.title,
    label: page.title,
    description: page.description ?? undefined,
  }))
}

function onSearchInput(value: string | number): void {
  const query = String(value).trim()
  if (searchDebounce) clearTimeout(searchDebounce)
  searchAbort?.abort()
  if (!query) {
    searchResults.value = []
    return
  }
  const controller = new AbortController()
  searchAbort = controller
  searchDebounce = setTimeout(() => {
    fetchArticles(query, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) searchResults.value = items
      })
      .catch(() => {
        if (!controller.signal.aborted) searchResults.value = []
      })
  }, 200)
}

function onSave(): void {
  save({
    interestsEnabled: interestsEnabled.value,
    interests: interestChips.value.map((chip) => ({
      value: String(chip.value),
      label: chip.label ?? String(chip.value),
    })),
    contributionsEnabled: contributionsEnabled.value,
  })
  open.value = false
}
</script>

<template>
  <CdxDialog
    v-model:open="open"
    class="personalization-dialog home-settings-dialog"
    title="Home personalization"
    fixed-height
    :stacked-actions="isStacked"
    use-close-button
    :primary-action="{ label: 'Done', actionType: 'progressive' }"
    :default-action="{ label: 'Cancel' }"
    @primary="onSave"
    @default="open = false"
  >
    <!--
      CODEX+ CdxDialog: `subtitle` is plain text, and this one has a link. Codex's
      own header markup and classes, so its header CSS still applies.
    -->
    <template #header>
      <div class="cdx-dialog__header__title-group">
        <h2 class="cdx-dialog__header__title">Home personalization</h2>
        <p class="cdx-dialog__header__subtitle">
          Home can
          <a :href="SUGGESTIONS_HELP_URL" target="_blank" rel="noopener">find suggestions</a>
          related to your interests and activity.
        </p>
      </div>
      <CdxButton
        class="cdx-dialog__header__close-button"
        weight="quiet"
        type="button"
        aria-label="Close"
        @click="open = false"
      >
        <CdxIcon :icon="cdxIconClose" />
      </CdxButton>
    </template>

    <div class="personalization-dialog__settings">
      <div class="personalization-dialog__setting">
        <CdxToggleSwitch
          v-model="interestsEnabled"
          class="personalization-dialog__interests-switch"
          align-switch
        >
          Interests
        </CdxToggleSwitch>
        <div class="personalization-dialog__interests">
          <CdxMultiselectLookup
            v-model:input-chips="interestChips"
            v-model:selected="interestValues"
            v-model:input-value="searchValue"
            :menu-items="menuItems"
            :class="{ 'personalization-dialog__lookup--empty': interestChips.length === 0 }"
            :disabled="!interestsEnabled"
            separate-input
            placeholder="Search articles"
            aria-label="Interests"
            @input="onSearchInput"
          />
          <p class="personalization-dialog__count" aria-live="polite">
            {{ interestValues.length }}/{{ MAX_INTERESTS }}
          </p>
        </div>
      </div>

      <CdxToggleSwitch v-model="contributionsEnabled" align-switch>
        Contributions
        <template #description>
          Your recently
          <a :href="contributionsUrl" target="_blank" rel="noopener">edited articles</a>.
        </template>
      </CdxToggleSwitch>
    </div>
  </CdxDialog>
</template>

<style>
/*
 * CODEX+ CdxDialog: the header slot drops `cdx-dialog__header--default`, which
 * lays out the title group and ✕. Its rule, on the slot's own header. Unscoped:
 * the dialog is teleported, so a scoped selector can't reach its root.
 */
.personalization-dialog .cdx-dialog__header {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  box-sizing: border-box;
  width: 100%;
}
</style>

<style scoped>
.personalization-dialog__settings {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100);
}

/* CODEX+ CdxToggleSwitch: its 6px bottom margin; the lookup follows right under it. */
.personalization-dialog__interests-switch {
  margin-bottom: 0;
}

/*
 * The lookup sits under the Interests label, in the label's column — clear of
 * the switch (its 48px track and Codex's 16px gap before it).
 */
.personalization-dialog__interests {
  padding-inline-end: calc(var(--size-300) + var(--spacing-100));
}

/*
 * CODEX+ CdxMultiselectLookup: with `separate-input`, the chips' box shows even
 * when there are none. With no interests, it's hidden and the input takes back
 * the top corners it gives the box.
 */
.personalization-dialog__lookup--empty :deep(.cdx-chip-input__chips) {
  display: none;
}

.personalization-dialog__lookup--empty :deep(.cdx-chip-input__separate-input) {
  border-radius: var(--border-radius-base);
}

.personalization-dialog__count {
  margin: var(--spacing-25) 0 0;
  color: var(--color-subtle);
  font-size: var(--font-size-medium);
  line-height: var(--line-height-small);
  text-align: right;
}
</style>
