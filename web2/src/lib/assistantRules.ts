import type { ServiceMode } from './serviceMode'

// Mobile reference: app/(tabs)/Assistant.tsx, utils/asistanHata.ts; Strapi src/api/assistant (max 4 media, 2 MB JSON body).
export const ASSISTANT_GREETING = 'Merhaba! Ben Tamirhanem AI asistanıyım. Size nasıl yardımcı olabilirim?'
export const ASSISTANT_TYPING = 'Yanıt hazırlanıyor...'
export const ASSISTANT_NO_REPLY = 'Yanıt alınamadı'
export const MAX_TEXT = 1000
export const MAX_MEDIA = 4
/** Strapi rejects JSON bodies over 2 MB; the base64 data of all media must stay under this. */
export const MAX_MEDIA_CHARS = 1900000
/** iPhone photos: the upstream assistant reads HEIC/HEIF, so they are sent as picked (no canvas step). */
export const RAW_IMAGE_TYPES = ['image/heic', 'image/heif']
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', ...RAW_IMAGE_TYPES]

export type QuickMessage = { id: string; text: string; message: string }

/** Chips 3/4/5 read the selected service type (mobile Assistant.tsx:134-145); the flag is never consulted. */
const quick = (wash: boolean): QuickMessage[] => [
  { id: '1', text: 'Randevularımı göster', message: 'Randevularımı göster' },
  { id: '2', text: 'Araçlarımı göster', message: 'Kayıtlı araçlarımı göster' },
  { id: '3', text: wash ? 'Oto yıkama kampanyaları' : 'Aktif kampanyalar', message: wash ? 'Oto yıkama kampanyalarını göster' : 'Aktif kampanyaları göster' },
  { id: '4', text: wash ? 'Yakın oto yıkamalar' : 'Yakın servisler', message: wash ? 'Yakınımdaki oto yıkama servislerini göster' : 'Yakınımdaki servisleri göster' },
  { id: '5', text: wash ? 'Favori yıkamalarım' : 'Favorilerim', message: wash ? 'Favori oto yıkama servislerimi göster' : 'Favori servislerimi göster' },
  { id: '6', text: 'Cüzdanım', message: 'Cüzdan bilgilerimi göster' },
]

export const QUICK_MESSAGES: QuickMessage[] = quick(true)

/** Six chips always; the wash wording only while the selected service type is car_wash (undefined = general). */
export function quickMessages(mode?: ServiceMode | null): QuickMessage[] {
  return mode === 'car_wash' ? QUICK_MESSAGES : quick(false)
}

const SAFE_SERVER_MESSAGES = [
  'Asistanı kullanmak için giriş yapmalısınız.',
  'Çok fazla mesaj gönderdiniz. Lütfen biraz bekleyin.',
  'Mesaj boş olamaz.',
  'Asistanı kullanmak için profilinize telefon numarası ekleyin.',
]

/** status 0 = no connection. Raw service errors are never shown. */
export function assistantErrorText(status: number, serverMessage?: unknown): string {
  if (typeof serverMessage === 'string' && SAFE_SERVER_MESSAGES.includes(serverMessage)) return serverMessage
  if (status === 0) return 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.'
  return 'Asistan şu anda yanıt veremiyor. Lütfen biraz sonra tekrar deneyin.'
}

export function canSend(text: unknown, mediaCount: number, loading = false): boolean {
  return !loading && (!!String(text || '').trim() || mediaCount > 0)
}

export function splitBold(text: unknown): { text: string; bold: boolean }[] {
  return String(text || '')
    .split(/(\*\*.*?\*\*)/g)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false },
    )
}

export type ChatMedia = { type: string; mimeType: string; data: string; name: string }

/** Why a picked image list cannot be added; null = fine. */
export function mediaError(current: number, files: { type: string }[]): string | null {
  if (files.some((f) => !IMAGE_TYPES.includes(f.type))) return 'Yalnızca görsel (JPEG, PNG, WebP, GIF, HEIC) ekleyebilirsiniz.'
  if (current + files.length > MAX_MEDIA) return 'En fazla ' + MAX_MEDIA + ' görsel ekleyebilirsiniz.'
  return null
}
export function mediaTooLarge(media: { data: string }[]): boolean {
  return media.reduce((n, m) => n + m.data.length, 0) > MAX_MEDIA_CHARS
}

/** Strict check of the body sent to POST /assistant/chat. */
export function chatBody(body: unknown): { text: string; media: ChatMedia[] } | null {
  const b = (body && typeof body === 'object' ? body : {}) as { text?: unknown; media?: unknown }
  if (typeof b.text !== 'string' || b.text.length > MAX_TEXT) return null
  const list = b.media == null ? [] : b.media
  if (!Array.isArray(list) || list.length > MAX_MEDIA) return null
  const media: ChatMedia[] = []
  for (const m of list) {
    if (!m || typeof m !== 'object') return null
    const { type, mimeType, data, name } = m as Record<string, unknown>
    if (type !== 'image' || typeof mimeType !== 'string' || !IMAGE_TYPES.includes(mimeType)) return null
    if (typeof data !== 'string' || !data.startsWith('data:' + mimeType + ';base64,')) return null
    if (!/^[A-Za-z0-9+/]+=*$/.test(data.slice(data.indexOf(',') + 1))) return null
    media.push({ type, mimeType, data, name: String(name || '').slice(0, 120) })
  }
  if (mediaTooLarge(media)) return null
  const text = b.text.trim()
  if (!text && !media.length) return null
  return { text, media }
}
