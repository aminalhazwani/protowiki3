/**
 * Today's discrepancy, shared by the Main Page box, the article's check card and
 * the Home module. Swap these to feature another article; the rest of the copy
 * stays the same. Write each place as a whole lowercase phrase ("the infobox"),
 * and put values that are words or names in quotes ('"Nikolai"').
 */
export const discrepancy = {
  article: 'George V station',
  placeA: 'the "History" section',
  valueA: '13 August 1900',
  /** Optional CSS selector to look for `valueA` in; the first match in the article otherwise. */
  inA: undefined as string | undefined,
  placeB: 'the infobox',
  valueB: '1 August 1900',
  inB: '.infobox' as string | undefined,
  /** Heading id of the section listing the article's sources (`References`, `Notes`, …). */
  sourcesSection: 'References',
}

/** The prototype's article page. */
export const DISCREPANCY_PATH = '/discrepancy'

/** Query flag on links to the article: open it with the details highlighted and the check card. */
export const DISCREPANCY_QUERY = 'discrepancy'

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
