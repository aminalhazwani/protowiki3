/**
 * Wraps the first occurrence of `text` inside `scope` in a `<mark>`. Matches text
 * split across elements (Parsoid wraps `&nbsp;` in its own `<span>`, so a date like
 * "1 August 1900" is three text nodes), and spaces match non-breaking spaces.
 */
export function highlightFirst(scope: Element, text: string, className: string): HTMLElement | null {
  const needle = normalizeSpaces(text)
  const nodes: Text[] = []
  const starts: number[] = []
  let all = ''
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    nodes.push(node)
    starts.push(all.length)
    all += normalizeSpaces(node.data)
  }

  const index = all.indexOf(needle)
  if (index === -1) return null
  const end = index + needle.length

  const startNode = nodes.findIndex((node, i) => index < starts[i] + node.data.length)
  const endNode = nodes.findIndex((node, i) => end <= starts[i] + node.data.length)
  if (startNode === -1 || endNode === -1) return null

  const range = document.createRange()
  range.setStart(nodes[startNode], index - starts[startNode])
  range.setEnd(nodes[endNode], end - starts[endNode])

  const mark = document.createElement('mark')
  mark.className = className
  mark.append(range.extractContents())
  range.insertNode(mark)
  return mark
}

/** Puts a highlighted passage back as plain text. */
export function removeHighlight(mark: HTMLElement): void {
  mark.replaceWith(...mark.childNodes)
}

function normalizeSpaces(value: string): string {
  return value.replace(/ /g, ' ')
}
