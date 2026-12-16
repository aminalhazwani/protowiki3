/**
 * A change in words: "Added 2 sentences", "Rewrote a paragraph", "Removed 14
 * words", "Fixed a typo" — in place of a byte delta such as "(+696)".
 *
 * The whole rule lives here, so it's easy to tune. It reads the edit-types
 * service's structured diff (https://edit-types.wmcloud.org, mwedittypes): for
 * one revision against its parent, counts per kind of thing (Section,
 * Paragraph, Sentence, Word, Reference, Template, Wikilink…) per action
 * (insert, remove, change). Wikitext markup is counted apart from prose there,
 * so references, templates and link syntax never count as words.
 *
 * After Lu Wilson's "Structured deltas" in FakeMediaWiki
 * (`packages/fakewiki/FakeWiki.ts`, `getStructuredDeltasFromSummary`), which
 * shows the same summary as "+2 sentences", "−14 words", "↻1 paragraph". From
 * there: the significance levels, "show only the most significant level"
 * (`highlightCount: 1` with relative detail), and smart filtering of implied
 * containers. What's new here: verbs instead of symbols; a section "change" is
 * context (every edit is inside one) so it never counts; changed containers
 * give way to the unit inside them while that's few enough to count
 * (`MOST_TO_COUNT`); a sentence split isn't "Added a sentence"; one-word
 * changes that look like spelling fixes read "Fixed a typo"; and a small prose
 * edit also names a markup change worth a look ("Added 13 words and a
 * reference", "Reworded 2 sentences, updated 170 references").
 */

/* ── Input: the edit-types summary ─────────────────────────────────────── */

/** Kind → action → count, as `/diff-summary` returns it, e.g. `{ Word: { insert: 3 } }`. */
export type EditTypesSummary = Record<string, Record<string, number>>

/** One changed piece of text, as `/diff-details` lists it. */
export interface EditTypesTextEdit {
  type: string
  edittype: string
  text: string
  count?: number
}

/* ── Output: a phrase, in parts that each carry a colour ───────────────── */

/** Green for additions, red for removals, blue for rewrites (Lu's colours). */
export type ChangeTone = 'added' | 'removed' | 'changed'

export interface ChangePart {
  /** "Added 2 sentences", "reworded one": coloured by `tone`. */
  text: string
  tone: ChangeTone
  /** What joins it to the part before (", " or " and "), uncoloured like Lu's commas. */
  joiner?: string
}

export interface ChangeInWords {
  parts: ChangePart[]
  /** The whole phrase, for estimates and screen readers. */
  label: string
}

/* ── Tunables ──────────────────────────────────────────────────────────── */

/**
 * Most significant first (Lu's order, `STRUCTURED_DELTA_SIGNIFICANCE_LEVELS`).
 * The label speaks of the first level an edit touches, so a big edit reads in
 * paragraphs or sections and a small one in words. One change from Lu's:
 * headings come after words, so a renamed heading doesn't hide 13 changed
 * words (a new heading comes with a new section, which leads anyway).
 */
const LEVELS: readonly (readonly Kind[])[] = [
  ['Section'],
  ['Table'],
  ['Paragraph'],
  ['Sentence'],
  // Prose before markup within a level: words win over a reference.
  ['Word', 'Reference', 'Comment'],
  ['Heading'],
  ['List'],
  ['Template'],
  ['Wikilink', 'ExternalLink', 'Media', 'Category'],
  ['Punctuation'],
  ['TextFormatting'],
  ['Whitespace'],
]

/**
 * Containers whose "change" only says something inside them changed (Lu's
 * smart filtering): the label looks inside instead. Lu drops a container
 * changed once; here any number, so a grammar pass through two tables' cells
 * doesn't read "Edited 2 tables".
 */
const IMPLIED_CONTAINERS = new Set<Kind>(['Section', 'Table', 'Paragraph', 'Sentence', 'Comment'])

/** The unit inside each prose container. */
const CHILD_OF: Partial<Record<Kind, Kind>> = {
  Section: 'Paragraph',
  Paragraph: 'Sentence',
  Sentence: 'Word',
}

/**
 * The most of a unit worth counting: past it, the changed container speaks
 * instead. So words for small edits, sentences for medium ones, paragraphs for
 * large ones — "Rewrote 3 paragraphs", never "Changed 212 words". (Lu keeps a
 * container whenever its contents moved more than one way; here a small mixed
 * edit still reads in words, "Added 13 words, changed one", which says more
 * than "Reworded a sentence".)
 */
const MOST_TO_COUNT: Partial<Record<Kind, number>> = {
  Word: 25,
  Sentence: 6,
  Paragraph: 4,
}

