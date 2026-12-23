/**
 * The kinds of discussions the Active discussions dialog offers, grouped as the
 * design groups them, and where each one's threads come from on English
 * Wikipedia: named pages, a talk namespace (the pages with the latest
 * DiscussionTools replies), or the discussions listed by {{Centralized discussion}}.
 */

export type DiscussionSource =
  | { kind: 'pages'; pages: readonly string[] }
  | { kind: 'namespace'; namespace: number; prefix?: string }
  | { kind: 'centralized' }

export interface DiscussionType {
  id: string
  label: string
  description: string
  source: DiscussionSource
}

export interface DiscussionTypeGroup {
  label: string
  types: readonly DiscussionType[]
}

export const DISCUSSION_TYPE_GROUPS: readonly DiscussionTypeGroup[] = [
  {
    label: 'Discussion pages',
    types: [
      {
        id: 'user-talk',
        label: 'User talk',
        description: 'Discussions between contributors.',
        source: { kind: 'namespace', namespace: 3 },
      },
      {
        id: 'article-talk',
        label: 'Article talk',
        description: 'Discussions about improving an article.',
        source: { kind: 'namespace', namespace: 1 },
      },
      {
        id: 'wikiproject',
        label: 'WikiProject',
        description: 'Topic-specific discussions.',
        source: { kind: 'namespace', namespace: 5, prefix: 'Wikipedia talk:WikiProject' },
      },
    ],
  },
  {
    label: 'Community pages',
    types: [
      {
        id: 'teahouse',
        label: 'Teahouse',
        description: 'Help forum for new editors.',
        source: { kind: 'pages', pages: ['Wikipedia:Teahouse'] },
      },
      {
        id: 'village-pump',
        label: 'Village pump',
        description: 'Central forum for policies, technical issues, and proposals.',
        source: {
          kind: 'pages',
          pages: [
            'Wikipedia:Village pump (miscellaneous)',
            'Wikipedia:Village pump (technical)',
            'Wikipedia:Village pump (idea lab)',
            'Wikipedia:Village pump (policy)',
            'Wikipedia:Village pump (proposals)',
          ],
        },
      },
      {
        id: 'centralized',
        label: 'Centralized discussion',
        description: 'Discussions seeking wider community input.',
        source: { kind: 'centralized' },
      },
    ],
  },
  {
    label: 'Help pages',
    types: [
      {
        id: 'contents',
        label: 'Contents',
        description: 'FAQs and community support for reading and editing Wikipedia.',
        // The help forum Help:Contents points to.
        source: { kind: 'pages', pages: ['Wikipedia:Help desk'] },
      },
      {
        id: 'directory',
        label: 'Directory',
        description: 'Help pages organized by topic.',
        // The help pages' own talk pages.
        source: { kind: 'namespace', namespace: 13 },
      },
    ],
  },
]

export const DISCUSSION_TYPES: readonly DiscussionType[] = DISCUSSION_TYPE_GROUPS.flatMap(
  (group) => group.types,
)

export const ALL_DISCUSSION_TYPE_IDS: readonly string[] = DISCUSSION_TYPES.map((type) => type.id)

/* The design's example state. */
export const DEFAULT_DISCUSSION_TYPES: readonly string[] = ['teahouse', 'wikiproject']
