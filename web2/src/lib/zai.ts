/**
 * Z.ai (GLM) istemcisi — Anthropic uyumlu /v1/messages uç noktası.
 * Tüm AI route'ları bunu kullanır; API anahtarı YALNIZCA ortam değişkeninden okunur
 * (ZAI_API_KEY). Kaynak koda anahtar yazmayın.
 */
const ZAI_URL = (process.env.ZAI_API_URL || 'https://api.z.ai/api/anthropic/v1/messages').trim()

/** Varsayılan model. ZAI_MODEL ortam değişkeniyle değiştirilebilir. */
export const ZAI_MODEL = (process.env.ZAI_MODEL || 'glm-5.3-flash').trim()

export class ZaiError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ZaiError'
    this.status = status
  }
}

export interface ZaiMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ZaiOptions {
  system?: string
  maxTokens?: number
  temperature?: number
  timeoutMs?: number
  /** Model: varsayılan ZAI_MODEL */
  model?: string
}

interface ZaiContentBlock {
  type: string
  text?: string
}

/**
 * Tek seferlik sohbet çağrısı. Yalnızca "text" bloklarını birleştirip döndürür
 * (glm-5.x modelleri önce bir "thinking" bloğu üretebilir; `content[0].text`'e güvenmeyin).
 * Düşünme kapalıdır: hem hızlı hem ucuz, JSON çıktılarda token tüketmez.
 */
export async function zaiChat(messages: ZaiMessage[], opts: ZaiOptions = {}): Promise<string> {
  const key = process.env.ZAI_API_KEY?.trim()
  if (!key) throw new ZaiError('ZAI_API_KEY tanımlı değil', 503)

  let res: Response
  try {
    res = await fetch(ZAI_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.model || ZAI_MODEL,
        // glm-5.3 "thinking: disabled" bayrağını yok sayıp yine düşünür; düşünme token'ları
        // max_tokens'tan düştüğü için çıktıya pay bırakmak üzere sabit bir tampon eklenir.
        max_tokens: (opts.maxTokens ?? 1024) + 1500,
        ...(opts.system ? { system: opts.system } : {}),
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        thinking: { type: 'disabled' },
        messages,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30000),
    })
  } catch (e) {
    throw new ZaiError(`Z.ai bağlantı hatası: ${e instanceof Error ? e.message : 'bilinmiyor'}`, 503)
  }

  if (!res.ok) {
    // Yanıt gövdesi istemciye sızmasın: yalnızca durum kodunu taşı
    throw new ZaiError(`Z.ai yanıt hatası (${res.status})`, res.status === 401 || res.status === 403 ? 503 : 502)
  }

  const data: { content?: ZaiContentBlock[] } = await res.json()
  const text = (data.content || [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('')
    .trim()
  if (!text) throw new ZaiError('Z.ai boş yanıt döndü', 502)
  return text
}

/** Tek kullanıcı mesajı için kısayol. */
export function zaiPrompt(prompt: string, opts: ZaiOptions = {}): Promise<string> {
  return zaiChat([{ role: 'user', content: prompt }], opts)
}
