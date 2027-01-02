const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

export const MAX_APPOINTMENT_CATEGORIES = 20

// Strapi contract (my-strapi-v4-backend): appointment.category is manyToOne to category, so only
// one real id fits; `note` (string) and `faultDescription` (text) are plain fields.
// A non-wash request names its categories either as a string array (`categories`) or as one legacy
// string (`category`). Anything else (non-string entries, blanks, more than 20 names) is malformed
// and rejected before any Strapi write.
export function parseAppointmentCategories(input: unknown): { names: string[]; error?: string } {
  const list = Array.isArray(input) ? input : [input]
  // `categories: []` is an explicit empty selection, not a missing one: a non-wash booking names at least one category.
  if (Array.isArray(input) && !input.length) return { names: [], error: 'Geçersiz kategori seçimi.' }
  if (list.some((v) => typeof v !== 'string' || !v.trim())) return { names: [], error: 'Geçersiz kategori seçimi.' }
  const names = [...new Set((list as string[]).map((v) => v.trim()))]
  if (names.length > MAX_APPOINTMENT_CATEGORIES) return { names: [], error: 'Çok fazla kategori seçildi.' }
  return { names }
}

// Every chosen name is resolved on its own with one bounded `$in` lookup. The caller refuses a
// partial result (some names unknown to Strapi) instead of creating a booking that silently lost
// categories. No throw: a failed lookup reports `resolved: 0`.
export async function resolveAppointmentCategories(
  input: unknown,
  authHeader: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ names: string[]; canonicalNames: string[]; primaryId: number | null; resolved: number; error?: string }> {
  const parsed = parseAppointmentCategories(input)
  if (parsed.error) return { names: [], canonicalNames: [], primaryId: null, resolved: 0, error: parsed.error }
  const { names } = parsed
  if (!names.length) return { names, canonicalNames: [], primaryId: null, resolved: 0 }
  const params = new URLSearchParams()
  names.forEach((name, i) => params.set(`filters[name][$in][${i}]`, name))
  params.set('pagination[pageSize]', '100')
  try {
    const response = await fetchImpl(`${STRAPI_API}/categories?${params.toString()}`, { headers: authHeader, cache: 'no-store' })
    if (!response.ok) return { names, canonicalNames: [], primaryId: null, resolved: 0 }
    const result = await response.json()
    const rows: { id?: unknown; attributes?: { name?: string } }[] = Array.isArray(result?.data) ? result.data : []
    const canonical = new Map<string, { id: number; name: string }>()
    for (const row of rows) {
      const rowName = String(row.attributes?.name ?? '').trim()
      const id = Number(row.id)
      if (rowName && Number.isSafeInteger(id)) canonical.set(rowName.toLocaleLowerCase('tr'), { id, name: rowName })
    }
    const canonicalNames = names.map((name) => canonical.get(name.toLocaleLowerCase('tr'))?.name ?? name)
    const resolved = names.filter((name) => canonical.has(name.toLocaleLowerCase('tr'))).length
    const primaryId = resolved === names.length ? canonical.get(names[0].toLocaleLowerCase('tr'))?.id ?? null : null
    return { names, canonicalNames, primaryId, resolved }
  } catch {
    return { names, canonicalNames: [], primaryId: null, resolved: 0 }
  }
}
