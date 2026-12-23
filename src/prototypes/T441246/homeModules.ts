/**
 * The Home modules' shared framework: what each module can show on top of its
 * cards — a "New" badge, one message, a row of filters, "Show more" — and
 * whether it shows them now.
 *
 * Each piece follows a rule by default (a message shows when its rule holds,
 * filters and "Show more" are on), and the "Module settings" dialog or the URL
 * can force it on or off per module (`useHomeModuleUrl`). The "New" badge has no
 * rule: it's only ever set by hand.
 *
 * Module-level: the Home, the modules' own pages, the settings dialog and the
 * menus read the same state. Nothing is stored; a reload starts from the URL.
 */
import { computed, reactive } from 'vue'

import { usePersonalization } from './usePersonalization'

export type ModuleId =
  | 'suggested-edits'
  | 'daily-reads'
  | 'review-changes'
  | 'active-discussions'
  | 'impact'
  | 'mentor'

export type MessageId = 'no-interests' | 'no-results' | 'unlocked'

/** What a module's message says, and the button that acts on it. */
export interface ModuleMessage {
  text: string
  /** The button's label, and the dialog it opens. */
  action?: { label: string; dialog: 'personalization' | 'edit-types' }
}

export interface ModuleDefinition {
  id: ModuleId
  title: string
  /** The messages the module can show, highest priority first. */
  messages: readonly MessageId[]
  /** Whether it has a row of filters. */
  filters?: boolean
  /** Whether it has "Show more". */
  showMore?: boolean
}

/** Every Home module, in the settings dialog's order. */
export const HOME_MODULES: readonly ModuleDefinition[] = [
  {
    id: 'suggested-edits',
    title: 'Suggested edits',
    messages: ['no-interests', 'no-results'],
    filters: true,
    showMore: true,
  },
  { id: 'daily-reads', title: 'Daily reads', messages: ['no-interests'] },
  { id: 'review-changes', title: 'Review changes', messages: ['unlocked'], showMore: true },
  {
    id: 'active-discussions',
    title: 'Active discussions',
    messages: ['unlocked'],
    filters: true,
    showMore: true,
  },
  { id: 'impact', title: 'Your impact', messages: [] },
  { id: 'mentor', title: 'Mentor', messages: [] },
]

const MODULE_IDS = new Set<string>(HOME_MODULES.map((module) => module.id))

export function isModuleId(value: unknown): value is ModuleId {
  return typeof value === 'string' && MODULE_IDS.has(value)
}

export function moduleDefinition(id: ModuleId): ModuleDefinition {
  return HOME_MODULES.find((module) => module.id === id)!
}

/** How each message is named in the settings dialog. */
export const MESSAGE_LABELS: Record<MessageId, string> = {
  'no-interests': 'No interests picked',
  'no-results': 'No results for the types of edits',
  unlocked: 'Module unlocked',
}

/* Copy is a draft, to be reviewed. "You can now…" follows T441246's copy guidance. */
const INTERESTS_MESSAGE: ModuleMessage = {
  text: 'Get articles that match your interests.',
  action: { label: 'Select interests', dialog: 'personalization' },
}

/** A module's message: the same message can read differently per module. */
export function moduleMessage(module: ModuleId, message: MessageId): ModuleMessage {
  if (message === 'no-interests') return INTERESTS_MESSAGE
  if (message === 'no-results') {
    return {
      text: 'No suggestions match the types of edits you picked.',
      action: { label: 'Change types of edits', dialog: 'edit-types' },
    }
  }
  return module === 'review-changes'
    ? { text: 'You can now review recent changes to the articles you edited.' }
    : { text: 'You can now join discussions where editors are asking for input.' }
}

/** A forced message, or `'off'`. No entry: the rules decide. */
export type MessageOverride = MessageId | 'off'

interface ModuleState {
  /** Modules showing the "New" badge. */
  badges: Set<ModuleId>
  messages: Partial<Record<ModuleId, MessageOverride>>
  /** Modules whose filter row is turned off. */
  filtersOff: Set<ModuleId>
  /** Modules whose "Show more" is turned off. */
  showMoreOff: Set<ModuleId>
}

export const moduleState = reactive<ModuleState>({
  badges: new Set(),
  messages: {},
  filtersOff: new Set(),
  showMoreOff: new Set(),
})

/** Messages closed with ×, as `module:message`. Until reload. */
const dismissed = reactive(new Set<string>())

/** Modules that appeared during this visit (the user now gets them). */
const unlocked = reactive(new Set<ModuleId>())

/** Rules that depend on a module's cards, reported by the module itself. */
const noResults = reactive(new Set<ModuleId>())

