/**
 * Rendered lines of the editor surface, each with the number of distinct
 * revisions that touched the words on it.
 *
 * 1. Walk the editable text (skipping infoboxes, references, figures and other
 *    non-editable islands) and split it into words.
 * 2. Align those words, in order, to WikiWho's wikitext words (a longest
 *    common subsequence). Wikitext has a lot the reader never sees (templates,
 *    refs, link targets); those words simply stay unmatched.
 * 3. Group words into visual lines by their client rects, and take the union of
 *    the matched words' revisions per line.
 */
import { WORD_RE, type WikiWord } from './wikiwho'

export interface EditLine {
  /** Relative to the `origin` passed to `measureLines`. */
  top: number
  height: number
  /** Distinct revisions that touched this line's words (0 = nothing matched). */
  revisions: number
}

interface RenderedWord {
  node: Text
  start: number
  end: number
  word: string
}

const SKIP = '[contenteditable="false"], style, script, .mw-editsection'

function renderedWords(surface: HTMLElement): RenderedWord[] {
  const out: RenderedWord[] = []
  const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  })
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const text = node.data
    for (const m of text.matchAll(WORD_RE)) {
      out.push({ node, start: m.index!, end: m.index! + m[0].length, word: m[0].toLowerCase() })
    }
  }
  return out
}

/** Largest segment (rendered × wiki words) aligned with an exact LCS table. */
const MAX_LCS_CELLS = 4_000_000

/**
 * For each rendered word, the index of its wikitext word (or -1): a longest
 * common subsequence, split into manageable pieces patience-diff style — words
 * that occur exactly once on both sides anchor the alignment, and the gaps
 * between anchors get an exact LCS.
 */
function align(rendered: string[], wiki: string[]): Int32Array {
  const match = new Int32Array(rendered.length).fill(-1)
  alignRange(rendered, wiki, 0, rendered.length, 0, wiki.length, match)
  return match
}

function alignRange(
  a: string[],
  b: string[],
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number,
  match: Int32Array,
) {
  // Common prefix and suffix.
  while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) match[aLo++] = bLo++
  while (aLo < aHi && bLo < bHi && a[aHi - 1] === b[bHi - 1]) match[--aHi] = --bHi
  if (aLo >= aHi || bLo >= bHi) return

  if ((aHi - aLo) * (bHi - bLo) <= MAX_LCS_CELLS) {
    lcs(a, b, aLo, aHi, bLo, bHi, match)
    return
  }

  const anchors = uniqueAnchors(a, b, aLo, aHi, bLo, bHi)
  if (!anchors.length) {
    // No anchors in a huge gap: align as much as the table allows, from the start.
    const rows = Math.max(1, Math.floor(MAX_LCS_CELLS / (bHi - bLo)))
    lcs(a, b, aLo, Math.min(aHi, aLo + rows), bLo, bHi, match)
    return
  }
  let pa = aLo
  let pb = bLo
  for (const [i, j] of anchors) {
    alignRange(a, b, pa, i, pb, j, match)
    match[i] = j
    pa = i + 1
    pb = j + 1
  }
  alignRange(a, b, pa, aHi, pb, bHi, match)
}

/** Words unique on both sides, as [aIndex, bIndex] pairs in increasing order on both (LIS). */
function uniqueAnchors(a: string[], b: string[], aLo: number, aHi: number, bLo: number, bHi: number) {
  const count = (xs: string[], lo: number, hi: number) => {
    const m = new Map<string, number>()
    for (let i = lo; i < hi; i++) m.set(xs[i], m.has(xs[i]) ? -1 : i)
    return m
  }
  const inA = count(a, aLo, aHi)
  const inB = count(b, bLo, bHi)
  const pairs: [number, number][] = []
  for (const [word, i] of inA) {
    const j = inB.get(word)
    if (i >= 0 && j !== undefined && j >= 0) pairs.push([i, j])
  }
  pairs.sort((x, y) => x[0] - y[0])

  // Longest increasing subsequence of b indices (patience sorting).
  const tails: number[] = []
  const prev = new Int32Array(pairs.length).fill(-1)
  for (let p = 0; p < pairs.length; p++) {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pairs[tails[mid]][1] < pairs[p][1]) lo = mid + 1
      else hi = mid
    }
    if (lo > 0) prev[p] = tails[lo - 1]
    tails[lo] = p
  }
  const out: [number, number][] = []
  for (let p = tails.length ? tails[tails.length - 1] : -1; p >= 0; p = prev[p]) out.push(pairs[p])
  return out.reverse()
}

function lcs(a: string[], b: string[], aLo: number, aHi: number, bLo: number, bHi: number, match: Int32Array) {
  const n = aHi - aLo
  const m = bHi - bLo
  // Suffix lengths, row by row; `dir` remembers the choice for the walk back.
  const dir = new Uint8Array(n * m) // 1 = match, 2 = skip a, 3 = skip b
  let next = new Uint16Array(m + 1)
  let row = new Uint16Array(m + 1)
  for (let i = n - 1; i >= 0; i--) {
    row[m] = 0
    for (let j = m - 1; j >= 0; j--) {
      if (a[aLo + i] === b[bLo + j]) {
        row[j] = next[j + 1] + 1
        dir[i * m + j] = 1
      } else if (next[j] >= row[j + 1]) {
        row[j] = next[j]
        dir[i * m + j] = 2
      } else {
        row[j] = row[j + 1]
        dir[i * m + j] = 3
      }
    }
    ;[next, row] = [row, next]
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    const d = dir[i * m + j]
    if (d === 1) match[aLo + i++] = bLo + j++
    else if (d === 2) i++
    else j++
  }
}

export function measureLines(surface: HTMLElement, wiki: WikiWord[], origin: DOMRect): EditLine[] {
  const words = renderedWords(surface)
  const match = align(
    words.map((w) => w.word),
    wiki.map((w) => w.word),
  )

  const lines: EditLine[] = []
  let current: { top: number; bottom: number; revs: Set<number> } | null = null
  const flush = () => {
    if (!current) return
    lines.push({
      top: current.top - origin.top,
      height: current.bottom - current.top,
      revisions: current.revs.size,
    })
  }

  const range = document.createRange()
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    range.setStart(w.node, w.start)
    range.setEnd(w.node, w.end)
    const rect = range.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) continue
    const center = rect.top + rect.height / 2
    if (!current || center < current.top || center > current.bottom) {
      flush()
      current = { top: rect.top, bottom: rect.bottom, revs: new Set() }
    } else {
      current.top = Math.min(current.top, rect.top)
      current.bottom = Math.max(current.bottom, rect.bottom)
    }
    if (match[i] >= 0) for (const rev of wiki[match[i]].revs) current.revs.add(rev)
  }
  flush()
  range.detach()
  return lines
}
