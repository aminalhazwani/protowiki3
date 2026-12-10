import { useRoute, useRouter } from 'vue-router'

import { preservedQueryFromLocationQuery } from '@/appearance/url-query'
import { registerAccountActions } from '@/components/chrome/accountActions'

import { HOME_PATH } from './home/homeRoutes'

/**
 * The username in the header opens this prototype's copy of Home. Call in
 * `<script setup>` of every Discrepancy page; it stops when the page unmounts.
 */
export function useDiscrepancyUserPage(): void {
  const route = useRoute()
  const router = useRouter()
  registerAccountActions({
    userPage() {
      void router.push({ path: HOME_PATH, query: preservedQueryFromLocationQuery(route.query) })
    },
  })
}
