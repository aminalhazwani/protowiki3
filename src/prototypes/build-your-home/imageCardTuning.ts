/**
 * The Commons image cards' fade, as numbers. `TopicFeed` reads
 * `imageCardTuningStyle()` on its root; the defaults below are the design. A
 * tuning panel can move them live (`ImageCardTuner.vue`, DialKit: kept out of
 * the repo, in the git stash "dialkit image card tuning panel").
 *
 * The picture's foot fades out to the card's colour over a zone at its
 * bottom (a share of the image's height, with a floor in px). Landscape
 * pictures (wider than tall) have their own, smaller zone: they're short, so
 * the portrait zone's floor would fade most of them away.
 *
 * - the picture, sharp, fades out over the first `sharpLength` of that zone;
 * - under it, a blurred copy fades out over the first `blurLength` of it.
 *
 * Each fade follows `curve`, drawn as a gradient of many stops, so neither has
 * a visible start or stop.
 */
import { reactive } from 'vue'

export const CURVES = ['sine in-out', 'linear', 'ease-in', 'ease-out', 'smootherstep'] as const
export type Curve = (typeof CURVES)[number]

export interface ImageCardTuning {
  /** The fade zone, as a share of the image's height (%). */
  zoneHeight: number
  /** …and at least this tall (px). */
  zoneMin: number
  /** The fade zone on landscape pictures, as a share of the image's height (%). */
  landscapeZoneHeight: number
  /** …and at least this tall (px). */
  landscapeZoneMin: number
  /** How much of the zone the sharp picture fades over (%). */
  sharpLength: number
  /** How much of the zone the blurred copy fades over (%). */
  blurLength: number
  /** The blurred copy's blur radius (px). */
  blur: number
  /** The blurred copy's opacity where it starts (%). */
  blurOpacity: number
  /** The shape of both fades. */
  curve: Curve
  /** How far the text rises over the picture, as a share of its height (%). */
  textOverlap: number
  /** Space above the title (px). */
  textPadding: number
}

export const IMAGE_CARD_DEFAULTS: ImageCardTuning = {
  zoneHeight: 50,
  zoneMin: 100,
  landscapeZoneHeight: 35,
  landscapeZoneMin: 40,
  sharpLength: 100,
  blurLength: 5,
  blur: 0,
  blurOpacity: 0,
  curve: 'smootherstep',
  textOverlap: 0,
  textPadding: 0,
}

/** The live values: the defaults, or whatever the tuning panel last set. */
export const imageCardTuning = reactive<ImageCardTuning>({ ...IMAGE_CARD_DEFAULTS })

/** Progress along a fade, 0 → 1, for t in 0 → 1. */
const EASE: Record<Curve, (t: number) => number> = {
  'sine in-out': (t) => (1 - Math.cos(Math.PI * t)) / 2,
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  smootherstep: (t) => t * t * t * (t * (t * 6 - 15) + 10),
}

const STOPS = 16

/**
 * A mask that holds `from` (an opacity) down to the zone's top, then fades to
 * 0 along `curve` over `length` (0–1) of the zone.
 */
function fadeMask(zone: string, length: number, from: number, curve: Curve): string {
  const ease = EASE[curve]
  const stops: string[] = []
  for (let i = 0; i <= STOPS; i++) {
    const t = i / STOPS
    const alpha = (from * (1 - ease(t))).toFixed(3)
    const at = (length * t).toFixed(4)
    stops.push(`rgb(0 0 0 / ${alpha}) calc(100% - ${zone} + ${zone} * ${at})`)
  }
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}

/** The sharp and blurred masks over a zone. */
function masks(zone: string, values: ImageCardTuning): [sharp: string, blur: string] {
  return [
    fadeMask(zone, values.sharpLength / 100, 1, values.curve),
    fadeMask(zone, values.blurLength / 100, values.blurOpacity / 100, values.curve),
  ]
}

/**
 * CSS custom properties for a feed's root, from the current values. A
 * landscape card takes the `-landscape` masks in place of the others.
 */
export function imageCardTuningStyle(values: ImageCardTuning = imageCardTuning): Record<string, string> {
  const [sharp, blur] = masks(`max(${values.zoneHeight}%, ${values.zoneMin}px)`, values)
  const [landscapeSharp, landscapeBlur] = masks(
    `max(${values.landscapeZoneHeight}%, ${values.landscapeZoneMin}px)`,
    values,
  )
  return {
    '--topic-image-sharp-mask': sharp,
    '--topic-image-blur-mask': blur,
    '--topic-image-sharp-mask-landscape': landscapeSharp,
    '--topic-image-blur-mask-landscape': landscapeBlur,
    '--topic-image-blur': `${values.blur}px`,
    '--topic-text-overlap': `${values.textOverlap}%`,
    '--topic-text-padding': `${values.textPadding}px`,
  }
}
