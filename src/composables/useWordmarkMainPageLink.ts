import { computed, inject, provide, type InjectionKey } from 'vue'
import { useRoute } from 'vue-router'

import { preservedQueryFromLocationQuery } from '@/appearance/url-query'

/** English Wikipedia main page title (`ArticleWrapper` applies Main Page header chrome). */
export const WIKIPEDIA_MAIN_PAGE_TITLE = 'Main Page'

/** Gallery route for the Main Page template — canonical URL has no **`?title=`**. */
export const MAIN_PAGE_TEMPLATE_PATH = '/template-main-page'

const MAIN_PAGE_PATH: InjectionKey<string> = Symbol('protowiki-main-page-path')

/**
 * Send the wordmark (and Minerva's main-menu Home) to a prototype's own Main
 * Page, for pages under this component, instead of the Main Page template.
 */
export function provideWordmarkMainPagePath(path: string): void {
  provide(MAIN_PAGE_PATH, path)
}

/** Router **`to`** for the Wikipedia wordmark — the Main Page template (or a provided path), appearance query only. */
export function useWordmarkMainPageLink() {
  const route = useRoute()
  const path = inject(MAIN_PAGE_PATH, MAIN_PAGE_TEMPLATE_PATH)

  return computed(() => ({
    path,
    query: preservedQueryFromLocationQuery(route.query),
  }))
}
