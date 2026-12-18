import type { InjectionKey } from 'vue'

/**
 * Optional hooks for the article toolbar's bookmark (save / unsave). A
 * prototype `provide`s them above `ArticleLive` / `ArticleCustom` to show its
 * own confirmation instead of `ArticleHeader`'s defaults. Each returns `true`
 * when it handled the moment, `false` to leave the default in place.
 */
export interface ArticleSaveHandlers {
  /** The article was just saved. Handled → no success toast. */
  onSaved?: (title: string) => boolean
  /**
   * The bookmark was pressed on a saved article. Handled → it stays saved
   * until the prototype calls `unsave` (e.g. from a confirmation sheet);
   * otherwise it's unsaved at once, as by default.
   */
  onUnsaveRequest?: (title: string, unsave: () => void) => boolean
}

export const ARTICLE_SAVE_HANDLERS: InjectionKey<ArticleSaveHandlers> = Symbol('articleSaveHandlers')
