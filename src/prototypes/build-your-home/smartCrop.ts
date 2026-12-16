/**
 * Where to crop an article's picture to a square: from the Wikimedia Image
 * Service on Toolforge (https://wiki-display-image.toolforge.org/).
 *
 * `/json/en/<title>?width=W&height=H` finds the article's page image and the
 * best W×H crop of its W-wide thumbnail: around the faces when it finds any
 * (pigo), otherwise around the busiest part of the picture (smartcrop). It
 * sends CORS headers and browsers keep the answer for a day.
 *
 * The service doesn't cut the image; it gives the crop box in the pixels of
 * its own thumbnail. A card keeps loading its usual thumbnail and only moves
 * it: the box becomes a `background-position` for Codex's thumbnail (which
 * covers its square). Same file, same shape, so the position carries over at
 * any size. The service looks at the same 500px thumbnail the card shows:
 * smaller ones are quicker but miss faces (Rhian Teasdale, Billie Eilish are
 * found at 500, not at 120 or 330).
 *
 * Faces only, as the service advises: without one its crop follows edges and
 * colour, which works on some pictures (the Eiffel Tower in a Paris skyline)
 * and cuts the top off others (a tower, a skyscraper). `FACELESS_TRUST` sets
 * how far a faceless crop moves from the centre: 0 not at all, 1 all the way.
 *
 * Never on the critical path: a card shows a centre crop until the answer
 * comes, and keeps it if the service fails, is slow, or picked another file.
 */

/** A `background-position`, in percent of the picture's spare width and height. */
export interface CropFocus {
  x: number
  y: number
}

const SERVICE = 'https://wiki-display-image.toolforge.org/json/en/'
/** The thumbnail the service analyses: `THUMB_WIDTH` in `topicFeed.ts`. */
const ANALYSE_WIDTH = 500
/**
 * After this, the card keeps its centre crop. A first look at a picture takes
 * the service 1–2s, 4–6s when a feed asks for eight at once; it then keeps the
 * answer, and later asks take under half a second.
 */
const TIMEOUT_MS = 10000
/** How far to follow a crop that found no face: 0 keeps the centre. */
const FACELESS_TRUST = 0

interface ServiceAnswer {
  file?: string
  thumbnail?: { width: number; height: number }
  crop?: { x: number; y: number; width: number; height: number; faces?: unknown[] }
}

/** Per file, so the same picture on two cards asks once. */
const cache = new Map<string, Promise<CropFocus | null>>()

/** `File:Wet Leg O2.jpg` and `Wet_Leg_O2.jpg` are the same file. */
function fileKey(name: string): string {
  return name.replace(/^File:/, '').replace(/ /g, '_')
}

/** Where `offset` sits in the picture's `spare` length, moved `trust` of the way from the centre. */
function percent(offset: number, spare: number, trust: number): number {
  if (spare <= 0) return 50
  const crop = Math.min(100, Math.max(0, (offset / spare) * 100))
  return 50 + (crop - 50) * trust
}

async function ask(title: string, file: string, signal?: AbortSignal): Promise<CropFocus | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const stop = () => controller.abort()
  signal?.addEventListener('abort', stop)
  try {
    const params = new URLSearchParams({
      width: String(ANALYSE_WIDTH),
      height: String(ANALYSE_WIDTH),
      fallback: 'none',
    })
    const response = await fetch(
      `${SERVICE}${encodeURIComponent(title.replace(/ /g, '_'))}?${params}`,
      { signal: controller.signal },
    )
    if (!response.ok) return null
    const data: ServiceAnswer = await response.json()
    const { thumbnail, crop } = data
    // The article's picture may have changed since the card was built.
    if (!thumbnail || !crop || !data.file || fileKey(data.file) !== file) return null
    const trust = crop.faces?.length ? 1 : FACELESS_TRUST
    if (!trust) return null
    return {
      x: percent(crop.x, thumbnail.width - crop.width, trust),
      y: percent(crop.y, thumbnail.height - crop.height, trust),
    }
  } catch {
    // Aborted, offline or slow: try again next time rather than remember it.
    cache.delete(file)
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

/**
 * The square crop of `file` (the card's picture, as `imageFile` names it),
 * which is the page image of the article `title`. `null`: keep the centre.
 */
export function squareCropFocus(
  title: string,
  file: string,
  signal?: AbortSignal,
): Promise<CropFocus | null> {
  let pending = cache.get(file)
  if (!pending) {
    pending = ask(title, file, signal)
    cache.set(file, pending)
  }
  return pending
}
