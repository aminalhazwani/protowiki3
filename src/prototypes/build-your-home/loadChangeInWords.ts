/**
 * Change cards' "change in words" (see `changeInWords.ts` for the rule): one
 * edit-types lookup per revision, a second only for edits that might be typo
 * fixes. A diff never changes, so the service's answers are cached by revid —
 * in memory for the session and in the day cache across reloads. The cache
 * keeps the raw counts, not the label, so tuning the rule shows at once. Any
 * failure or slow answer just leaves the card on its byte delta.
 */

import { wikimediaApiFetchHeaders } from '@/config'

import {
  describeChange,
  mightBeTypo,
  type ChangeInWords,
  type EditTypesSummary,
  type EditTypesTextEdit,
} from './changeInWords'
import type { Revision } from './fetchRevisions'
import { readDayCache, utcDayKey, writeDayCache } from './homeCache'

/** mwedittypes as a service: a revision's structured diff against its parent. */
const EDIT_TYPES = 'https://edit-types.wmcloud.org'
/** A label is a nicety: past this, the card keeps its byte delta. */
const TIMEOUT_MS = 6000
/** Lookups in flight at once (a feed has up to a dozen changes). */
const CONCURRENCY = 4

/* v2: raw counts (v1 kept labels). */
const CACHE_SLOT = 'change-in-words-v2'

/** What the service said of one revision: the rule's input. */
interface EditTypes {
  revid: number
  summary: EditTypesSummary
  /** The changed texts, only fetched for possible typo fixes. */
  details?: EditTypesTextEdit[]
}

/** This session's answers, shared by Home and topic tabs (and in-flight lookups, so neither asks twice). */
const memory = new Map<number, Promise<EditTypes | null>>()

async function editTypes<T>(path: string, revid: number, signal: AbortSignal): Promise<T> {
  const params = new URLSearchParams({ lang: 'en', revid: String(revid) })
  const response = await fetch(`${EDIT_TYPES}/${path}?${params.toString()}`, {
    signal,
    headers: wikimediaApiFetchHeaders('home-change-in-words'),
  })
  if (!response.ok) throw new Error(`edit-types: HTTP ${response.status}`)
  return (await response.json()) as T
}

/** One revision's structured diff; null when the service fails or times out. */
async function fetchEditTypes(revid: number, signal: AbortSignal): Promise<EditTypes | null> {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS)
  const abort = () => timeout.abort()
  signal.addEventListener('abort', abort, { once: true })
  try {
    const { summary } = await editTypes<{ summary?: EditTypesSummary }>(
      'diff-summary',
      revid,
      timeout.signal,
    )
    if (!summary) return null
    // Details carry the changed texts (large for big edits): only fetched to tell a typo fix.
    const details = mightBeTypo(summary)
      ? await editTypes<{ details?: { text?: EditTypesTextEdit[] } }>(
          'diff-details',
          revid,
          timeout.signal,
        )
          .then((d) => d.details?.text)
          .catch(() => undefined)
      : undefined
    return { revid, summary, ...(details ? { details } : {}) }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

/** `fn` over `items`, at most `limit` at a time, results in order. */
async function pooled<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/**
 * Each revision's change in words, by revid. Page creations (no parent) and
 * failed lookups are left out, so those cards keep their byte delta. Rejects
 * only when `signal` aborts.
 */
export async function loadChangeInWords(
  revisions: Revision[],
  signal: AbortSignal,
): Promise<Map<number, ChangeInWords>> {
  const day = utcDayKey()
  const stored = new Map((readDayCache<EditTypes>(CACHE_SLOT, day) ?? []).map((e) => [e.revid, e]))
  const edits = revisions.filter((r) => r.parentid > 0)
  const found = await pooled(edits, CONCURRENCY, async (revision) => {
    if (stored.has(revision.revid)) return stored.get(revision.revid)!
    let pending = memory.get(revision.revid)
    if (!pending) {
      // A failure stays failed for the session (the service errs on some
      // revisions every time), but isn't stored: the next visit tries again.
      // An aborted lookup is forgotten, so the next load asks afresh.
      pending = fetchEditTypes(revision.revid, signal).then((answer) => {
        if (signal.aborted) memory.delete(revision.revid)
        return answer
      })
      memory.set(revision.revid, pending)
    }
    const answer = await pending
    if (answer) stored.set(revision.revid, answer)
    return answer
  })
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

  writeDayCache(CACHE_SLOT, day, [...stored.values()])
  const words = new Map<number, ChangeInWords>()
  for (const answer of found) {
    if (!answer?.summary) continue
    try {
      const described = describeChange(answer.summary, answer.details)
      if (described) words.set(answer.revid, described)
    } catch {
      // A summary the rule can't read keeps that card on its byte delta, never breaks the module.
    }
  }
  return words
}
