import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'

import { preservedQueryFromLocationQuery } from '@/appearance/url-query'

const USER_LINK_PATH: InjectionKey<string> = Symbol('protowiki-chrome-user-link')

/**
 * Make the Vector chrome's username a link, for pages under this component:
 * production's username goes to the user page, or with Growth's Homepage on,
 * to Special:Homepage. Without it the username stays an inert mock.
 */
export function provideChromeUserLink(path: string): void {
  provide(USER_LINK_PATH, path)
}

/** Where the username links (appearance query kept), or `null` when it's a mock. */
export function useChromeUserLink(): ComputedRef<RouteLocationRaw | null> {
  const route = useRoute()
  const path = inject(USER_LINK_PATH, null)
  return computed(() =>
    path ? { path, query: preservedQueryFromLocationQuery(route.query) } : null,
  )
}
