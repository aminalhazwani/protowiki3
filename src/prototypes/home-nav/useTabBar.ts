import { ref } from 'vue'

/**
 * Is the bottom tab bar on screen? `NavTabBar` keeps it current (false when
 * there's no tab bar, or it has slid away); others — the removed toast that
 * floats above it — follow it.
 */
export const tabBarShown = ref(false)
