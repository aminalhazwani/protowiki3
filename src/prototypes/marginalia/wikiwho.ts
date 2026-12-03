/**
 * Token-level edit history from WikiWho (https://wikiwho-api.wmcloud.org).
 *
 * WikiWho splits the current revision's wikitext into tokens and, for each one,
 * knows the revision that added it (`o_rev_id`) and every revision that later
 * removed (`out`) or re-added (`in`) it. Here every token becomes the set of
 * revisions that touched it, keyed by the plain words it contains, so it can be
 * matched against the rendered article text.
 */

/** One word of wikitext and the revisions that touched the token it came from. */
export interface WikiWord {
  word: string
  revs: readonly number[]
}

interface WikiWhoToken {
  str: string
  o_rev_id: number
  in: number[]
  out: number[]
}

/** Letters and digits only, so wikitext and rendered text split the same way. */
export const WORD_RE = /[\p{L}\p{N}]+/gu

const cache = new Map<string, Promise<WikiWord[]>>()

export function fetchWikiWords(title: string, lang = 'en', signal?: AbortSignal): Promise<WikiWord[]> {
  const key = `${lang}:${title}`
  const cached = cache.get(key)
  if (cached) return cached
  const request = load(title, lang, signal)
  cache.set(key, request)
  request.catch(() => cache.delete(key))
  return request
}

async function load(title: string, lang: string, signal?: AbortSignal): Promise<WikiWord[]> {
  const page = encodeURIComponent(title.trim().replace(/ /g, '_'))
  const url =
    `https://wikiwho-api.wmcloud.org/${lang}/api/v1.0.0-beta/rev_content/${page}/` +
    '?o_rev_id=true&editor=false&token_id=false&in=true&out=true'
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`WikiWho ${res.status}`)
  const data = await res.json()
  if (!data?.success) throw new Error(data?.message || 'WikiWho returned no data')
  const revision = Object.values(data.revisions?.[0] ?? {})[0] as { tokens?: WikiWhoToken[] } | undefined
  const words: WikiWord[] = []
  for (const token of revision?.tokens ?? []) {
    const pieces = token.str.toLowerCase().match(WORD_RE)
    if (!pieces) continue
    const revs = Array.from(new Set([token.o_rev_id, ...(token.in ?? []), ...(token.out ?? [])]))
    for (const word of pieces) words.push({ word, revs })
  }
  return words
}