/** Prose levels after which a markup change is worth naming too. */
const SMALL_PROSE = new Set<Kind>(['Sentence', 'Word'])
/** Markup named alongside a small prose edit, most telling first. */
const MARKUP = [
  'Reference',
  'Template',
  'Media',
  'Table',
  'List',
  'Wikilink',
  'ExternalLink',
] as const
/**
 * How many of one markup kind before it's named next to the prose ("Reworded
 * 2 sentences, updated 170 references"). A reference added or removed is
 * always worth a reviewer's eye ("Added 13 words and a reference").
 */
const MARKUP_MENTION_MIN = 3

/**
 * Changed words per changed paragraph (or section) for "Rewrote"; fewer read
 * "Edited 7 paragraphs", since a few words in each isn't a rewrite.
 */
const REWRITE_MIN_WORDS = 20

/** A word swap this close (edits, transpositions counted as one) reads as "Fixed a typo". */
const TYPO_MAX_DISTANCE = 2
/** …in words at least this long (so "cat" → "car" isn't one). */
const TYPO_MIN_LENGTH = 4
/** Only checked for edits that change at most this many words and nothing else in the prose. */
const TYPO_MAX_WORDS = 3

/* ── Vocabulary ────────────────────────────────────────────────────────── */

type Kind =
  | 'Section'
  | 'Table'
  | 'Paragraph'
  | 'Sentence'
  | 'Heading'
  | 'Word'
  | 'Reference'
  | 'Comment'
  | 'List'
  | 'Template'
  | 'Wikilink'
  | 'ExternalLink'
  | 'Media'
  | 'Category'
  | 'Punctuation'
  | 'TextFormatting'
  | 'Whitespace'

/** The service's other names for the same things (Lu's `STRUCTURED_DELTA_HTML_TYPE_ALIASES`). */
const ALIASES: Record<string, Kind> = {
  textformatting: 'TextFormatting',
  infobox: 'Template',
  citation: 'Reference',
  mediaimg: 'Media',
  mediaaudio: 'Media',
  mediavideo: 'Media',
  wikitable: 'Table',
}

/** Singular and plural nouns; links of both kinds are "links". */
const NOUNS: Record<Kind, [string, string]> = {
  Section: ['section', 'sections'],
  Table: ['table', 'tables'],
  Paragraph: ['paragraph', 'paragraphs'],
  Sentence: ['sentence', 'sentences'],
  Heading: ['heading', 'headings'],
  Word: ['word', 'words'],
  Reference: ['reference', 'references'],
  Comment: ['hidden comment', 'hidden comments'],
  List: ['list', 'lists'],
  Template: ['template', 'templates'],
  Wikilink: ['link', 'links'],
  ExternalLink: ['link', 'links'],
  Media: ['image', 'images'],
  Category: ['category', 'categories'],
  Punctuation: ['punctuation', 'punctuation'],
  TextFormatting: ['formatting', 'formatting'],
  Whitespace: ['spacing', 'spacing'],
}

/** What "change" means for each kind: prose is rewritten, markup updated. */
const CHANGE_VERB: Record<Kind, string> = {
  // "Rewrote" when enough words changed (`REWRITE_MIN_WORDS`).
  Section: 'Edited',
  Table: 'Edited',
  Paragraph: 'Edited',
  Sentence: 'Reworded',
  Heading: 'Renamed',
  Word: 'Changed',
  Reference: 'Updated',
  Comment: 'Edited',
  List: 'Edited',
  Template: 'Updated',
  Wikilink: 'Changed',
  ExternalLink: 'Changed',
  Media: 'Changed',
  Category: 'Changed',
  Punctuation: 'Fixed',
  TextFormatting: 'Changed',
  Whitespace: 'Adjusted',
}

/**
 * Counted in the summary but meaningless as a number or a direction ("+58
 * whitespace", "−1 punctuation"): always one neutral phrase, "Fixed
 * punctuation", "Adjusted spacing".
 */
const UNCOUNTED = new Set<Kind>(['Punctuation', 'TextFormatting', 'Whitespace'])

/* ── The rule ──────────────────────────────────────────────────────────── */

interface Counts {
  insert: number
  remove: number
  change: number
}

function kindOf(type: string): Kind | null {
  const key = type.toLowerCase().replace(/[\s_-]+/g, '')
  const direct = (Object.keys(NOUNS) as Kind[]).find((kind) => kind.toLowerCase() === key)
  if (direct) return direct
  if (ALIASES[key]) return ALIASES[key]
  // `TF-i`, `TF-small`…: templates the service names by their first letters.
  return /^tf/.test(key) ? 'Template' : null
}

