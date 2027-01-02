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

/**
 * Web'in çerez maddesi (kullanıcı kararı 2026-12-27, "mobildeki gibi yap"): ayrı çerez sayfası yok, çerez bilgisi
 * Gizlilik Politikası'nın 9. maddesinde. Strapi'deki gizlilik-politikası (v1.2) yalnız mobil uygulamayı anlatır ve
 * backend'e yazılamaz; bu yüzden sayfa 9. maddenin gövdesini bu metinle gösterir. Başlık satırı, sürüm ve diğer
 * maddeler Strapi'deki haliyle kalır (kayıt onayı ve sürüm değişmez); yalnız getActiveLegalDocument uygular.
 * Dayanak (kod): çerez API'si yok (document.cookie, next/headers cookies, Set-Cookie yok); oturum th_user ve
 * misafir oturumu th_guest yerel depolamada, istekte Bearer (src/lib/mobil.ts); yalnız yerel: tema (ThemeProvider),
 * tanıtım görüldü (IntroModal), şarj istasyonu favorileri (sarj-istasyonlari), OBD sorgu geçmişi (obd), yapay zekâ
 * onayı (aiConsent); hem yerel hem sunucu: telefon (ai/ariza-tespit, /api/otp), davet kodu (authRules, ref,
 * LoginModal), bölge bekleme (MobileExtras); favori servisler sunucuda (useServiceFavorites); ödeme dönüşü
 * sessionStorage (paymentReturn); bildirim izni BrowserPush + public/th-push.js; giriş kütüphaneleri yalnız giriş
 * penceresinde (SocialLogin, LoginModal); sayfa açılışında dış içerik: YouTube kapak/oynatıcı (arac/videolar),
 * Google Maps (sarj-istasyonlari), OpenStreetMap (ServiceMap/LocationPicker, api/geocode), carlogos.org
 * (arac/genel-bakis), cdn.imagin.studio (api/ai/research); altyapı Cloudflare (wrangler.jsonc).
 * Dayanak (canlı ölçüm 2026-12-27, gerçek Chrome, giriş yapmamış ziyaretçi): her sayfada Cloudflare Web Analytics
 * (static.cloudflareinsights.com; kodda yok, çerez görülmedi); giriş penceresi açılınca Google g_state çerezi
 * (~180 gün) ve Facebook'un yerel depolama kaydı; reklam çerez/piksel tespit edilmedi.
 */
