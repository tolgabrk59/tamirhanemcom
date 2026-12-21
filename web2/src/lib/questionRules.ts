export type Question = {
  id: number
  question: string
  answer?: string | null
  status: string
  createdAt?: string
  answeredAt?: string
  customer?: {username?: string}
  service?: {id: number; name: string}
}
export type Business = {id: number; name: string; location?: string}
export type Filter = 'all' | 'answered' | 'pending'

export function questionList(rows: Question[], query: string, filter: Filter) {
  const text = query.toLowerCase()
  return rows.filter(row =>
    (filter === 'all' || row.status === filter) &&
    (!text.trim() || [row.question, row.service?.name, row.customer?.username]
      .some(value => value?.toLowerCase().includes(text))))
}

export function washQuestions(rows: Question[], services: Business[]) {
  const ids = new Set(services.map(service => service.id))
  return ids.size ? rows.filter(row => ids.has(Number(row.service?.id))) : rows
}

export function serviceOptions(rows: Business[], query: string) {
  const text = query.toLowerCase()
  return !text.trim() ? rows : rows.filter(row =>
    row.name.toLowerCase().includes(text) || row.location?.toLowerCase().includes(text))
}
