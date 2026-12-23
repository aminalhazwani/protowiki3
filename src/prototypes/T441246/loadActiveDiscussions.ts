/**
 * Active discussions: busy threads on English Wikipedia, from DiscussionTools,
 * for the kinds of discussions picked (`discussionTypes.ts`) — named pages, the
 * talk pages with the latest replies in a namespace, or the discussions
 * {{Centralized discussion}} lists.
 */

import { wikimediaApiFetchHeaders } from '@/config'

import { DISCUSSION_TYPES, type DiscussionSource } from './discussionTypes'
import { readDayCache, utcDayKey, writeDayCache } from './homeCache'
import { formatAgo } from './relativeTime'

const HOST = 'en.wikipedia.org'

const MAX_DISCUSSIONS = 24
/** Newest threads kept from every kind, so the busiest one doesn't fill the list. */
const PER_TYPE_MIN = 2
/** Threads kept per kind of discussion. */
const PER_TYPE_MAX = 12
/** Talk pages read per namespace: the ones with the latest replies. */
const PAGES_PER_NAMESPACE = 5
/** Discussions read from {{Centralized discussion}}. */
const MAX_CENTRALIZED = 6
/** Discussions move within the hour, so each kind's threads are refetched after one. */
const CACHE_MAX_AGE_MS = 60 * 60_000
/* `v2`: one entry per kind of discussion. */
const CACHE_SLOT = 'active-discussions-v2'

/** One thread, as a discussion card shows it. */
export interface DiscussionCard {
  /** Unique across pages: the page and the thread's id. */
  key: string
  title: string
  /** Where it is: the page, without `Wikipedia:`. */
  board: string
  /** The thread on Wikipedia. */
  href: string
  /** "4 comments". */
  comments: string
  /** When the latest reply came, e.g. "3h ago". */
  ago: string
}

interface Thread {
  id: string
  title: string
  page: string
  comments: number
  latestReply: string
}

interface ApiThread {
  id: string
  headingLevel?: number | null
  html?: string
  commentCount?: number
  authorCount?: number
  latestReplyTimestamp?: string | null
}

async function api<T>(params: Record<string, string>, signal: AbortSignal): Promise<T> {
  const search = new URLSearchParams({ ...params, format: 'json', formatversion: '2', origin: '*' })
  const response = await fetch(`https://${HOST}/w/api.php?${search.toString()}`, {
    signal,
    headers: wikimediaApiFetchHeaders('home-active-discussions'),
  })
  if (!response.ok) throw new Error(`Failed to load discussions (HTTP ${response.status}).`)
  return (await response.json()) as T
}

function textOf(html: string): string {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''
}

/** A page's live threads: top-level sections where more than one person has spoken. */
async function fetchThreads(page: string, signal: AbortSignal): Promise<Thread[]> {
  const data = await api<{ discussiontoolspageinfo?: { threaditemshtml?: ApiThread[] } }>(
    {
      action: 'discussiontoolspageinfo',
      page,
      prop: 'threaditemshtml',
      threaditemsflags: 'noreplies|excludesignatures|activity',
    },
    signal,
  )
  return (data.discussiontoolspageinfo?.threaditemshtml ?? []).flatMap((item) => {
    // Subsections (h3…) repeat their parent's activity, so only whole threads count.
    if (item.headingLevel !== 2 || (item.authorCount ?? 0) < 2 || !item.latestReplyTimestamp) {
      return []
    }
    const title = textOf(item.html ?? '')
    if (!title) return []
    return [
      {
        id: item.id,
        title,
        page,
        comments: item.commentCount ?? 0,
        latestReply: item.latestReplyTimestamp,
      },
    ]
  })
}

/** One page after another; a page failing only costs its own threads. */
async function threadsOnPages(pages: readonly string[], signal: AbortSignal): Promise<Thread[]> {
  const threads: Thread[] = []
  for (const page of pages) {
    threads.push(
      ...(await fetchThreads(page, signal).catch((error: unknown) => {
        if (signal.aborted) throw error
        return []
      })),
    )
  }
  return threads
}

/** The talk pages in a namespace with the latest DiscussionTools replies, newest first. */
async function busiestPages(namespace: number, prefix: string | undefined, signal: AbortSignal) {
  const data = await api<{ query?: { recentchanges?: { title: string }[] } }>(
    {
      action: 'query',
      list: 'recentchanges',
      rcnamespace: String(namespace),
      rctype: 'edit|new',
      rcshow: '!bot',
      rctag: 'discussiontools',
      rcprop: 'title',
      rclimit: prefix ? '500' : '100',
    },
    signal,
  )
  const titles = (data.query?.recentchanges ?? [])
    .map((change) => change.title)
    .filter((title) => !prefix || title.startsWith(prefix))
  return [...new Set(titles)].slice(0, PAGES_PER_NAMESPACE)
}

/**
 * The discussions {{Centralized discussion}} lists, each a page or a section of
 * one, with the template's own short title for it.
 */