/** Each kind's counts, merged across the service's aliases. */
function countsByKind(summary: EditTypesSummary): Map<Kind, Counts> {
  const byKind = new Map<Kind, Counts>()
  for (const [type, actions] of Object.entries(summary)) {
    const kind = kindOf(type)
    if (!kind || !actions || typeof actions !== 'object') continue
    const counts = byKind.get(kind) ?? { insert: 0, remove: 0, change: 0 }
    for (const [action, raw] of Object.entries(actions)) {
      const count = Number(raw)
      if (!(count > 0)) continue
      const a = action.toLowerCase()
      if (a === 'insert' || a === 'add') counts.insert += count
      else if (a === 'remove' || a === 'delete') counts.remove += count
      else if (a === 'change' || a === 'move') counts.change += count
    }
    // Every edit is inside a section: its "change" is context, never news.
    if (kind === 'Section') counts.change = 0
    if (counts.insert + counts.remove + counts.change > 0) byKind.set(kind, counts)
  }
  // A sentence or paragraph "added" while no words were (or "removed" while
  // none were) is a split or a merge — one sentence becoming two — so it only
  // changed: "Removed 5 words", not "Added a sentence".
  const words = byKind.get('Word')
  for (const kind of ['Paragraph', 'Sentence'] as const) {
    const counts = byKind.get(kind)
    if (!counts) continue
    const before = counts.insert + counts.remove
    if (!words?.insert) counts.insert = 0
    if (!words?.remove) counts.remove = 0
    if (counts.insert + counts.remove < before) counts.change = Math.max(counts.change, 1)
  }
  return byKind
}

function levelOf(kind: Kind): number {
  return LEVELS.findIndex((level) => level.includes(kind))
}

function total(counts: Counts | undefined): number {
  return counts ? counts.insert + counts.remove + counts.change : 0
}

/** The kinds present, most significant first, with implied containers dropped (Lu's smart filtering). */
function significantKinds(byKind: Map<Kind, Counts>): Kind[] {
  const kinds = LEVELS.flat().filter((kind) => byKind.has(kind))
  while (kinds.length > 1) {
    const top = kinds[0]
    const counts = byKind.get(top)!
    if (!IMPLIED_CONTAINERS.has(top)) break
    const child = CHILD_OF[top]
    const inside = child ? byKind.get(child) : undefined
    if (counts.insert || counts.remove) break
    if (child && total(inside) > (MOST_TO_COUNT[child] ?? Infinity)) break
    kinds.shift()
  }
  return kinds
}

/** "a sentence", "2 sentences"; "another" / "1 more" read badly, so a trailing part says "one". */
function amount(kind: Kind, count: number, lead: boolean): string {
  const [one, many] = NOUNS[kind]
  if (!lead) return count === 1 ? 'one' : String(count)
  if (count === 1) return `${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}`
  return `${count} ${many}`
}

/** "Rewrote" paragraphs or sections only when many words in each changed, else "Edited". */
function changeVerb(kind: Kind, byKind: Map<Kind, Counts>): string {
  if (kind !== 'Paragraph' && kind !== 'Section') return CHANGE_VERB[kind]
  const changed = byKind.get(kind)!.change
  const words = byKind.get('Word')
  const wordsChanged = words ? words.change + Math.min(words.insert, words.remove) : 0
  return wordsChanged / changed >= REWRITE_MIN_WORDS ? 'Rewrote' : CHANGE_VERB[kind]
}

/**
 * One kind's counts as a phrase: additions and removals lead (they carry the
 * colour), then rewrites. The noun goes on the first part only:
 * "Added 2 sentences, reworded one".
 */
function phrase(kind: Kind, byKind: Map<Kind, Counts>): ChangePart[] {
  if (UNCOUNTED.has(kind))
    return [{ text: `${CHANGE_VERB[kind]} ${NOUNS[kind][0]}`, tone: 'changed' }]
  const counts = byKind.get(kind)!
  const moves: { verb: string; count: number; tone: ChangeTone }[] = []
  if (counts.insert) moves.push({ verb: 'Added', count: counts.insert, tone: 'added' })
  if (counts.remove) moves.push({ verb: 'Removed', count: counts.remove, tone: 'removed' })
  if (counts.change)
    moves.push({ verb: changeVerb(kind, byKind), count: counts.change, tone: 'changed' })
  // Two moves at most: the summary pairs an insert with a remove as a change.
  return moves.slice(0, 2).map((move, i) =>
    i === 0
      ? { text: `${move.verb} ${amount(kind, move.count, true)}`, tone: move.tone }
      : {
          text: `${move.verb.toLowerCase()} ${amount(kind, move.count, false)}`,
          tone: move.tone,
          joiner: ', ',
        },
  )
}

