/**
 * A topic tab's feed: a mix of things to read, edit and look at around one
 * article, from across the Wikimedia projects. Each source loads on its own;
 * one failing (search is sometimes "too busy") only drops its cards.
 *
 * - Suggested edits: English Wikipedia articles about the topic carrying a
 *   Growth task template, or linking to it with an "Add a link" recommendation.
 * - Reads: articles like the topic's (CirrusSearch `morelike:`).
 * - Images: the files on the topic's Wikipedia article (no search, so it holds
 *   up when Commons search is busy).
 * - Quotes: Wikiquote pages that mention the topic; their top-level quotes,
 *   the ones naming the topic first.
 * - Recipes: Wikibooks Cookbook pages with the topic in their title, so only
 *   culinary topics get any.
 * - Texts: Wikisource works with the topic in their title.
 * - Changes to review: the latest edit to the topic's article and its closest
 *   related ones, flagged as the Home's Review changes flags them.
 * - Discussions: busy threads on those articles' talk pages (the Home's
 *   Active discussions reads the noticeboards, which aren't about a topic).
 *
 * Every image comes with its size, so a card can keep the image's own shape.
 */

import { wikimediaApiFetchHeaders } from '@/config'

import {
  fetchThreads,
  toCard as toDiscussionCard,
  type Thread,
} from './loadActiveDiscussions'
import { quoteEditSummaryText } from './editSummary'
import { loadReviewChanges, type ChangeChip } from './loadReviewChanges'
import {
  ALL_TASK_TEMPLATES,
  LINK_RECOMMENDATION_ID,
  LINK_RECOMMENDATION_LABEL,
  taskTypeForTemplates,
} from './editTaskTypes'

export type TopicItemKind =
  | 'edit'
  | 'read'
  | 'image'
  | 'quote'
  | 'recipe'
  | 'text'
  | 'change'
  | 'discussion'

export interface TopicImage {
  url: string
  width: number
  height: number
}

export interface TopicItem {
  /** Unique across the feed. */
  key: string
  kind: TopicItemKind
  title: string
  description?: string
  image?: TopicImage
  /** Wiki page title the card opens (articles and edits stay in the prototype). */
  pageTitle?: string
  /** Real wiki URL, for items from other projects. */
  externalUrl?: string
  /** Suggested-edit task id and label. */
  task?: string
  taskLabel?: string
  /** A change's review flags, above its title. */
  chips?: ChangeChip[]
  /** Who or how many: a change's editor, a discussion's comment count. */
  byline?: string
  /** When: a change's edit, a discussion's latest reply ("3h ago"). */
  ago?: string
  /** A change's bytes added (+) or removed (−). */
  delta?: number
  /** A change's section, shown after the title (`Article →Section`). */
  section?: string
  /** Who made a change: shown by its icon. */
  userKind?: 'registered' | 'temporary' | 'anonymous'
  /** A change's revision id (thanks are per edit). */
  revid?: string
  /** A Wikisource text: drawn as a book or as a document page. */
  work?: TopicWork
}

export interface TopicWork {
  /** `book`: a whole, long work; `document`: a short standalone text or one part of a work. */
  form: 'book' | 'document'
  author?: string
  /** The work a part belongs to (`Wet Magic` for `Wet Magic/Chapter 6`). */
  partOf?: string
  /** A document's opening lines, line breaks kept (a poem's lines). */
  opening?: string
}

const WIKIPEDIA = 'en.wikipedia.org'
const CLIENT_TAG = 'build-your-home-topic'
/** Card images are a column wide (up to ~250px), so 2× for sharp screens. */
const THUMB_WIDTH = 500

interface ApiThumb {
  source?: string
  width?: number
  height?: number
}

interface ApiPage {
  title: string
  index?: number
  missing?: boolean
  description?: string
  extract?: string
  thumbnail?: ApiThumb
  templates?: { title: string }[]
  imageinfo?: {
    mime?: string
    width?: number
    height?: number
    thumburl?: string
    thumbwidth?: number
    thumbheight?: number
    descriptionurl?: string
  }[]
}

