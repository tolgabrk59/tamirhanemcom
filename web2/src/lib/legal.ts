const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.com/api').trim()

import { LEGAL_DOCUMENTS } from './profileMenu'

class LegalFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LegalFetchError'
  }
}

const isBuildPhase = () => process.env.NEXT_PHASE === 'phase-production-build'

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

/**
 * Strapi "Legal Document" koleksiyonundan bir belgenin aktif (en son) sürümünü getirir.
 * İstek hatası (ağ, !res.ok) fırlatılır; başarılı yanıtta kayıt yok/eksikse null döner.
 */
async function fetchActiveLegalDocument(slug: LegalSlug): Promise<LegalDocumentData | null> {
  const query =
    `filters[slug][$eq]=${slug}&filters[is_active][$eq]=true` +
    '&sort=effective_date:desc&sort=id:desc&pagination[pageSize]=1'
  const url = `${STRAPI_API}/legal-documents?${query}`
  let res: Response
  try {
    res = await fetch(url, { next: { revalidate: 300 } })
  } catch (err) {
    throw new LegalFetchError(`legal-documents fetch failed (${slug}): ${String(err)}`)
  }
  if (!res.ok) {
    throw new LegalFetchError(`legal-documents ${res.status} (${slug})`)
  }
  let json: { data?: StrapiLegalEntry[] }
  try {
    json = await res.json()
  } catch {
    throw new LegalFetchError(`legal-documents invalid JSON (${slug})`)
  }
  const first = json.data?.[0]
  return first ? toDocument(first) : null
}

/**
 * ISR sayfaları için: Strapi hatasında çalışma zamanında fırlatır, böylece Next.js
 * yenileme sırasında son başarılı sayfayı korur. Build sırasında Strapi kapalıysa
 * build'i kırmamak için null döner.
 */
export async function getActiveLegalDocument(slug: LegalSlug): Promise<LegalDocumentData | null> {
  try {
    return await fetchActiveLegalDocument(slug)
  } catch (err) {
    if (isBuildPhase()) return null
    throw err
  }
}

async function fetchActiveLegalDocuments(
  slugs: readonly LegalSlug[]
): Promise<(LegalDocumentData | null)[]> {
  const results = await Promise.allSettled(slugs.map((s) => fetchActiveLegalDocument(s)))
  return results.map((r) => (r.status === 'fulfilled' ? r.value : null))
}

/** Mobil "Yasal Dokümanlar" listesindeki sürüm ve yürürlük satırı için aktif kayıtlar. Tek belge hatası diğerlerini düşürmez. */
export async function getActiveLegalMetas(
  slugs: readonly LegalSlug[]
): Promise<Record<string, { version: string; effectiveDate: string }>> {
  const docs = await fetchActiveLegalDocuments(slugs)
  const out: Record<string, { version: string; effectiveDate: string }> = {}
  docs.forEach((d, i) => {
    if (d) out[slugs[i]] = { version: d.version, effectiveDate: d.effectiveDate }
  })
  return out
}

/** Kayıt sırasında onaylanan belgelerin slug + sürüm bilgisi (delil için kaydedilir). Hatalı belge eksik kalır; çağıran kontrol eder. */
export async function getActiveLegalVersions(
  slugs: readonly LegalSlug[]
): Promise<Record<string, string>> {
  const docs = await fetchActiveLegalDocuments(slugs)
  const out: Record<string, string> = {}
  docs.forEach((d, i) => {
    if (d) out[slugs[i]] = d.version
  })
  return out
}
