/** Rating summary rules, mirrors mobile app/(user)/UserRating.tsx. */
export type RatingStats = { total: number; average: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> }

/** Each value is rounded and clamped to 1..5 before counting. */
export function ratingStats(values: unknown[]): RatingStats {
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<1 | 2 | 3 | 4 | 5, number>
  let sum = 0
  for (const v of values) {
    const value = Math.min(5, Math.max(1, Math.round(Number(v) || 0))) as 1 | 2 | 3 | 4 | 5
    distribution[value] += 1
    sum += value
  }
  return { total: values.length, average: values.length ? sum / values.length : 0, distribution }
}

/** 4.5 -> "4,5"; no ratings -> "0,0". */
export function formatAverage(stats: RatingStats): string {
  return stats.total > 0 ? stats.average.toFixed(1).replace('.', ',') : '0,0'
}

/** 19.12.2026 */
export function ratingDate(value?: string): string {
  if (!value) return 'Bilinmeyen tarih'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'Bilinmeyen tarih'
  return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function emptyText(tab: 'ratings' | 'likes', carWash = true): { title: string; subtitle: string } {
  const label = carWash ? 'oto yıkama' : 'servis'
  return tab === 'ratings'
    ? { title: 'Değerlendirme Yok', subtitle: `Henüz ${label} değerlendirmesi yapmadınız.` }
    : { title: 'Beğeni Yok', subtitle: `Henüz ${label} beğenmediniz.` }
}