/** Optimal string alignment distance: Levenshtein with a swap of neighbours as one edit. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[a.length][b.length]
}

/** Word texts of one action, each repeated by its count. */
function words(edits: EditTypesTextEdit[], action: string): string[] {
  return edits
    .filter((e) => e.type === 'Word' && e.edittype === action)
    .flatMap((e) => Array<string>(Math.max(1, e.count ?? 1)).fill(e.text))
}

/** Each removed word has an added one a slip of the keyboard away ("recieve" → "receive"). */
function allTypos(edits: EditTypesTextEdit[]): boolean {
  const removed = words(edits, 'remove')
  const added = words(edits, 'insert')
  if (!removed.length || removed.length !== added.length) return false
  return removed.every((before, i) => {
    const after = added[i]
    if (!/^\p{L}+$/u.test(before) || !/^\p{L}+$/u.test(after)) return false
    if (Math.min(before.length, after.length) < TYPO_MIN_LENGTH) return false
    return distance(before, after) <= TYPO_MAX_DISTANCE
  })
}

/**
 * Whether an edit is worth fetching `/diff-details` for: only a few changed
 * words in its prose, so it might be a typo fix. Bigger edits never need it.
 */
export function mightBeTypo(summary: EditTypesSummary): boolean {
  const byKind = countsByKind(summary)
  const [top] = significantKinds(byKind)
  const counts = byKind.get('Word')
  return (
    top === 'Word' &&
    !!counts &&
    !counts.insert &&
    !counts.remove &&
    counts.change <= TYPO_MAX_WORDS
  )
}

/**
 * The change in words, or null when the summary names nothing (the card then
 * keeps its byte delta). `details` (the changed texts) only sharpens a word
 * change into a typo fix.
 */
export function describeChange(
  summary: EditTypesSummary,
  details?: EditTypesTextEdit[],
): ChangeInWords | null {
  const byKind = countsByKind(summary)
  const kinds = significantKinds(byKind)
  if (!kinds.length) return null

  // Lu's highlightCount 1: the most significant level only, its first kind
  // (prose before markup within a level).
  const top = kinds[0]
  let parts = phrase(top, byKind)

  if (top === 'Word' && details && mightBeTypo(summary) && allTypos(details)) {
    const typos = byKind.get('Word')!.change
    parts = [{ text: typos === 1 ? 'Fixed a typo' : `Fixed ${typos} typos`, tone: 'changed' }]
  }

  // "Edited 2 paragraphs" can hide 77 words added: when the words only went
  // one way, say how many ("Edited 2 paragraphs, added 77 words").
  const counts = byKind.get(top)!
  const words = byKind.get('Word')
  if (CHILD_OF[top] && !counts.insert && !counts.remove && words && !words.change) {
    const oneWay = !words.remove ? 'insert' : !words.insert ? 'remove' : null
    if (oneWay) {
      const [verb, tone] = oneWay === 'insert' ? ['added', 'added'] : ['removed', 'removed']
      parts.push({
        text: `${verb} ${amount('Word', words[oneWay], true)}`,
        tone: tone as ChangeTone,
        joiner: ', ',
      })
    }
  }

  // A small prose edit can hide a big markup one (170 references reformatted).
  if (SMALL_PROSE.has(top) && parts.length === 1) {
    const markup = MARKUP.find((kind) => {
      const c = byKind.get(kind)
      if (!c || levelOf(kind) <= levelOf(top)) return false
      return total(c) >= MARKUP_MENTION_MIN || (kind === 'Reference' && !c.change)
    })
    if (markup) {
      const [first] = phrase(markup, byKind)
      const [verb, ...rest] = first.text.split(' ')
      // "Removed 2 sentences and 4 links"; "Reworded 2 sentences, updated 170 references".
      parts.push(
        parts[0].text.startsWith(`${verb} `)
          ? { text: rest.join(' '), tone: first.tone, joiner: ' and ' }
          : { text: `${verb.toLowerCase()} ${rest.join(' ')}`, tone: first.tone, joiner: ', ' },
      )
    }
  }

  return { parts, label: parts.map((p) => (p.joiner ?? '') + p.text).join('') }
}

/* ── Fallback ──────────────────────────────────────────────────────────── */

/** The byte delta, for edits whose diff couldn't be read: "(+176)", "(−37)", "(±0)". */
export function byteDeltaLabel(delta: number): string {
  if (delta === 0) return '(±0)'
  return delta > 0 ? `(+${delta})` : `(−${Math.abs(delta)})`
}

/** What a change card says of its size, in words or else in bytes ('' when neither). */
export function changeSizeLabel(words?: ChangeInWords, delta?: number): string {
  if (words) return `(${words.label})`
  return delta === undefined ? '' : byteDeltaLabel(delta)
}
