import { ref } from 'vue'

/* Its own key, so this prototype's settings don't leak into other prototypes'. */
const STORAGE_KEY = 'protowiki-home-personalization-settings-v1'

/** The most interests a reader can pick. */
export const MAX_INTERESTS = 10

export interface Interest {
  /** Article title. */
  value: string
  label: string
}

export interface PersonalizationSettings {
  interestsEnabled: boolean
  interests: Interest[]
  contributionsEnabled: boolean
}

/* The design's example state. */
const DEFAULT_SETTINGS: PersonalizationSettings = {
  interestsEnabled: true,
  interests: [
    { value: 'Hiking', label: 'Hiking' },
    { value: 'Street photography', label: 'Street photography' },
    { value: 'Contemporary art', label: 'Contemporary art' },
  ],
  contributionsEnabled: true,
}

function normalize(value: unknown): PersonalizationSettings {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  const interests = Array.isArray(record.interests)
    ? record.interests
        .filter((i): i is Interest => typeof i?.value === 'string')
        .map((i) => ({ value: i.value, label: typeof i.label === 'string' ? i.label : i.value }))
        .slice(0, MAX_INTERESTS)
    : DEFAULT_SETTINGS.interests
  return {
    interestsEnabled:
      typeof record.interestsEnabled === 'boolean'
        ? record.interestsEnabled
        : DEFAULT_SETTINGS.interestsEnabled,
    interests,
    contributionsEnabled:
      typeof record.contributionsEnabled === 'boolean'
        ? record.contributionsEnabled
        : DEFAULT_SETTINGS.contributionsEnabled,
  }
}

function load(): PersonalizationSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? normalize(JSON.parse(raw)) : normalize(null)
  } catch {
    // Unavailable storage or corrupt JSON — start from defaults.
    return normalize(null)
  }
}

// Module-level: the Home and the modules' own pages read the same settings.
const settings = ref<PersonalizationSettings | null>(null)

/** What the reader chose in "Personalize Home": their interests and recent activity. */
export function usePersonalization() {
  settings.value ??= load()

  function save(next: PersonalizationSettings): void {
    settings.value = normalize(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value))
    } catch {
      // Quota or private mode — the in-memory settings still work for this visit.
    }
  }

  return { settings, save }
}
