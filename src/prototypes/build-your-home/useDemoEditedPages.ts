import { watch } from 'vue'

import { useConfig } from '@/composables/useConfig'
import type { ConfigUser } from '@/config'

/* The edited articles everyone opening the prototype starts with. */
const DEMO_EDITED_PAGES = ['Lina Bo Bardi', 'Bruno Munari']

/* Presets whose page lists are mocked: Logged out has none, and Real user's come from Wikipedia. */
const MOCK_USERS: ConfigUser[] = ['new', 'experienced']

/* Module-level: each preset is seeded once per page load, so edits in Mock user settings stick for the visit. */
const seeded = new Set<ConfigUser>()

/**
 * Sets the Mock user's "Edited articles" to the demo's on page load (and on
 * switching to a preset not yet seeded), so everyone sees the same Home.
 */
export function useDemoEditedPages(): void {
  const { user, setCurrentUserPageList } = useConfig()

  watch(
    user,
    (current) => {
      if (!MOCK_USERS.includes(current) || seeded.has(current)) return
      seeded.add(current)
      setCurrentUserPageList('editedPages', DEMO_EDITED_PAGES)
    },
    { immediate: true },
  )
}
