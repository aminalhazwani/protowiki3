import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { MODULE_URL_PARAMS, moduleParams, readModuleParams } from './homeModules'

/* Read from the URL once per page load; after that the state writes the URL. */
let initialized = false

/**
 * Keeps the module settings in the URL (`?new=`, `?message=`, `?nofilters=`,
 * `?nomore=`), so a state can be shared as a link. The URL is read on the first
 * page of the visit; after that every change, and every move between the Home
 * and a module's own page, writes it back.
 */
export function useHomeModuleUrl(): void {
  const route = useRoute()
  const router = useRouter()

  if (!initialized) {
    initialized = true
    const params: Record<string, string> = {}
    for (const key of MODULE_URL_PARAMS) {
      const value = route.query[key]
      if (typeof value === 'string') params[key] = value
    }
    readModuleParams(params)
  }

  function write(): void {
    const wanted = moduleParams()
    const query = { ...route.query }
    let changed = false
    for (const key of MODULE_URL_PARAMS) {
      const value = wanted[key]
      if ((query[key] ?? undefined) === value) continue
      changed = true
      if (value === undefined) delete query[key]
      else query[key] = value
    }
    if (changed) void router.replace({ query, hash: route.hash })
  }

  // `moduleParams` reads the whole state, so any change is seen; the path, for a new page.
  watch(() => [moduleParams(), route.path], write, { immediate: true })
}
