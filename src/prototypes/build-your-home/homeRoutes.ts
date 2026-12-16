/** This prototype's own route (file-based, `build-your-home/index.vue`). */
export const HOME_PATH = '/build-your-home'

/** The tab bar's Saved page (`build-your-home/saved/index.vue`). */
export const SAVED_PATH = '/build-your-home/saved'

/** The Today tab's page (`build-your-home/today/index.vue`). */
export const TODAY_PATH = '/build-your-home/today'

/** A topic tab's page (`build-your-home/topic/[title]/index.vue`), one per article picked from +. */
export const TOPIC_PATH = '/build-your-home/topic'

/** A topic's page, its title in the URL as a wiki link has it (spaces as underscores). */
export function topicPath(title: string): string {
  return `${TOPIC_PATH}/${encodeURIComponent(title.replace(/ /g, '_'))}`
}

/** The topic title from the route's `title` param. */
export function topicTitleFromParam(param: string | string[] | undefined): string {
  const raw = Array.isArray(param) ? param[0] : param
  return (raw ?? '').replace(/_/g, ' ').trim()
}