async function centralizedThreads(signal: AbortSignal): Promise<Thread[]> {
  const data = await api<{ parse?: { text?: string } }>(
    { action: 'parse', page: 'Template:Centralized discussion', prop: 'text' },
    signal,
  )
  const doc = new DOMParser().parseFromString(data.parse?.text ?? '', 'text/html')
  const entries: { page: string; section: string | null; title: string }[] = []
  for (const item of doc.querySelectorAll('li')) {
    const link = item.querySelector<HTMLAnchorElement>('a[href^="/wiki/Wikipedia"]')
    const href = link?.getAttribute('href')
    if (!href) continue
    const [path, fragment] = href.slice('/wiki/'.length).split('#')
    const page = decodeURIComponent(path).replace(/_/g, ' ')
    // The template's own links (archive, talk, how to use it) aren't discussions.
    if (/Centralized discussion|^Wikipedia:Village pump$/.test(page)) continue
    const section = fragment ? decodeURIComponent(fragment).replace(/_/g, ' ') : null
    entries.push({ page, section, title: item.textContent?.trim() || page })
    if (entries.length >= MAX_CENTRALIZED) break
  }

  const threads: Thread[] = []
  for (const entry of entries) {
    const onPage = await fetchThreads(entry.page, signal).catch((error: unknown) => {
      if (signal.aborted) throw error
      return []
    })
    // A section link is one thread on a busy page; a page link (an RfC's own page) is its first.
    const thread = entry.section
      ? onPage.find((candidate) => candidate.title === entry.section)
      : onPage[0]
    if (thread) threads.push({ ...thread, title: entry.title })
  }
  return threads
}

async function fetchSource(source: DiscussionSource, signal: AbortSignal): Promise<Thread[]> {
  if (source.kind === 'pages') return threadsOnPages(source.pages, signal)
  if (source.kind === 'centralized') return centralizedThreads(signal)
  return threadsOnPages(await busiestPages(source.namespace, source.prefix, signal), signal)
}

const byLatestReply = (a: Thread, b: Thread) => b.latestReply.localeCompare(a.latestReply)

/** One kind's newest threads, cached for the hour. */
async function threadsOfType(id: string, signal: AbortSignal): Promise<Thread[]> {
  const type = DISCUSSION_TYPES.find((candidate) => candidate.id === id)
  if (!type) return []
  const slot = `${CACHE_SLOT}:${id}`
  const cached = readDayCache<Thread>(slot, utcDayKey(), CACHE_MAX_AGE_MS)
  if (cached) return cached
  const threads = (await fetchSource(type.source, signal)).sort(byLatestReply).slice(0, PER_TYPE_MAX)
  writeDayCache(slot, utcDayKey(), threads)
  return threads
}

/** The most recently active threads, with each kind's newest few guaranteed a place. */
function mergeThreads(types: Thread[][]): Thread[] {
  const seen = new Set<string>()
  const unique = types.map((threads) =>
    threads.filter((thread) => {
      const key = threadKey(thread)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }),
  )
  const guaranteed = unique.flatMap((threads) => threads.slice(0, PER_TYPE_MIN))
  const rest = unique.flatMap((threads) => threads.slice(PER_TYPE_MIN)).sort(byLatestReply)
  return [...guaranteed, ...rest.slice(0, Math.max(0, MAX_DISCUSSIONS - guaranteed.length))].sort(
    byLatestReply,
  )
}

function threadKey(thread: Thread): string {
  return `${thread.page}#${thread.id}`
}

function toCard(thread: Thread): DiscussionCard {
  const url = `https://${HOST}/wiki/${encodeURI(thread.page.replace(/ /g, '_'))}`
  return {
    key: threadKey(thread),
    title: thread.title,
    board: thread.page.replace(/^Wikipedia:/, ''),
    href: `${url}#${encodeURIComponent(thread.id)}`,
    comments: `${thread.comments} ${thread.comments === 1 ? 'comment' : 'comments'}`,
    ago: formatAgo(Date.parse(thread.latestReply)),
  }
}

/**
 * Busy threads of the given kinds, most recent reply first. The kinds load side
 * by side; one failing only shortens the list, all of them failing is an error.
 * The same for every reader.
 */
export async function loadActiveDiscussions(
  typeIds: readonly string[],
  signal: AbortSignal,
): Promise<DiscussionCard[]> {
  if (!typeIds.length) return []
  const results = await Promise.all(
    typeIds.map((id) =>
      threadsOfType(id, signal).catch((error: unknown) => {
        if (signal.aborted) throw error
        return null
      }),
    ),
  )
  if (results.every((threads) => threads === null)) {
    throw new Error("Couldn't reach any discussion page")
  }
  // Threads are cached rather than cards, so "3h ago" is worked out fresh each load.
  return mergeThreads(results.map((threads) => threads ?? [])).map(toCard)
}
