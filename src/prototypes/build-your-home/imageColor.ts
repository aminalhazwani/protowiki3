/**
 * An image's colour, for a card whose text sits over the picture.
 *
 * After Wikipedia's Share card (Future Audiences, `WikimediaCustomizations`
 * extension, `ShareCard/utils/averageColor.js` and `ShareCardGraphic.vue`):
 *
 * - The colour is the **mean of the image's pixels, weighted by opacity**, read
 *   from a canvas. Here, of its **bottom half** only: the overlay meets the
 *   picture's foot, so that's the colour it should carry on. The image is loaded with `crossOrigin = 'anonymous'`
 *   (upload.wikimedia.org sends CORS headers), or its pixels can't be read.
 * - Dark or light by the **W3C AERT brightness test**:
 *   `(r·299 + g·587 + b·114) / 1000 < 128` is dark.
 * - Text keeps the colour's hue: the Share card takes it to lightness 1 on dark
 *   colours (white) and 0 on light ones (`oklch(from <colour> 1|0 c h)`).
 *
 * Two changes for a card's body text, which must meet WCAG AA (4.5:1):
 * - On light colours the text is a dark tint of the colour (OKLCH lightness
 *   0.3, the colour's hue) rather than black, darkened further only if it
 *   falls short of 4.5:1.
 * - On dark colours the text is white. The AERT test calls some mid tones dark
 *   where white only reaches ~4.4:1 (#777), so there the background is
 *   darkened, a step at a time, until white passes.
 *
 * One more: the pixels are read from a copy at most 64px across. The mean
 * barely moves, and a column of cards samples in well under a millisecond
 * each. Results are cached per image URL for the session.
 */

export interface ImageColor {
  /** The overlay's colour: the image's mean colour, darkened if white text needed it. */
  background: string
  /** White on dark colours, a dark tint of the colour on light ones. */
  text: string
  /** The AERT test's verdict on the image's own mean colour. */
  isDark: boolean
  /** WCAG contrast of `text` on `background`, ≥ 4.5. */
  contrast: number
}

/** WCAG AA for body text. */
const AA = 4.5
/** Longest side of the canvas the pixels are read from. */
const SAMPLE = 64
/** The dark tint's starting lightness on light colours (OKLCH). */
const DARK_TINT_L = 0.3

type Rgb = [number, number, number]

/* ── Colour maths ─────────────────────────────────────────────────────────── */

const toLinear = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const fromLinear = (c: number) => {
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, s)) * 255)
}

/** WCAG relative luminance. */
function luminance([r, g, b]: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** sRGB → OKLCH (Björn Ottosson's OKLab). */
function toOklch([r, g, b]: Rgb): [number, number, number] {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)]
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(A, B), Math.atan2(B, A)]
}

/** OKLCH → sRGB, clipped to the gamut. */
function fromOklch([L, C, h]: [number, number, number]): Rgb {
  const A = C * Math.cos(h)
  const B = C * Math.sin(h)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

const hex = (rgb: Rgb) => '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('')

/* ── The Share card's choice, held to AA ─────────────────────────────────── */

const WHITE: Rgb = [255, 255, 255]

/** The colours for text over `mean`. Exported for checking by hand. */
export function colorsFor(mean: Rgb): ImageColor {
  const [r, g, b] = mean
  const isDark = (r * 299 + g * 587 + b * 114) / 1000 < 128
  const [L, C, h] = toOklch(mean)

  if (isDark) {
    // White text; darken the background (same hue) until it passes.
    let background = mean
    for (let l = L; contrast(WHITE, background) < AA && l > 0; l -= 0.02) {
      background = fromOklch([Math.max(0, l), C, h])
    }
    return { background: hex(background), text: '#ffffff', isDark, contrast: contrast(WHITE, background) }
  }

  // A dark tint of the colour; darker (to black at worst) until it passes.
  let text = fromOklch([DARK_TINT_L, Math.min(C, 0.12), h])
  for (let l = DARK_TINT_L; contrast(text, mean) < AA && l > 0; l -= 0.03) {
    text = fromOklch([Math.max(0, l - 0.03), Math.min(C, 0.12), h])
  }
  return { background: hex(mean), text: hex(text), isDark, contrast: contrast(text, mean) }
}

/** Mean colour of a loaded image's bottom half, weighted by opacity; null if unreadable. */
function averageColor(img: HTMLImageElement): Rgb | null {
  const scale = Math.min(1, SAMPLE / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(img, 0, 0, width, height)

  // The bottom half: the rows the overlay grows out of.
  const top = Math.floor(height / 2)
  let data: Uint8ClampedArray
  try {
    data = context.getImageData(0, top, width, height - top).data
  } catch {
    return null // Not CORS-enabled.
  }

  const totals = [0, 0, 0]
  let alphaTotal = 0
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]
    totals[0] += data[i] * alpha
    totals[1] += data[i + 1] * alpha
    totals[2] += data[i + 2] * alpha
    alphaTotal += alpha
  }
  if (!alphaTotal) return null
  return totals.map((t) => Math.round(t / alphaTotal)) as Rgb
}

/* ── Per-URL cache ────────────────────────────────────────────────────────── */

const pending = new Map<string, Promise<ImageColor | null>>()
const known = new Map<string, ImageColor | null>()

/** The colour if it's already known (so a card shown again needs no wait). */
export function cachedImageColor(url: string): ImageColor | null | undefined {
  return known.get(url)
}

/** The image's colours, sampled once per URL; null if its pixels can't be read. */
export function imageColor(url: string): Promise<ImageColor | null> {
  let promise = pending.get(url)
  if (!promise) {
    promise = new Promise<ImageColor | null>((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.onload = () => {
        const mean = averageColor(img)
        resolve(mean ? colorsFor(mean) : null)
      }
      img.onerror = () => resolve(null)
      img.src = url
    }).then((color) => {
      known.set(url, color)
      return color
    })
    pending.set(url, promise)
  }
  return promise
}
