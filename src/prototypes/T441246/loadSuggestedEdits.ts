import type { HomeArticleCard } from './HomeArticleCards.vue'
import {
  LINK_RECOMMENDATION_ID,
  LINK_RECOMMENDATION_LABEL,
  taskTypeForTemplates,
  templatesFor,
} from './editTaskTypes'
import {
  fetchLinkRecommendations,
  fetchRandomTaskPages,
  fetchTaskPages,
  fetchTemplateTasksAbout,
  type TaskPage,
} from './fetchEditTasks'
import { readDayCache, utcDayKey, writeDayCache } from './homeCache'
import { titleKey } from './useHomeSeeds'

const CACHE_SLOT = 'suggested-edits'
/** Up to four pages of three, personal or random. */
const SUGGESTION_COUNT = 12
const RELATED_SEED_COUNT = 5
const RELATED_PER_SEED = 4
const LINK_RECOMMENDATION_SEEDS = 3
const LINK_RECOMMENDATIONS_PER_SEED = 3
/** Enough random candidates to fill the four pages after duplicates. */
const RANDOM_POOL = 20

interface Task {
  page: TaskPage
  /** Task type id, e.g. `references`. */
  id: string
  label: string
}

/** Task types to look for: some picked ones, or every type (`undefined`). */
type TypeFilter = ReadonlySet<string> | undefined

/** First task for a page, from its maintenance templates (of the picked types). */
function templateTask(page: TaskPage, types: TypeFilter): Task | null {
  const type = taskTypeForTemplates(page.templates, types)
  return type ? { page, id: type.id, label: type.label } : null
}

function templateTasks(pages: TaskPage[], types: TypeFilter): Task[] {
  return pages
    .map((page) => templateTask(page, types))
    .filter((task): task is Task => task !== null)
}

/** Round-robin, so the first candidates mix seeds instead of emptying one. */
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = []
  for (let i = 0; lists.some((list) => i < list.length); i++) {
    for (const list of lists) if (i < list.length) out.push(list[i])
  }
  return out
}

/** One seed at a time, so each kind of lookup has a single request in flight. */
async function perSeed<T>(
  seeds: string[],
  fetchFor: (seed: string) => Promise<T[]>,
  signal: AbortSignal,
): Promise<T[][]> {
  const results: T[][] = []
  for (const seed of seeds) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    // One seed failing shouldn't cost the others.
    results.push(await fetchFor(seed).catch((error: unknown) => {
      if (signal.aborted) throw error
      return []
    }))
  }
  return results
}

/**
 * Growth's newcomer-task signals, around the reader's pages: their own pages'
 * maintenance templates (one call), articles about them carrying a task template
 * (one search per seed), and articles linking to them with an "Add a link"
 * recommendation. Mixed round-robin, own pages first.
 */
async function personalTasks(
  seeds: string[],
  types: TypeFilter,
  signal: AbortSignal,
): Promise<Task[]> {
  const templates = templatesFor(types)
  const wantsLinks = !types || types.has(LINK_RECOMMENDATION_ID)
  const none: TaskPage[][] = []
  const [own, related, linkRecommendations] = await Promise.all([
    fetchTaskPages(seeds, signal),
    templates.length
      ? perSeed(
          seeds.slice(0, RELATED_SEED_COUNT),
          (seed) => fetchTemplateTasksAbout(seed, templates, RELATED_PER_SEED, signal),
          signal,
        )
      : none,
    wantsLinks
      ? perSeed(
          seeds.slice(0, LINK_RECOMMENDATION_SEEDS),
          (seed) => fetchLinkRecommendations(seed, LINK_RECOMMENDATIONS_PER_SEED, signal),
          signal,
        )
      : none,
  ])

  const linkTasks = linkRecommendations.map((pages) =>
    pages.map((page) => ({ page, id: LINK_RECOMMENDATION_ID, label: LINK_RECOMMENDATION_LABEL })),
  )
  // Own pages first — they're what the reader already cares about — then a mix.
  return [
    ...templateTasks(own, types),
    ...interleave([...related.map((pages) => templateTasks(pages, types)), ...linkTasks]),
  ]
}

/**
 * Articles with something to improve, each labelled with its task ("Find a
 * reference"…). Personal when the reader has pages to grow from (`seeds`);
 * otherwise random ones. Only the picked task types when `typeIds` is given
 * (the filter row's picks); every type without it ("All").
 */
export async function loadSuggestedEdits(
  seeds: string[],
  typeIds: readonly string[] | null,
  signal: AbortSignal,
): Promise<HomeArticleCard[]> {
  const personal = seeds.length > 0
  const types: TypeFilter = typeIds ? new Set(typeIds) : undefined
  if (types && !types.size) return []

  // Random suggestions stay for the day too, so the cards don't change each visit.
  // `v3`: keyed by the picked types too.
  const typesKey = typeIds ? [...typeIds].sort().join(',') : 'all'
  const cacheKey = `v3|${utcDayKey()}|${typesKey}|${personal ? seeds.map(titleKey).sort().join('|') : `random:${SUGGESTION_COUNT}`}`
  const cached = readDayCache<HomeArticleCard>(CACHE_SLOT, cacheKey)
  if (cached) return cached

  const randomTemplates = templatesFor(types)
  const tasks = personal
    ? await personalTasks(seeds, types, signal)
    : randomTemplates.length
      ? templateTasks(await fetchRandomTaskPages(randomTemplates, RANDOM_POOL, signal), types)
      : []

  const seen = new Set<string>()
  const cards: HomeArticleCard[] = []
  for (const { page, id, label } of tasks) {
    const key = titleKey(page.title)
    if (seen.has(key) || cards.length >= SUGGESTION_COUNT) continue
    seen.add(key)
    cards.push({
      title: page.title,
      description: page.description,
      thumbnailUrl: page.thumbnailUrl,
      supportingText: label,
      task: id,
    })
  }

  writeDayCache(CACHE_SLOT, cacheKey, cards)
  return cards
}
