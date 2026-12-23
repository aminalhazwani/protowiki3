<script setup lang="ts">
/**
 * "Module settings", from the ☰ menu: for each Home module, whether it shows
 * the "New" badge, which message it shows (the rules' pick, none, or a given
 * one), and whether its filter row and "Show more" are on. A prototyping
 * control, not part of the design. Changes apply at once and go into the URL
 * (`useHomeModuleUrl`); Reset goes back to the rules and brings back closed messages.
 */
import { computed } from 'vue'
import { CdxCheckbox, CdxDialog, CdxField, CdxSelect } from '@wikimedia/codex'
import type { MenuItemData } from '@wikimedia/codex'

import { globalSkin } from '@/theme'
import {
  activeMessage,
  HOME_MODULES,
  isCustomized,
  MESSAGE_LABELS,
  moduleState,
  resetModules,
  type MessageOverride,
  type ModuleDefinition,
  type ModuleId,
} from './homeModules'

import './homeDialogs.css'

const open = defineModel<boolean>('open', { default: false })

const isStacked = computed(() => globalSkin.value === 'mobile')

const AUTO = 'auto'

function messageItems(module: ModuleDefinition): MenuItemData[] {
  return [
    { value: AUTO, label: 'Automatic (rules)' },
    { value: 'off', label: 'Off' },
    ...module.messages.map((message) => ({ value: message, label: MESSAGE_LABELS[message] })),
  ]
}

function messageSelection(id: ModuleId): string {
  return moduleState.messages[id] ?? AUTO
}

function setMessage(id: ModuleId, value: string | number | null): void {
  if (value === AUTO || value === null) delete moduleState.messages[id]
  else moduleState.messages[id] = value as MessageOverride
}

/** What the module shows now, under its message setting. */
function messageNow(id: ModuleId): string {
  const shown = activeMessage(id)
  return shown ? `Showing: ${MESSAGE_LABELS[shown]}` : 'Showing: no message'
}

/** A set membership as a checkbox: `inverted` for the "…Off" sets, where checked means on. */
function toggle(set: Set<ModuleId>, id: ModuleId, checked: boolean, inverted = false): void {
  if (checked !== inverted) set.add(id)
  else set.delete(id)
}
</script>

<template>
  <CdxDialog
    v-model:open="open"
    class="home-settings-dialog home-module-settings"
    title="Module settings"
    subtitle="What each Home module shows. Saved in the URL."
    fixed-height
    :stacked-actions="isStacked"
    use-close-button
    :primary-action="{ label: 'Done', actionType: 'progressive' }"
    :default-action="{ label: 'Reset', disabled: !isCustomized }"
    @primary="open = false"
    @default="resetModules"
  >
    <CdxField v-for="module in HOME_MODULES" :key="module.id" is-fieldset>
      <template #label>{{ module.title }}</template>

      <CdxCheckbox
        :model-value="moduleState.badges.has(module.id)"
        @update:model-value="toggle(moduleState.badges, module.id, $event)"
      >
        "New" badge
      </CdxCheckbox>

      <CdxCheckbox
        v-if="module.filters"
        :model-value="!moduleState.filtersOff.has(module.id)"
        @update:model-value="toggle(moduleState.filtersOff, module.id, $event, true)"
      >
        Filters
      </CdxCheckbox>

      <CdxCheckbox
        v-if="module.showMore"
        :model-value="!moduleState.showMoreOff.has(module.id)"
        @update:model-value="toggle(moduleState.showMoreOff, module.id, $event, true)"
      >
        "Show more"
      </CdxCheckbox>

      <CdxField v-if="module.messages.length" class="home-module-settings__message">
        <template #label>Message</template>
        <template #help-text>{{ messageNow(module.id) }}</template>
        <CdxSelect
          :selected="messageSelection(module.id)"
          :menu-items="messageItems(module)"
          @update:selected="setMessage(module.id, $event)"
        />
      </CdxField>
    </CdxField>
  </CdxDialog>
</template>

<style>
/* Unscoped: CdxDialog is teleported. The message select sits under the checkboxes, a field of its own. */
.home-module-settings .home-module-settings__message {
  margin-top: var(--spacing-50);
}
</style>