export const WEB_COOKIE_CLAUSE = [
  '• Web sitesinin kendi kodu oturum ve tercihler için çerez yazmaz; bu bilgiler tarayıcınızın yerel depolamasında tutulur.',
  '• Hesap oturumunuz (th_user) ve hesabınız yoksa misafir oturumunuz (th_guest) yalnızca tarayıcınızın yerel depolamasında saklanır; bu kayıtlar cihazınızda kalır, sunucuya yalnızca istekleriniz sırasında oturum anahtarı olarak taşınır.',
  '• Bazı tercihleriniz yalnızca tarayıcınızın yerel depolamasında tutulur ve Tamirhanem sunucularına gönderilmez: tema seçimi, tanıtım rehberini izlediğiniz bilgisi, şarj istasyonu favorileri, OBD kod sorgu geçmişi ve yapay zekâ asistanı için verdiğiniz onay.',
  '• Bazı bilgiler hem tarayıcınızda saklanır hem de ilgili hizmet için sunucumuza gönderilir: arıza tespitinde doğrulanan telefon numaranız (userPhone, verifiedPhone), kayıt sırasında hesabınıza bağlanan davet kodunuz ve bekleme listesine kayıt olduğunuzda seçtiğiniz il/ilçe. Favori servisleriniz hesabınıza bağlı olarak sunucumuzda tutulur.',
  '• Ödeme dönüşünde kullanılan geçici kayıtlar (ödeme özeti, seçilen yıkama, bekleyen işlem) yalnızca oturum boyunca tarayıcınızda tutulur; tarayıcı kapatıldığında silinir.',
  '• Tarayıcı bildirimleri yalnızca izninizle açılır: bildirimleri seçtiğinizde tarayıcınız sizden izin ister; izin verilmeden abonelik oluşturulmaz ve bildirim gönderilmez.',
  '• Google, Facebook ve Apple giriş kütüphaneleri yalnızca giriş penceresi açıldığında yüklenir; bu sırada Google ile giriş kütüphanesi tamirhanem.com alan adına g_state çerezi (yaklaşık 180 gün) bırakır, Facebook giriş kütüphanesi yerel depolamaya kayıt yazabilir.',
  '• Web sitesi Cloudflare altyapısı üzerinden sunulmaktadır. Cloudflare Web Analytics her sayfada sayfa açılışını ve performansı ölçer; bu betik site koduna değil, Cloudflare üzerinden eklenir ve çerez bıraktığı görülmemiştir. Reklam amaçlı çerez veya piksel tespit edilmedi.',
  '• Bazı üçüncü taraf içerik ilgili sayfa açıldığında yüklenir: /arac/videolar sayfasında YouTube kapak görselleri (video oynatıldığında YouTube oynatıcısı), /sarj-istasyonlari sayfasında Google Maps haritası, harita gösteren servis sayfalarında OpenStreetMap haritaları, araç sayfalarında marka logoları (carlogos.org) ve araç görselleri (cdn.imagin.studio); adres arama OpenStreetMap Nominatim üzerinden yapılır. Bu hizmetler kendi gizlilik politikalarına tabidir.',
  '• Yerel depolamadaki bu kayıtları dilediğiniz zaman tarayıcınızın site verilerini temizleme özelliğiyle silebilirsiniz; sorularınız için kvkk@next-ai.com.tr adresine yazabilirsiniz.',
].join('\n')

/** Üst düzey madde başlığı: "#"/"##" ön ekli ya da "10. ..." gibi numaralı satır; 2. grup madde numarası. */
const CLAUSE_HEADING = /^(#{1,6}\s*)?(\d{1,2})[.)]\s+\S/

/** Strapi metninde "9. ÇEREZLER ..." başlığının (start) ve onu izleyen ilk üst maddenin ("10. ...", end) satırı. */
function cookieClauseRange(content: string): { start: number; end: number } | null {
  const lines = content.split('\n')
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    if (start < 0) {
      if (/^(#{1,6}\s*)?9[.)]\s+ÇEREZ/.test(t.toLocaleUpperCase('tr-TR'))) start = i
      continue
    }
    const next = CLAUSE_HEADING.exec(t)
    if (next && Number(next[2]) > 9) return { start, end: i }
  }
  return null
}

/**
 * gizlilik-politikasi sayfasında 9. maddenin gövdesini WEB_COOKIE_CLAUSE ile değiştirir; başlık satırı ve diğer
 * maddeler (satır sonları dahil) dokunulmaz. Madde yoksa, maddeden sonra üst madde yoksa (bitişi belirsiz) ya da
 * başka belgede metin aynen döner.
 */
export function withWebCookieClause(slug: LegalSlug, content: string): string {
  if (slug !== 'gizlilik-politikasi') return content
  const range = cookieClauseRange(content)
  if (!range) return content
  const lines = content.split('\n')
  const cr = lines[range.start].endsWith('\r') ? '\r' : ''
  const eol = (line: string) => line + cr
  return [
    ...lines.slice(0, range.start + 1),
    eol(''),
    ...WEB_COOKIE_CLAUSE.split('\n').map(eol),
    eol(''),
    ...lines.slice(range.end),
  ].join('\n')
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
    const doc = await fetchActiveLegalDocument(slug)
    // Yalnız sayfa metni değişir (9. madde, web); onay kaydı ve liste yolları Strapi'deki haliyle kalır.
    return doc ? { ...doc, content: withWebCookieClause(slug, doc.content) } : doc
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
