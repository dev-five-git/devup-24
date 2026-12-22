export interface CreatePageState {
  errors: Partial<Record<'title' | 'slug', string>>
  message: string | null
  /** Made: the page to open. */
  to?: string
}
