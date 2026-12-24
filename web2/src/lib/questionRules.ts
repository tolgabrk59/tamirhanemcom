import { getStrapiImageUrl } from './utils'

type Picture = string | { url?: string; data?: { attributes?: { url?: string } } | null } | null
export type Question = {
  id: number
  question: string
  answer?: string | null
  status: string
  createdAt?: string
  answeredAt?: string
  customer?: {id?: number; username?: string}
  service?: {id: number; name: string; ProfilePicture?: Picture}
}
export type Business = {id: number; name: string; location?: string; picture?: string; rating?: number; ratingCount?: number}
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

// The stored business type decides the "Soru Sor" catalog; like mobile it does not read the car_wash flag.
export function questionCatalog(owner: boolean, carWash: boolean) {
  return owner ? null : carWash ? 'questions/wash-services' : 'questions/services'
}

/** Counted before search and status: the summary does not change while the list is filtered. */
export function questionCounts(rows: Question[]) {
  const count = (status: string) => rows.filter(row => row.status === status).length
  return { total: rows.length, answered: count('answered'), pending: count('pending') }
}

/** A relative upload address is completed with the API host; '' when there is no photo. */
export function pictureUrl(picture: Picture | undefined): string {
  const url = typeof picture === 'string' ? picture : picture?.url ?? picture?.data?.attributes?.url
  return url ? getStrapiImageUrl(url) : ''
}

/** 19.12.2026 12:05 */
export function questionDate(value?: string | null): string {
  const date = new Date(value || NaN)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('tr-TR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

/** wide: from md the ask button stands in the page header, not below the list. */
export function emptyQuestionText(owner: boolean, carWash: boolean, filtered: boolean): { title: string; subtitle: string; wide: string } {
  if (filtered) return { title: 'Arama kriterlerine uygun soru bulunamadı', subtitle: '', wide: '' }
  const wash = carWash ? 'oto yıkama ' : ''
  if (owner) return { title: `Henüz size ${wash}soru sorulmamış`, subtitle: '', wide: '' }
  const first = `İlk ${wash}sorunuzu sormak için `
  return {
    title: `Henüz ${carWash ? 'oto yıkama servisi hakkında ' : ''}soru sormamışsınız`,
    subtitle: first + 'aşağıdaki butona tıklayın',
    wide: first + 'Soru Sor düğmesine tıklayın',
  }
}
