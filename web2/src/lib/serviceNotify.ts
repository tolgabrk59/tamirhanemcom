// "Açılınca haber ver": the coming-soon cards of the home page. The service keys, the contact check, the Strapi record and the mail to the business.
export const notifyServices: Record<string, string> = {
  industrial: 'Oto Sanayi',
  insurance: 'Oto Sigorta',
  car_rental: 'Oto Kiralama',
  parca: 'Yedek Parça',
}

export type NotifyContact = { kanal: 'eposta' | 'telefon'; deger: string }
export type NotifyParse = { ok: true; contact: NotifyContact } | { ok: false; error: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const INVALID = 'Geçerli bir e-posta adresi veya telefon numarası yazın.'

// One field takes either an address or a Turkish mobile number; what is kept is normalised.
export function parseContact(raw: unknown): NotifyParse {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 100 || /[\u0000-\u001f\u007f]/.test(value)) return { ok: false, error: INVALID }
  if (value.includes('@')) {
    // "İ".toLowerCase() leaves a combining dot (i + U+0307); an address typed in capitals must come out as a plain i.
    const email = value.toLowerCase().replace(/\u0307/g, '')
    if (/\s/.test(email) || !EMAIL.test(email)) return { ok: false, error: 'Geçerli bir e-posta adresi yazın.' }
    return { ok: true, contact: { kanal: 'eposta', deger: email } }
  }
  const digits = value.replace(/[\s().-]/g, '')
  if (!/^\+?\d+$/.test(digits)) return { ok: false, error: INVALID }
  const national = digits.replace(/^\+?90/, '').replace(/^0/, '')
  if (!/^5\d{9}$/.test(national)) return { ok: false, error: 'Geçerli bir telefon numarası yazın.' }
  return { ok: true, contact: { kanal: 'telefon', deger: '0' + national } }
}

export function parseNotifyRequest(body: unknown): { ok: true; service: string; contact: NotifyContact } | { ok: false; error: string } {
  const service = (body as { hizmet?: unknown } | null)?.hizmet
  if (typeof service !== 'string' || typeof notifyServices[service] !== 'string') return { ok: false, error: 'Geçersiz hizmet.' }
  const parsed = parseContact((body as { iletisim?: unknown }).iletisim)
  if (parsed.ok) return { ok: true, service, contact: parsed.contact }
  return parsed
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export type NotifySave = { ok: true } | { ok: false; status: number; message: string }

// The record: Strapi's "Hizmet Bekleme Listesi" (api::hizmet-bekleme), the list the business reads when a service opens.
// A visitor's row carries the contact instead of an account; the backend checks the contact again and keeps one row
// per contact and service. Only the backend's own refusal (400) is passed on with its message.
export async function saveNotifyWaiter(service: string, contact: NotifyContact): Promise<NotifySave> {
  const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
  try {
    const response = await fetch(`${base}/hizmet-bekleme`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hizmetTuru: service, iletisim: contact.deger, onay: true }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    const result = (await response.json().catch(() => null)) as { ok?: unknown; error?: { message?: unknown } | null } | null
    if (response.ok && result?.ok === true && !result.error) return { ok: true }
    return { ok: false, status: response.status, message: typeof result?.error?.message === 'string' ? result.error.message : '' }
  } catch {
    return { ok: false, status: 0, message: '' }
  }
}

export function notifyMail(service: string, contact: NotifyContact) {
  const name = notifyServices[service]
  const row = (label: string, value: string) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid #eee;color:#888;width:120px">${label}</td><td style="padding:10px 0;border-bottom:1px solid #eee;color:#111;font-weight:600">${escapeHtml(value)}</td></tr>`
  return {
    subject: `TamirHanem — Açılınca Haber Verilecek: ${name}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
        <h2 style="color:#d4a017;margin-bottom:4px">TamirHanem</h2>
        <p style="color:#666;font-size:13px;margin-bottom:20px">Ana sayfada bir ziyaretçi hizmet açıldığında haber verilmek istedi</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          ${row('Hizmet', name)}
          ${row('Kanal', contact.kanal === 'eposta' ? 'E-posta' : 'Telefon')}
          ${row('İletişim', contact.deger)}
          ${row('Onay', 'ETK onayı verildi (SMS, e-posta, bildirim)')}
        </table>
        <p style="color:#aaa;font-size:12px;margin-top:20px">${new Date().toLocaleString('tr-TR')} · tamirhanem.com</p>
      </div>`,
  }
}
