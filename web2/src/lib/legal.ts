const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.com/api').trim()

import { LEGAL_DOCUMENTS } from './profileMenu'

export type LegalSlug =
  | 'kullanici-sozlesmesi'
  | 'kvkk'
  | 'acik-riza'
  | 'etk'
  | 'gizlilik-politikasi'
  | 'mesafeli-hizmet'
  | 'on-bilgilendirme'
  | 'iptal-iade'
  | 'teslimat-kosullari'
  | 'cerez-politikasi'
  | 'hesap-silme'

export interface LegalDocumentData {
  id: number
  slug: LegalSlug
  version: string
  title: string
  effectiveDate: string
  content: string
}

interface StrapiLegalEntry {
  id: number
  attributes?: Partial<Omit<LegalDocumentData, 'id' | 'effectiveDate' | 'content'>> & {
    effective_date?: string
    content_md?: string
  }
}

/**
 * Older Strapi records still contain the mobile template `${API_BASE}/legal/<slug>`.
 * The web shows the document's own page path instead of the raw placeholder.
 */
export function resolveLegalPlaceholders(content: string): string {
  return content.replace(/\$\{API_BASE\}\/legal\/([a-z0-9-]+)/g, (_match, slug: string) => {
    const known = LEGAL_DOCUMENTS.find((d) => d.slug === slug)
    return known ? known.href : '/' + slug
  })
}

function toDocument(entry: StrapiLegalEntry): LegalDocumentData | null {
  const a = entry.attributes
  if (!a?.slug || !a.version || !a.title || !a.content_md) return null
  return {
    id: entry.id,
    slug: a.slug,
    version: a.version,
    title: a.title,
    effectiveDate: a.effective_date ?? '',
    content: resolveLegalPlaceholders(a.content_md),
  }
}

/** Strapi "Legal Document" koleksiyonundan bir belgenin aktif (en son) sürümünü getirir. */
export async function getActiveLegalDocument(slug: LegalSlug): Promise<LegalDocumentData | null> {
  const query =
    `filters[slug][$eq]=${slug}&filters[is_active][$eq]=true` +
    '&sort=effective_date:desc&sort=id:desc&pagination[pageSize]=1'
  try {
    const res = await fetch(`${STRAPI_API}/legal-documents?${query}`, {
      next: { revalidate: 300 },
    })
    if (!res.ok) return null
    const json: { data?: StrapiLegalEntry[] } = await res.json()
    const first = json.data?.[0]
    return first ? toDocument(first) : null
  } catch {
    return null
  }
}

/** Mobil "Yasal Dokümanlar" listesindeki sürüm ve yürürlük satırı için aktif kayıtlar. */
export async function getActiveLegalMetas(
  slugs: readonly LegalSlug[]
): Promise<Record<string, { version: string; effectiveDate: string }>> {
  const docs = await Promise.all(slugs.map((s) => getActiveLegalDocument(s)))
  const out: Record<string, { version: string; effectiveDate: string }> = {}
  docs.forEach((d, i) => {
    if (d) out[slugs[i]] = { version: d.version, effectiveDate: d.effectiveDate }
  })
  return out
}

/** Kayıt sırasında onaylanan belgelerin slug + sürüm bilgisi (delil için kaydedilir). */
export async function getActiveLegalVersions(
  slugs: readonly LegalSlug[]
): Promise<Record<string, string>> {
  const docs = await Promise.all(slugs.map((s) => getActiveLegalDocument(s)))
  const out: Record<string, string> = {}
  docs.forEach((d, i) => {
    if (d) out[slugs[i]] = d.version
  })
  return out
}