export function markUnlocked(ids: readonly ModuleId[]): void {
  for (const id of ids) unlocked.add(id)
}

export function reportNoResults(id: ModuleId, value: boolean): void {
  if (value) noResults.add(id)
  else noResults.delete(id)
}

export function dismissMessage(module: ModuleId, message: MessageId): void {
  dismissed.add(`${module}:${message}`)
}

/** Everything back to the rules: no badges, no forced messages, every message back. */
export function resetModules(): void {
  moduleState.badges.clear()
  moduleState.messages = {}
  moduleState.filtersOff.clear()
  moduleState.showMoreOff.clear()
  dismissed.clear()
}

const { settings } = usePersonalization()

/** Whether a message's rule holds for a module right now. */
function ruleHolds(module: ModuleId, message: MessageId): boolean {
  if (message === 'no-interests') {
    return !settings.value.interestsEnabled || settings.value.interests.length === 0
  }
  if (message === 'no-results') return noResults.has(module)
  return unlocked.has(module)
}

/** The message a module shows now, if any: the forced one, or the first whose rule holds. */
export function activeMessage(module: ModuleId): MessageId | null {
  const override = moduleState.messages[module]
  if (override === 'off') return null
  const candidates = override ? [override] : moduleDefinition(module).messages
  const shown = candidates.find(
    (message) => (override || ruleHolds(module, message)) && !dismissed.has(`${module}:${message}`),
  )
  return shown ?? null
}

export function hasBadge(module: ModuleId): boolean {
  return moduleState.badges.has(module)
}

export function hasFilters(module: ModuleId): boolean {
  return Boolean(moduleDefinition(module).filters) && !moduleState.filtersOff.has(module)
}

export function hasShowMore(module: ModuleId): boolean {
  return Boolean(moduleDefinition(module).showMore) && !moduleState.showMoreOff.has(module)
}

/** Whether anything differs from the rules, for the dialog's "Reset". */
export const isCustomized = computed(
  () =>
    moduleState.badges.size > 0 ||
    Object.keys(moduleState.messages).length > 0 ||
    moduleState.filtersOff.size > 0 ||
    moduleState.showMoreOff.size > 0 ||
    dismissed.size > 0,
)

/*
 * The URL: one param per piece, each listing only what differs from the rules —
 *   ?new=daily-reads,mentor
 *   &message=suggested-edits:no-results,review-changes:off
 *   &nofilters=active-discussions
 *   &nomore=review-changes
 */
export const MODULE_URL_PARAMS = ['new', 'message', 'nofilters', 'nomore'] as const
export type ModuleUrlParam = (typeof MODULE_URL_PARAMS)[number]

function idList(value: string | undefined): ModuleId[] {
  return (value ?? '').split(',').filter(isModuleId)
}

function isMessageOverride(module: ModuleId, value: string): value is MessageOverride {
  return value === 'off' || (moduleDefinition(module).messages as readonly string[]).includes(value)
}

/** Sets the state from the URL's params (missing ones: the rules). */
export function readModuleParams(params: Partial<Record<ModuleUrlParam, string>>): void {
  moduleState.badges = new Set(idList(params.new))
  moduleState.filtersOff = new Set(idList(params.nofilters))
  moduleState.showMoreOff = new Set(idList(params.nomore))
  const messages: ModuleState['messages'] = {}
  for (const entry of (params.message ?? '').split(',')) {
    const [module, message] = entry.split(':')
    if (isModuleId(module) && message && isMessageOverride(module, message)) {
      messages[module] = message
    }
  }
  moduleState.messages = messages
}

/** The state as URL params; a param left out means "as the rules say". */
export function moduleParams(): Partial<Record<ModuleUrlParam, string>> {
  // The dialog's order, so the same state always makes the same URL.
  const ordered = (ids: Set<ModuleId>) =>
    HOME_MODULES.map((module) => module.id).filter((id) => ids.has(id))
  const params: Partial<Record<ModuleUrlParam, string>> = {}
  const badges = ordered(moduleState.badges)
  if (badges.length) params.new = badges.join(',')
  const messages = HOME_MODULES.flatMap(({ id }) =>
    moduleState.messages[id] ? [`${id}:${moduleState.messages[id]}`] : [],
  )
  if (messages.length) params.message = messages.join(',')
  const filtersOff = ordered(moduleState.filtersOff)
  if (filtersOff.length) params.nofilters = filtersOff.join(',')
  const showMoreOff = ordered(moduleState.showMoreOff)
  if (showMoreOff.length) params.nomore = showMoreOff.join(',')
  return params
}
