<script setup lang="ts">
/**
 * "Active discussions": which kinds of discussions the module shows when its
 * filters button is selected, grouped as the design groups them. Changes are a
 * draft until Done (which also selects the filters button); Cancel, ✕ and
 * Escape drop them.
 */
import { computed, ref, watch } from 'vue'
import { CdxCheckbox, CdxDialog, CdxField } from '@wikimedia/codex'

import { globalSkin } from '@/theme'
import { DISCUSSION_TYPE_GROUPS } from './discussionTypes'
import { discussionsMode, discussionTypes } from './useHomeFilters'

import './homeDialogs.css'

const open = defineModel<boolean>('open', { default: false })

/* Minerva stacks the actions full width; Vector keeps Codex's side-by-side footer. */
const isStacked = computed(() => globalSkin.value === 'mobile')

/* The draft: a copy of the picked kinds, taken each time the dialog opens. */
const draft = ref<string[]>([])

watch(
  open,
  (isOpen) => {
    if (isOpen) draft.value = [...discussionTypes.value]
  },
  { immediate: true },
)

function onDone(): void {
  discussionTypes.value = [...draft.value]
  discussionsMode.value = 'filtered'
  open.value = false
}
</script>

<template>
  <CdxDialog
    v-model:open="open"
    class="home-settings-dialog"
    title="Active discussions"
    fixed-height
    :stacked-actions="isStacked"
    use-close-button
    :primary-action="{ label: 'Done', actionType: 'progressive' }"
    :default-action="{ label: 'Cancel' }"
    @primary="onDone"
    @default="open = false"
  >
    <CdxField v-for="group in DISCUSSION_TYPE_GROUPS" :key="group.label" is-fieldset>
      <template #label>{{ group.label }}</template>
      <CdxCheckbox
        v-for="type in group.types"
        :key="type.id"
        v-model="draft"
        :input-value="type.id"
      >
        {{ type.label }}
        <template #description>{{ type.description }}</template>
      </CdxCheckbox>
    </CdxField>
  </CdxDialog>
</template>
