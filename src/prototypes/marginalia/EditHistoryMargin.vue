<script setup lang="ts">
/**
 * A horizontal bar beside every rendered line of the editor surface: how many
 * revisions touched that line (WikiWho, current revision). Static — no hover.
 * Re-measured as the text reflows or is edited.
 */
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'

import { measureLines, type EditLine } from './lineEdits'
import { fetchWikiWords, type WikiWord } from './wikiwho'

const props = defineProps<{
  surface: HTMLElement | null
  title: string
  lang?: string
}>()

/** Longest bar, in px. */
const WIDTH = 160

const rootRef = ref<HTMLElement | null>(null)
const lines = shallowRef<EditLine[]>([])
const max = ref(1)
const error = ref<string | null>(null)
let words: WikiWord[] | null = null

let frame = 0
function scheduleMeasure() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    if (!words || !props.surface || !rootRef.value) return
    const next = measureLines(props.surface, words, rootRef.value.getBoundingClientRect())
    lines.value = next
    max.value = Math.max(1, ...next.map((l) => l.revisions))
  })
}

let inputTimer: ReturnType<typeof setTimeout> | undefined
function onInput() {
  clearTimeout(inputTimer)
  inputTimer = setTimeout(scheduleMeasure, 200)
}

const resizeObserver = new ResizeObserver(scheduleMeasure)
let controller: AbortController | null = null

watch(
  () => [props.surface, props.title, props.lang] as const,
  async ([surface, title, lang], _old, onCleanup) => {
    if (!surface || !title) return
    surface.addEventListener('input', onInput)
    resizeObserver.observe(surface)
    onCleanup(() => {
      surface.removeEventListener('input', onInput)
      resizeObserver.unobserve(surface)
    })

    controller?.abort()
    controller = new AbortController()
    error.value = null
    try {
      words = await fetchWikiWords(title, lang ?? 'en', controller.signal)
      scheduleMeasure()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') error.value = "Couldn't load this article's edit history."
    }
  },
  { immediate: true },
)

window.addEventListener('resize', scheduleMeasure)
onBeforeUnmount(() => {
  controller?.abort()
  cancelAnimationFrame(frame)
  clearTimeout(inputTimer)
  resizeObserver.disconnect()
  window.removeEventListener('resize', scheduleMeasure)
})

const barWidth = (line: EditLine) => Math.max(1, Math.round((line.revisions / max.value) * WIDTH))
</script>

<template>
  <div
    ref="rootRef"
    class="edit-history-margin"
    role="img"
    aria-label="How many revisions touched each line of the article"
    :style="{ width: `${WIDTH}px` }"
  >
    <p
      v-if="error"
      class="edit-history-margin__error"
    >
      {{ error }}
    </p>
    <template
      v-for="(line, i) in lines"
      :key="i"
    >
      <div
        v-if="line.revisions > 0"
        class="edit-history-margin__bar"
        :style="{ top: `${line.top}px`, height: `${line.height}px`, width: `${barWidth(line)}px` }"
      />
    </template>
  </div>
</template>

<style scoped>
.edit-history-margin {
  position: relative;
  height: 100%;
  border-inline-start: var(--border-width-base, 1px) solid var(--border-color-subtle, #c8ccd1);
}

.edit-history-margin__bar {
  position: absolute;
  inset-inline-start: 0;
  background-color: var(--color-base, #202122);
}

.edit-history-margin__error {
  margin: 0;
  padding-inline-start: var(--spacing-50, 8px);
  color: var(--color-subtle, #54595d);
  font-size: var(--font-size-small, 14px);
  line-height: var(--line-height-small, 22px);
}
</style>
