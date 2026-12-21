export interface CreatePageState {
  errors: Partial<Record<'title' | 'slug', string>>
  message: string | null
}
