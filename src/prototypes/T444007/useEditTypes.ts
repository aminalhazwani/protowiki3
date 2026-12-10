import { computed, ref } from 'vue'

/* Its own key, so this prototype's settings don't leak into other prototypes'. */
const STORAGE_KEY = 'protowiki-home-personalization-edit-types-v1'

export interface EditTypeOption {
  id: string
  label: string
  description?: string
}

export interface EditTypeGroup {
  label: string
  types: EditTypeOption[]
}

/* "Select types of edits", by difficulty — the design's types and copy. */
export const EDIT_TYPE_GROUPS: readonly EditTypeGroup[] = [
  {
    label: 'Easy',
    types: [
      { id: 'links', label: 'Add links between articles', description: 'Machine suggestions' },
      { id: 'tone', label: 'Revise tone', description: 'Machine suggestions' },
    ],
  },
  {
    label: 'Medium',
    types: [
      { id: 'references', label: 'Find references (sources for existing articles)' },
      { id: 'update', label: 'Update articles (bring existing articles up-to-date)' },
    ],
  },
  {
    label: 'Hard',
    types: [{ id: 'expand', label: 'Expand short articles' }],
  },
]

const ALL_IDS = new Set(EDIT_TYPE_GROUPS.flatMap((group) => group.types.map((type) => type.id)))

/* The design's example state: the two machine-suggestion types. */
const DEFAULT_SELECTED = ['links', 'tone']

function load(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return [...DEFAULT_SELECTED]
    return parsed.filter((id): id is string => typeof id === 'string' && ALL_IDS.has(id))
  } catch {
    // Unavailable storage or corrupt JSON — start from defaults.
    return [...DEFAULT_SELECTED]
  }
}

// Module-level, loaded once: the Home, the modules' own pages and their menus read the same selection.
const selected = ref<string[]>(load())

/** How many types are selected, for the "Types of edits" menu item. */
export const selectedEditTypeCount = computed(() => selected.value.length)

/** The edit types the reader picked in "Select types of edits". */
export function useEditTypes() {
  function save(next: string[]): void {
    selected.value = next.filter((id) => ALL_IDS.has(id))
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(selected.value))
    } catch {
      // Quota or private mode — the in-memory selection still works for this visit.
    }
  }

  return { selected, save }
}