async function api(
  host: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<{ query?: { pages?: ApiPage[]; search?: { title: string; snippet?: string }[] }; parse?: { text?: string } }> {
  const search = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })
  const response = await fetch(`https://${host}/w/api.php?${search.toString()}`, {
    signal,
    headers: wikimediaApiFetchHeaders(CLIENT_TAG),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const data = await response.json()
  if (data?.error) throw new Error(data.error.info ?? data.error.code)
  return data
}

function orderedPages(data: { query?: { pages?: ApiPage[] } }): ApiPage[] {
  return [...(data.query?.pages ?? [])]
    .filter((page) => !page.missing)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
}

/**
 * The file an upload URL shows, the same for every size of it:
 * `…/commons/c/c1/Lina_Bo_Bardi.jpg` and `…/commons/thumb/c/c1/Lina_Bo_Bardi.jpg/400px-…`
 * are both `Lina_Bo_Bardi.jpg`.
 */
function imageFile(url: string): string {
  const match = /\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/.exec(url)
  return match ? decodeURIComponent(match[1]).replace(/ /g, '_') : url
}

/**
 * Commons cards showing a file an article card already shows (the article's
 * lead image): the article card is kept, the Commons one dropped.
 */
function withoutDuplicateImages(
  lists: Partial<Record<TopicItemKind, TopicItem[]>>,
): Partial<Record<TopicItemKind, TopicItem[]>> {
  const shown = new Set(
    Object.entries(lists).flatMap(([kind, items]) =>
      kind === 'image' ? [] : (items ?? []).flatMap((item) => (item.image ? [imageFile(item.image.url)] : [])),
    ),
  )
  const images = (lists.image ?? []).filter((item) => !item.image || !shown.has(imageFile(item.image.url)))
  return { ...lists, image: images }
}

function thumbImage(thumb: ApiThumb | undefined): TopicImage | undefined {
  if (!thumb?.source || !thumb.width || !thumb.height) return undefined
  return { url: thumb.source, width: thumb.width, height: thumb.height }
}

function wikiUrl(host: string, title: string): string {
  return `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
}

const quoted = (text: string) => text.replace(/"/g, '')

const ARTICLE_PROPS = {
  prop: 'pageimages|description',
  piprop: 'thumbnail',
  pithumbsize: String(THUMB_WIDTH),
}

/* ── Suggested edits ─────────────────────────────────────────────────────── */

async function fetchEdits(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const taskProps = {
    ...ARTICLE_PROPS,
    prop: 'templates|pageimages|description',
    tltemplates: ALL_TASK_TEMPLATES.map((name) => `Template:${name}`).join('|'),
    tllimit: 'max',
  }
  const [templated, links] = await Promise.allSettled([
    api(
      WIKIPEDIA,
      {
        action: 'query',
        ...taskProps,
        generator: 'search',
        gsrsearch: `hastemplate:"${ALL_TASK_TEMPLATES.join('|')}" "${quoted(topic)}"`,
        gsrnamespace: '0',
        gsrlimit: '6',
      },
      signal,
    ),
    api(
      WIKIPEDIA,
      {
        action: 'query',
        ...ARTICLE_PROPS,
        generator: 'search',
        gsrsearch: `hasrecommendation:link linksto:"${quoted(topic)}"`,
        gsrnamespace: '0',
        gsrlimit: '3',
      },
      signal,
    ),
  ])

  const items: TopicItem[] = []
  if (templated.status === 'fulfilled') {
    for (const page of orderedPages(templated.value)) {
      const type = taskTypeForTemplates(
        (page.templates ?? []).map((t) => t.title.replace(/^Template:/, '')),
      )
      if (!type) continue
      items.push({
        key: `edit:${page.title}`,
        kind: 'edit',
        title: page.title,
        description: page.description,
        image: thumbImage(page.thumbnail),
        pageTitle: page.title,
        task: type.id,
        taskLabel: type.label,
      })
    }
  }
  if (links.status === 'fulfilled') {
    for (const page of orderedPages(links.value)) {
      items.push({
        key: `edit:${page.title}`,
        kind: 'edit',
        title: page.title,
        description: page.description,
        image: thumbImage(page.thumbnail),
        pageTitle: page.title,
        task: LINK_RECOMMENDATION_ID,
        taskLabel: LINK_RECOMMENDATION_LABEL,
      })
    }
  }
  if (!items.length && templated.status === 'rejected') throw templated.reason
  return items
}

/* ── Reads ───────────────────────────────────────────────────────────────── */

async function fetchReads(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const [topicPage, related] = await Promise.allSettled([
    api(WIKIPEDIA, { action: 'query', ...ARTICLE_PROPS, titles: topic, redirects: '1' }, signal),
    api(
      WIKIPEDIA,
      {
        action: 'query',
        ...ARTICLE_PROPS,
        generator: 'search',
        gsrsearch: `morelike:${topic}`,
        gsrnamespace: '0',
        gsrlimit: '8',
      },
      signal,
    ),
  ])
  const pages = [
    ...(topicPage.status === 'fulfilled' ? orderedPages(topicPage.value) : []),
    ...(related.status === 'fulfilled' ? orderedPages(related.value) : []),
  ]
  if (!pages.length && related.status === 'rejected') throw related.reason
  return pages.map((page) => ({
    key: `read:${page.title}`,
    kind: 'read',
    title: page.title,
    description: page.description,
    image: thumbImage(page.thumbnail),
    pageTitle: page.title,
  }))
}

/* ── Images ──────────────────────────────────────────────────────────────── */

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/tiff'])

async function fetchImages(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const data = await api(
    WIKIPEDIA,
    {
      action: 'query',
      titles: topic,
      redirects: '1',
      generator: 'images',
      gimlimit: '40',
      prop: 'imageinfo',
      iiprop: 'url|size|mime',
      iiurlwidth: String(THUMB_WIDTH),
    },
    signal,
  )
  const items: TopicItem[] = []
  for (const page of data.query?.pages ?? []) {
    const info = page.imageinfo?.[0]
    if (!info?.thumburl || !info.mime || !IMAGE_MIMES.has(info.mime)) continue
    // Photos and artworks, not icons or small diagrams.
    if ((info.width ?? 0) < 400 || (info.height ?? 0) < 300) continue
    // The file name: Commons' own title and description are often in another language, and long.
    const name = page.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ')
    items.push({
      key: `image:${page.title}`,
      kind: 'image',
      title: name,
      image: {
        url: info.thumburl,
        width: info.thumbwidth ?? THUMB_WIDTH,
        height: info.thumbheight ?? THUMB_WIDTH,
      },
      externalUrl: info.descriptionurl,
    })
  }
  return items.slice(0, 8)
}

/* ── Quotes ──────────────────────────────────────────────────────────────── */

const WIKIQUOTE = 'en.wikiquote.org'

/** Sections after the quotes: cast lists, links and sources, not quotes. */
const END_SECTIONS = /^(cast|see also|external links|references|sources|further reading|notes)$/i

interface WikiquoteQuote {
  text: string
  /** Who said it, from the source line under the quote, when that starts with a name. */
  speaker?: string
}

/**
 * A person's name: 2 to 4 capitalised words, one short particle allowed
 * between them (`Frank Gehry`, `Vincent van Gogh`). Nothing like "As quoted
 * in", a date, or a title starting "The" (a newspaper, a book).
 */
const PERSON_NAME = /^[A-Z][\p{L}.'’-]+(?: (?:[a-z]{2,3} )?[A-Z][\p{L}.'’-]+){1,3}$/u

const isName = (text: string) => PERSON_NAME.test(text) && !/^The /.test(text)

/**
 * The speaker in a quote's source line, if it names one: the link it starts
 * with ("[[George W. Bush]] in his address…"), else its text up to the first
 * comma ("Frank Gehry, in an interview…").
 */
function speakerFrom(sourceLine: Element | null): string | undefined {
  if (!sourceLine) return undefined
  const lead = sourceLine.firstElementChild
  const leadText = lead?.textContent?.trim() ?? ''
  const startsWithLead =
    lead?.matches('a:not(.external)') &&
    (sourceLine.textContent ?? '').replace(/^[\s~—–-]+/, '').startsWith(leadText)
  if (startsWithLead && isName(leadText)) return leadText
  const text = (sourceLine.textContent ?? '').replace(/\s+/g, ' ').trim()
  const first = text.replace(/^[\s~—–-]+/, '').split(/[,(;:]/)[0].trim()
  return isName(first) ? first : undefined
}

/**
 * A page's top-level quotes: each list item's own text, without its nested
 * source lines, up to the closing sections. Items linking off-wiki are
 * citations or links, not quotes. On a theme page ("Building") the speaker is
 * in the source line, so it comes along when it names a person.
 */
function quotesFrom(html: string): WikiquoteQuote[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.querySelector('.mw-parser-output')
  if (!root) return []
  const lists: Element[] = []
  for (const child of root.children) {
    const heading = child.matches('h2, .mw-heading2') ? child.textContent?.trim() ?? '' : ''
    if (heading && END_SECTIONS.test(heading)) break
    if (child.tagName === 'UL') lists.push(child)
  }
  const quotes: WikiquoteQuote[] = []
  for (const li of lists.flatMap((ul) => [...ul.querySelectorAll(':scope > li')])) {
    if (li.querySelector(':scope > a.external')) continue
    const sourceLine = li.querySelector(':scope > ul > li, :scope > dl > dd')
    const copy = li.cloneNode(true) as Element
    copy.querySelectorAll('ul, ol, dl, sup, .reference').forEach((el) => el.remove())
    const text = (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (text.length >= 60 && text.length <= 220) {
      quotes.push({ text, speaker: speakerFrom(sourceLine) })
    }
  }
  return quotes
}

async function fetchQuotes(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const search = await api(
    WIKIQUOTE,
    { action: 'query', list: 'search', srsearch: topic, srnamespace: '0', srlimit: '3' },
    signal,
  )
  const pages = (search.query?.search ?? []).map((hit) => hit.title)
  const word = topic.toLowerCase()
  const parsed = await Promise.allSettled(
    pages.map((page) =>
      api(
        WIKIQUOTE,
        { action: 'parse', page, prop: 'text', disableeditsection: '1', redirects: '1' },
        signal,
      ).then((data) => ({ page, quotes: quotesFrom(data.parse?.text ?? '') })),
    ),
  )
  const items: TopicItem[] = []
  for (const result of parsed) {
    if (result.status !== 'fulfilled') continue
    const { page, quotes } = result.value
    // Quotes naming the topic first, then the page's opening ones.
    const names = (q: WikiquoteQuote) => q.text.toLowerCase().includes(word)
    const ranked = [...quotes.filter(names), ...quotes.filter((q) => !names(q))]
    for (const quote of ranked.slice(0, 2)) {
      items.push({
        key: `quote:${page}:${quote.text.slice(0, 40)}`,
        kind: 'quote',
        // As Lu's Wikitab quote card: the quote is the title (the card's quotes
        // icon marks it, so no quotation marks), the speaker under it: named in
        // the source line on a theme page, else the page (a person's).
        title: quote.text.replace(/^["“]|["”]$/g, '').trim(),
        description: quote.speaker ?? page,
        externalUrl: wikiUrl(WIKIQUOTE, page),
      })
    }
  }
  return items
}

/* ── Recipes and texts ───────────────────────────────────────────────────── */

const WIKIBOOKS = 'en.wikibooks.org'
const COOKBOOK_NAMESPACE = '102'
const WIKISOURCE = 'en.wikisource.org'

async function fetchRecipes(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const data = await api(
    WIKIBOOKS,
    {
      action: 'query',
      generator: 'search',
      gsrsearch: `intitle:${quoted(topic)}`,
      gsrnamespace: COOKBOOK_NAMESPACE,
      gsrlimit: '4',
      prop: 'pageimages|extracts',
      piprop: 'thumbnail',
      pithumbsize: String(THUMB_WIDTH),
      exintro: '1',
      explaintext: '1',
      exsentences: '2',
      exlimit: 'max',
    },
    signal,
  )
  return orderedPages(data).map((page) => ({
    key: `recipe:${page.title}`,
    kind: 'recipe',
    title: page.title.replace(/^Cookbook:/, ''),
    description: page.extract ? clip(page.extract, 120) : undefined,
    image: thumbImage(page.thumbnail),
    externalUrl: wikiUrl(WIKIBOOKS, page.title),
  }))
}

/* ── Texts: a book or a document ─────────────────────────────────────────── */

const TEXT_COUNT = 3
const AUTHOR_NAMESPACE = '102'

interface WikisourcePage extends ApiPage {
  pageprops?: Record<string, string>
  categories?: { title: string }[]
  links?: { title: string }[]
  revisions?: { slots?: { main?: { content?: string } } }[]
}

/**
 * Categories that file a long work: a book. The form ends the name ("Comedy
 * plays", not "Films based on plays"), or a collection starts it ("Collections
 * of poetry"); checked before the short ones, so a poetry collection is a book.
 */
const LONG_FORMS =
  /\b(novels?|novellas?|plays|drama|collections?|anthologies|treatises|epics?|memoirs|autobiographies)$|^(collections?|anthologies) of\b/i
/** Categories that file a short text: a document. */
const SHORT_FORMS =
  /\b(poems?|poetry|sonnets?|speeches|addresses|letters|correspondence|essays?|articles?|stories|sermons?|hymns?|songs?|proclamations?|biographies|obituaries|reviews?|lectures?|editorials?|pamphlets?|declarations?|decrees?|orders?)\b/i

/** A template parameter's plain text: `[[Author:X|Y]]` → Y, `''T''` → T, `(1564-1616)` dropped. */
function templateParam(wikitext: string, name: string): string | undefined {
  const match = new RegExp(`\\|\\s*${name}\\s*=((?:\\[\\[[^\\]]*\\]\\]|[^|\\n}[])*)`, 'i').exec(wikitext)
  const value = match?.[1]
    ?.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/\s*\(\d{3,4}[–-]\d{3,4}\)\s*$/, '')
    .trim()
  return value || undefined
}

const authorName = (link: string) => link.replace(/^Author:/, '').replace(/\s*\([^)]*\)\s*$/, '')

/**
 * Book or document, from what the search already returns (categories,
 * wikitext), in this order:
 * 1. A subpage (`Work/Part`) is one chapter, poem or article of a bigger work: a document.
 * 2. Filed as a long form (novels, plays, collections…): a book.
 * 3. Filed as a short form (poems, speeches, letters, essays…): a document.
 * 4. A contents page (links to two or more of its own subpages, its chapters): a book.
 * 5. A versions page (one work's editions) whose editions are whole pages: a
 *    book; when each is a part of a bigger book (a tale in a collection), a document.
 * 6. Anything else is a single page of text: a document.
 */
function workForm(page: WikisourcePage, wikitext: string): TopicWork['form'] {
  if (page.title.includes('/')) return 'document'
  const categories = (page.categories ?? []).map((c) => c.title.replace(/^Category:/, ''))
  if (categories.some((c) => LONG_FORMS.test(c))) return 'book'
  if (categories.some((c) => SHORT_FORMS.test(c))) return 'document'
  const subpages = (page.links ?? []).filter((link) => link.title.startsWith(`${page.title}/`))
  if (subpages.length >= 2) return 'book'
  const versions = versionLinks(wikitext)
  if (versions.length && versions.some((title) => !title.includes('/'))) return 'book'
  return 'document'
}

/** A versions page's editions: the first link of each list item, not an author or a portal. */
function versionLinks(wikitext: string): string[] {
  if (!/\{\{\s*versions\b/i.test(wikitext)) return []
  return [...wikitext.matchAll(/^\*[^[\n]*\[\[([^\]|#]+)/gm)]
    .map((match) => match[1].trim())
    .filter((title) => !/^(author|portal|category|file|index|page|w|wikipedia):/i.test(title))
}

/** What isn't the text on a rendered Wikisource page: its header, notes, page numbers, references. */
const NOT_TEXT =
  'style, script, .ws-noexport, .noprint, .wst-header, .similar, sup, .reference, .references, .mw-references-wrap, .pagenum, .ws-pagenum, table, h1, h2, h3, h4, h5, h6, .mw-heading'

/**
 * A text's opening: its first paragraphs (a poem's stanzas, line breaks kept),
 * skipping short centred lines such as its own title and byline.
 */
function openingFrom(html: string): string | undefined {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.querySelector('.mw-parser-output')
  if (!root) return undefined
  root.querySelectorAll(NOT_TEXT).forEach((el) => el.remove())
  root.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  const blocks: string[] = []
  for (const block of root.querySelectorAll('p, dd')) {
    const text = (block.textContent ?? '')
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
    if (text.length < 25) continue
    blocks.push(text)
    if (blocks.join('\n').length > 400) break
  }
  return blocks.length ? clip(blocks.join('\n'), 400) : undefined
}

async function fetchOpening(title: string, signal: AbortSignal): Promise<string | undefined> {
  const data = await api(
    WIKISOURCE,
    { action: 'parse', page: title, prop: 'text', disableeditsection: '1', redirects: '1' },
    signal,
  )
  return openingFrom(data.parse?.text ?? '')
}

/**
 * Wikisource works with the topic in their title, without disambiguation
 * pages. Each is a book or a document (`workForm`); a document comes with its
 * opening lines, from the first edition when the page lists versions.
 */
async function fetchTexts(topic: string, signal: AbortSignal): Promise<TopicItem[]> {
  const data = await api(
    WIKISOURCE,
    {
      action: 'query',
      generator: 'search',
      gsrsearch: `intitle:${quoted(topic)}`,
      gsrnamespace: '0',
      gsrlimit: '8',
      prop: 'revisions|pageprops|categories|links',
      rvprop: 'content',
      rvslots: 'main',
      ppprop: 'disambiguation',
      clshow: '!hidden',
      cllimit: 'max',
      // Its chapters (main namespace) and its authors (Author:).
      plnamespace: `0|${AUTHOR_NAMESPACE}`,
      pllimit: 'max',
    },
    signal,
  )
  const pages = (orderedPages(data) as WikisourcePage[])
    .filter((page) => page.pageprops?.disambiguation === undefined)
    .slice(0, TEXT_COUNT)

  return Promise.all(
    pages.map(async (page): Promise<TopicItem> => {
      const wikitext = page.revisions?.[0]?.slots?.main?.content ?? ''
      const form = workForm(page, wikitext)
      const parts = page.title.split('/')
      const ownTitle = templateParam(wikitext, 'title')
      const title = ownTitle && !ownTitle.startsWith('..') ? ownTitle : parts[parts.length - 1]
      const authorLinks = (page.links ?? []).filter((link) => link.title.startsWith('Author:'))
      const author =
        templateParam(wikitext, 'author') ??
        templateParam(wikitext, 'override_author')?.replace(/^by\s+/i, '') ??
        (authorLinks.length === 1 ? authorName(authorLinks[0].title) : undefined)
      const opening =
        form === 'document'
          ? await fetchOpening(versionLinks(wikitext)[0] ?? page.title, signal).catch(() => undefined)
          : undefined
      return {
        key: `text:${page.title}`,
        kind: 'text',
        title,
        description: author,
        externalUrl: wikiUrl(WIKISOURCE, page.title),
        work: {
          form,
          author: author ? authorName(author) : undefined,
          partOf: parts.length > 1 ? parts[0] : undefined,
          opening,
        },
      }
    }),
  )
}

/* ── Changes and discussions ─────────────────────────────────────────────── */

const CHANGE_COUNT = 3
const DISCUSSION_COUNT = 3

async function fetchChanges(seeds: string[], signal: AbortSignal): Promise<TopicItem[]> {
  const cards = await loadReviewChanges(seeds, signal)
  return cards.slice(0, CHANGE_COUNT).map((card) => ({
    key: `change:${card.key}`,
    kind: 'change',
    title: card.title,
    // The editor's own words (quoted); the section moves to the title.
    description: quoteEditSummaryText(card.summaryText) || undefined,
    externalUrl: card.href,
    chips: card.chips,
    byline: card.user,
    ago: card.ago,
    delta: card.delta,
    section: card.section,
    userKind: card.userKind,
    revid: card.key,
  }))
}

/** Threads quiet for longer than this aren't "active". */
const ACTIVE_WITHIN_MS = 365 * 24 * 60 * 60_000
/** WikiProjects read per topic (from the article's talk-page banners). */
const WIKIPROJECT_COUNT = 2

/** The WikiProjects whose banners sit on an article's talk page, as their talk pages. */
async function wikiProjectTalkPages(title: string, signal: AbortSignal): Promise<string[]> {
  const data = await api(
    WIKIPEDIA,
    {
      action: 'query',
      titles: `Talk:${title}`,
      prop: 'templates',
      tlnamespace: '10',
      tllimit: 'max',
    },
    signal,
  )
  const templates = (data.query?.pages?.[0]?.templates ?? []).map((t) => t.title)
  return templates
    .map((t) => t.replace(/^Template:/, ''))
    .filter((name) => /^WikiProject /.test(name) && !/banner|shell/i.test(name))
    .slice(0, WIKIPROJECT_COUNT)
    .map((name) => `Wikipedia talk:${name}`)
}

/**
 * Busy threads about the topic: the talk pages of its article and closest
 * related ones, and of the WikiProjects covering it, with a reply in the last
 * year. Most recent reply first.
 */
async function fetchDiscussions(titles: string[], signal: AbortSignal): Promise<TopicItem[]> {
  const projects = await wikiProjectTalkPages(titles[0], signal).catch(() => [] as string[])
  const pages = [...titles.map((title) => `Talk:${title}`), ...projects]
  const boards = await Promise.allSettled(pages.map((page) => fetchThreads(page, signal)))
  const since = Date.now() - ACTIVE_WITHIN_MS
  const threads = boards
    .flatMap((board) => (board.status === 'fulfilled' ? board.value : []))
    .filter((thread) => Date.parse(thread.latestReply) >= since)
    .sort((a: Thread, b: Thread) => b.latestReply.localeCompare(a.latestReply))
    .slice(0, DISCUSSION_COUNT)
  return threads.map((thread) => {
    const card = toDiscussionCard(thread)
    return {
      key: `discussion:${card.key}`,
      kind: 'discussion',
      title: card.title,
      description: card.board,
      externalUrl: card.href,
      byline: card.comments,
      ago: card.ago,
    }
  })
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/* ── The mix ─────────────────────────────────────────────────────────────── */

/** The order sources take turns in, so kinds alternate down the feed. */
const TURNS: TopicItemKind[] = [
  'read',
  'image',
  'edit',
  'quote',
  'image',
  'change',
  'recipe',
  'read',
  'discussion',
  'text',
  'edit',
  'image',
]

const MAX_ITEMS = 28
/**
 * Cards shown from the fast sources before the slow ones (changes and
 * discussions) arrive. They keep their places when the rest lands, so the
 * board only grows below them.
 */
const SETTLED_ITEMS = 12

const itemId = (item: TopicItem) => (item.pageTitle ? `page:${item.pageTitle}` : item.key)

/** Kinds take turns; the same article as a read and an edit keeps whichever came first. */
function interleave(
  lists: Partial<Record<TopicItemKind, TopicItem[]>>,
  max: number,
  seen = new Set<string>(),
): TopicItem[] {
  const queues = Object.fromEntries(
    TURNS.map((kind) => [kind, [...(lists[kind] ?? [])].filter((item) => !seen.has(itemId(item)))]),
  ) as Record<TopicItemKind, TopicItem[]>
  const out: TopicItem[] = []
  while (out.length < max && Object.values(queues).some((q) => q.length)) {
    for (const kind of TURNS) {
      const item = queues[kind].shift()
      if (!item || seen.has(itemId(item))) continue
      seen.add(itemId(item))
      out.push(item)
      if (out.length >= max) break
    }
  }
  return out
}

async function settled(
  sources: [TopicItemKind, Promise<TopicItem[]>][],
): Promise<Partial<Record<TopicItemKind, TopicItem[]>>> {
  const results = await Promise.allSettled(sources.map(([, load]) => load))
  return Object.fromEntries(
    sources.map(([kind], i) => {
      const result = results[i]
      return [kind, result.status === 'fulfilled' ? result.value : []]
    }),
  )
}

export interface TopicFeedLoad {
  /** The fast sources' cards. */
  first: Promise<TopicItem[]>
  /** The whole feed: `first`'s leading cards in place, the rest mixed with changes and discussions. */
  full: Promise<TopicItem[]>
}

const cache = new Map<string, TopicFeedLoad>()

/** The topic's mixed feed, in two steps. Cached for the page view; a failed load is retried next time. */
export function loadTopicFeed(topic: string): TopicFeedLoad {
  const cached = cache.get(topic)
  if (cached) return cached

  // Never aborted: a load finishes into the cache even if the tab is left meanwhile.
  const signal = new AbortController().signal
  const reads = fetchReads(topic, signal)
  // Changes and discussions follow the topic's article and its closest related ones.
  const articles = reads
    .then((items) => items.flatMap((item) => (item.pageTitle ? [item.pageTitle] : [])))
    .catch(() => [] as string[])
    .then((titles) => (titles.length ? titles : [topic]))

  const fastLists = settled([
    ['edit', fetchEdits(topic, signal)],
    ['read', reads],
    ['image', fetchImages(topic, signal)],
    ['quote', fetchQuotes(topic, signal)],
    ['recipe', fetchRecipes(topic, signal)],
    ['text', fetchTexts(topic, signal)],
  ])
  const slowLists = settled([
    ['change', articles.then((titles) => fetchChanges(titles.slice(0, 4), signal))],
    ['discussion', articles.then((titles) => fetchDiscussions(titles.slice(0, 3), signal))],
  ])

  const first = fastLists.then((lists) => {
    const items = interleave(withoutDuplicateImages(lists), MAX_ITEMS)
    if (!items.length) throw new Error('Nothing loaded for this topic.')
    return items
  })

  const full = Promise.all([first, fastLists, slowLists]).then(([firstItems, fast, slow]) => {
    const head = firstItems.slice(0, SETTLED_ITEMS)
    const seen = new Set(head.map(itemId))
    const tail = interleave(withoutDuplicateImages({ ...fast, ...slow }), MAX_ITEMS - head.length, seen)
    return [...head, ...tail]
  })

  const load = { first, full }
  cache.set(topic, load)
  full.catch(() => cache.delete(topic))
  return load
}
