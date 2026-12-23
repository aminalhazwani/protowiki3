<script setup lang="ts">
/**
 * "Select types of edits": which kinds of suggested edits the reader wants,
 * grouped by difficulty. Changes are a draft until Done (which also selects
 * the filters button); Cancel, ✕ and Escape drop them.
 *
 * Figma: T419358 Home, node 2359:69533.
 */
import { computed, ref, watch } from 'vue'
import { CdxCheckbox, CdxDialog, CdxField } from '@wikimedia/codex'

import { globalSkin } from '@/theme'
import { EDIT_TYPE_GROUPS, useEditTypes } from './useEditTypes'
import { suggestedEditsMode } from './useHomeFilters'

import './homeDialogs.css'

const open = defineModel<boolean>('open', { default: false })

const { selected, save } = useEditTypes()

/* Minerva stacks the actions full width; Vector keeps Codex's side-by-side footer. */
const isStacked = computed(() => globalSkin.value === 'mobile')

/* The draft: a copy of the saved selection, taken each time the dialog opens. */
const draft = ref<string[]>([])

watch(
  open,
  (isOpen) => {
    if (isOpen) draft.value = [...selected.value]
  },
  { immediate: true },
)

/* Done also shows the picked types, whether the dialog came from the filter row or the "…" menu. */
function onDone(): void {
  save(draft.value)
  suggestedEditsMode.value = 'filtered'
  open.value = false
}
</script>

<template>
  <CdxDialog
    v-model:open="open"
    class="home-settings-dialog"
    title="Select types of edits"
    fixed-height
    :stacked-actions="isStacked"
    use-close-button
    :primary-action="{ label: 'Done', actionType: 'progressive' }"
    :default-action="{ label: 'Cancel' }"
    @primary="onDone"
    @default="open = false"
  >
    <CdxField v-for="group in EDIT_TYPE_GROUPS" :key="group.label" is-fieldset>
      <template #label>{{ group.label }}</template>
      <CdxCheckbox
        v-for="type in group.types"
        :key="type.id"
        v-model="draft"
        :input-value="type.id"
      >
        {{ type.label }}
        <template v-if="type.description" #description>{{ type.description }}</template>
      </CdxCheckbox>
    </CdxField>
  </CdxDialog>
</template>
