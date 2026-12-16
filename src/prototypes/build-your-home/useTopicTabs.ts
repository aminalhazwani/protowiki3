import { ref } from 'vue'

/**
 * The topic tabs between For You and +: one per article picked from the +
 * page's search, in the order they were opened. Kept for the browser tab's
 * session, so a reload keeps them and a new visit starts with none.
 */
const STORAGE_KEY = 'protowiki-build-your-home-topics'

function load(): string[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string' && t.trim()) : []
  } catch {
    return []
  }
}

const topics = ref<string[]>(load())

function persist(): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(topics.value))
  } catch {
    // Storage full or blocked: the tabs still work for this page view.
  }
}

export function useTopicTabs() {
  /** Add a topic tab (no-op when it's already open). */
  function openTopic(title: string): void {
    const trimmed = title.trim()
    if (!trimmed || topics.value.includes(trimmed)) return
    topics.value = [...topics.value, trimmed]
    persist()
  }

  /** Close a topic tab. Returns the tab to its left (null for For You). */
  function closeTopic(title: string): string | null {
    const index = topics.value.indexOf(title)
    if (index === -1) return null
    topics.value = topics.value.filter((t) => t !== title)
    persist()
    return index > 0 ? topics.value[index - 1] : null
  }

  return { topics, openTopic, closeTopic }
}
