'use client'

// Mobile reference: app/(tabs)/Assistant.tsx. The conversation lives in memory only and no history is sent.
import { useEffect, useRef, useState } from 'react'
import { Loader2, Paperclip, Send, Wrench, X } from 'lucide-react'
import { api, login, token } from '@/lib/mobil'
import { AI_CONSENT_TEXT, AI_CONSENT_TITLE, hasAiConsent, setAiConsent } from '@/lib/aiConsent'
import {
  ASSISTANT_GREETING,
  ASSISTANT_NO_REPLY,
  ASSISTANT_TYPING,
  IMAGE_TYPES,
  MAX_TEXT,
  QUICK_MESSAGES,
  assistantErrorText,
  canSend,
  mediaError,
  mediaTooLarge,
  RAW_IMAGE_TYPES,
  splitBold,
  type ChatMedia,
} from '@/lib/assistantRules'

type Message = { id: string; text: string; type: 'user' | 'ai'; media?: ChatMedia[]; tool?: string; isError?: boolean }

function session(): { id: number; phone: string } | null {
  try {
    const u = JSON.parse(localStorage.getItem('th_user') || '{}')
    return u.jwt && u.id ? { id: Number(u.id), phone: String(u.phone || '') } : null
  } catch {
    return null
  }
}

/** The app picker sends HEIC/HEIF untouched; browsers cannot draw them, so they are read as picked. */
function asPicked(file: File): Promise<ChatMedia> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ type: 'image', mimeType: file.type, data: String(reader.result), name: file.name || 'media_' + Date.now() })
    reader.onerror = () => reject(new Error('file'))
    reader.readAsDataURL(file)
  })
}

/** Like the app's picker (quality 0.8): a JPEG small enough for the 2 MB request limit. */
function toJpeg(file: File): Promise<ChatMedia> {
  if (RAW_IMAGE_TYPES.includes(file.type)) return asPicked(file)
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      URL.revokeObjectURL(url)
      if (!context) return reject(new Error('canvas'))
      try {
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const data=canvas.toDataURL('image/jpeg', 0.8)
        if(!data.startsWith('data:image/jpeg;base64,'))throw Error('jpeg')
        resolve({ type: 'image', mimeType: 'image/jpeg', data, name: file.name || 'media_' + Date.now() })
      } catch(error) { reject(error) }
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image'))
    }
    image.src = url
  })
}

const overlay = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4'

/** Browsers cannot decode HEIC/HEIF; the bubble then shows a labelled tile instead of a broken image. */
function Thumb({ item, className }: { item: ChatMedia; className: string }) {
  if (RAW_IMAGE_TYPES.includes(item.mimeType))
    return <span className={className + ' rounded-xl border border-th-border/40 bg-th-bg-alt flex items-center justify-center text-xs text-th-fg-sub'}>HEIC görsel</span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item.data} alt={item.name} className={className + ' object-cover rounded-xl'} />
}
const dialog = 'w-full max-w-md rounded-2xl bg-th-bg border border-th-border/30 p-6 space-y-4'

export default function AssistantChat({compact=false,onLogin}:{compact?:boolean;onLogin?:()=>void}) {
  const [messages, setMessages] = useState<Message[]>([{ id: '1', text: ASSISTANT_GREETING, type: 'ai' }])
  const [input, setInput] = useState('')
  const [media, setMedia] = useState<ChatMedia[]>([])
  const [loading, setLoading] = useState(false)
  const [showLogin, setShowLogin] = useState(false)
  const [showConsent, setShowConsent] = useState(false)
  const [notice, setNotice] = useState('')
  const consentAnswer = useRef<((ok: boolean) => void) | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const request=useRef<AbortController|null>(null)
  const quickTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const revision=useRef(0)
  const conversion=useRef<symbol|null>(null)
  const [converting,setConverting]=useState(false)
  const busy=loading || converting
  function cancelQuick(){
    revision.current++
    clearTimeout(quickTimer.current)
  }
  useEffect(()=>{
    let jwt=token()
    function cancel(){
      cancelQuick()
      conversion.current=null
      request.current?.abort()
      request.current=null
      consentAnswer.current?.(false)
      consentAnswer.current=null
    }
    function changed(){
      if(jwt===token())return
      jwt=token()
      cancel()
      setInput('')
      setMedia([])
      setConverting(false)
      setLoading(false)
      setShowLogin(false)
      setNotice('')
      setMessages([{id:'1',text:ASSISTANT_GREETING,type:'ai'}])
    }
    window.addEventListener('th-auth',changed)
    window.addEventListener('storage',changed)
    return ()=>{
      cancel()
      window.removeEventListener('th-auth',changed)
      window.removeEventListener('storage',changed)
    }
  },[])

  useEffect(() => {
    const list=end.current?.parentElement
    if(list)list.scrollTop=list.scrollHeight
  }, [messages, loading])

  async function signedIn() {
    let user = session()
    if (user && !user.phone) {
      try {
        const profile = await api('/api/auth/profile')
        user = { ...user, phone: String(profile.user?.phone || '') }
      } catch {}
    }
    return user && user.phone ? user : null
  }

  function askConsent(userId: number) {
    if (hasAiConsent(userId)) return Promise.resolve(true)
    return new Promise<boolean>((resolve) => {
      consentAnswer.current = (ok) => {
        if (ok) setAiConsent(userId, true)
        setShowConsent(false)
        resolve(ok)
      }
      setShowConsent(true)
    })
  }

  async function pick(files: File[]) {
    if (!files.length || conversion.current || request.current) return
    cancelQuick()
    const jwt=token()
    const problem = mediaError(media.length, files)
    if (problem) return setNotice(problem)
    const task=Symbol()
    conversion.current=task
    setConverting(true)
    try {
      const next = [...media, ...(await Promise.all(files.map(toJpeg)))]
      if(jwt!==token() || conversion.current!==task)return
      if (mediaTooLarge(next)) return setNotice('Görseller çok büyük. Daha az veya daha küçük görsel seçin.')
      setNotice('')
      setMedia(next)
    } catch {
      if(jwt===token() && conversion.current===task)setNotice('Medya seçilirken bir hata oluştu.')
    } finally {
      if(conversion.current===task){
        conversion.current=null
        setConverting(false)
      }
    }
  }

  async function send(override?: string) {
    const text = String(override || input || '').trim()
    if ((!text && !media.length) || busy || conversion.current || request.current) return
    cancelQuick()
    const jwt=token()
    const controller=new AbortController()
    request.current=controller
    setLoading(true)
    const user = await signedIn()
    if(controller.signal.aborted || jwt!==token())return
    if (!user) {
      request.current=null
      setLoading(false)
      if(compact)setInput('')
      return setShowLogin(true)
    }
    if (!(await askConsent(user.id))) {
      if(request.current===controller){
        request.current=null
        setLoading(false)
      }
      return
    }
    if(controller.signal.aborted || jwt!==token())return
    const sent = [...media]
    setMessages((prev) => [...prev, { id: 'user-' + Date.now(), text, type: 'user', media: sent.length ? sent : undefined }])
    setInput('')
    setMedia([])
    setNotice('')
    let reply: Message
    try {
      const data = await api('/api/assistant', 'POST', { text, media: sent },jwt,controller.signal)
      reply = { id: 'ai-' + Date.now(), text: data.response || ASSISTANT_NO_REPLY, type: 'ai', tool: data.tool_used || undefined }
    } catch (e) {
      // api() marks answers of the server with `code`; anything else never reached it (status 0).
      const answer = e instanceof Error && 'code' in e ? e.message : null
      reply = { id: 'error-' + Date.now(), text: assistantErrorText(answer === null ? 0 : 500, answer), type: 'ai', isError: true }
    }
    if(controller.signal.aborted || jwt!==token())return
    request.current=null
    setMessages((prev) => [...prev, reply])
    setLoading(false)
  }

  async function quick(message: string) {
    if (busy || request.current || conversion.current) return
    cancelQuick()
    const draft=revision.current
    const jwt=token()
    const user=await signedIn()
    if(jwt!==token() || draft!==revision.current)return
    if(!user)return setShowLogin(true)
    setInput(message)
    quickTimer.current=setTimeout(() => {if(jwt===token() && draft===revision.current)void send(message)}, 300)
  }

  return (
    <div className={compact?'':'min-h-screen pt-24 pb-10'}>
      <div className={compact?'space-y-3':'max-w-2xl mx-auto px-4 space-y-4'}>
        {!compact && <header>
          <h1 className="text-2xl font-bold text-th-fg">TamirHanem Asistan</h1>
          <p className="text-th-fg-sub text-sm">Size nasıl yardımcı olabilirim?</p>
        </header>}

        <div className={'rounded-2xl border border-th-border/30 p-4 space-y-3 overflow-y-auto '+(compact?'h-[42dvh]':'min-h-[320px] max-h-[60vh]')} aria-live="polite">
          {messages.map((m) => (
            <div key={m.id} className={'flex flex-col ' + (m.type === 'user' ? 'items-end' : 'items-start')}>
              <div
                className={
                  'max-w-[85%] rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap break-words ' +
                  (m.type === 'user' ? 'bg-[#FFC507] text-[#353535]' : m.isError ? 'bg-red-500/10 border border-red-500/30 text-th-fg' : 'bg-th-border/10 text-th-fg')
                }
              >
                {m.text ? <p>{splitBold(m.text).map((part, i) => (part.bold ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>))}</p> : null}
                {m.media && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {m.media.map((item, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <Thumb key={i} item={item} className="w-32 h-32" />
                    ))}
                  </div>
                )}
              </div>
              {m.tool && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-th-border/30 px-2 py-0.5 text-xs text-th-fg-sub">
                  <Wrench className="w-3 h-3" />
                  {m.tool}
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-th-fg-sub" role="status">
              <Loader2 className="w-4 h-4 animate-spin" />
              {ASSISTANT_TYPING}
            </div>
          )}
          <div ref={end} />
        </div>

        {!compact && <div className="flex flex-wrap gap-2">
          {QUICK_MESSAGES.map((q) => (
            <button key={q.id} type="button" disabled={busy} onClick={() => void quick(q.message)} className="rounded-full border border-th-border/40 px-3 py-1.5 text-sm text-th-fg disabled:opacity-50 hover:border-[#FFC507]">
              {q.text}
            </button>
          ))}
        </div>}

        {media.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {media.map((item, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <Thumb item={item} className="w-16 h-16" />
                <button type="button" aria-label="Görseli kaldır" disabled={busy} onClick={() => {cancelQuick();setMedia(media.filter((_, n) => n !== i))}} className="absolute -top-2 -right-2 rounded-full bg-red-500 text-white p-0.5">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        {converting && <p role="status">Görseller hazırlanıyor…</p>}
        {notice && <p role="alert" className="text-sm text-red-500">{notice}</p>}

        <div className="flex items-end gap-2">
          <input
            ref={picker}
            disabled={busy}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              void pick(files)
            }}
          />
          {!compact && <button type="button" aria-label="Görsel ekle" disabled={busy} onClick={() => {cancelQuick();picker.current?.click()}} className="p-3 rounded-xl border border-th-border/40 text-th-fg disabled:opacity-50">
            <Paperclip className="w-5 h-5" />
          </button>}
          <textarea
            aria-label="Mesajınız"
            className="flex-1 min-w-0 rounded-xl border border-th-border/40 bg-th-bg text-th-fg p-3 resize-none"
            rows={2}
            value={input}
            maxLength={MAX_TEXT}
            disabled={loading}
            placeholder="Mesajınızı yazın..."
            onChange={(e) => {cancelQuick();setInput(e.target.value)}}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <button type="button" aria-label="Gönder" disabled={!canSend(input, media.length, busy)} onClick={() => void send()} className="p-3 rounded-xl bg-[#FFC507] text-[#353535] disabled:opacity-50">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {showLogin && (
        <div className={overlay} role="dialog" aria-modal="true" aria-labelledby="assistant-login-title">
          <div className={dialog + ' text-center'}>
            <h2 id="assistant-login-title" className="text-lg font-bold text-th-fg">Giriş Yapmanız Gerekiyor</h2>
            <p className="text-th-fg-sub">TamirHanem AI Asistan özelliğini kullanabilmek için giriş yapmalısınız.</p>
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-gold px-6 py-3 text-sm justify-center" onClick={() => { setShowLogin(false); onLogin?.(); login() }}>Giriş Yap</button>
              <button type="button" className="btn-ghost px-6 py-3 text-sm justify-center" onClick={() => setShowLogin(false)}>İptal</button>
            </div>
          </div>
        </div>
      )}

      {showConsent && (
        <div className={overlay} role="dialog" aria-modal="true" aria-labelledby="assistant-consent-title">
          <div className={dialog}>
            <h2 id="assistant-consent-title" className="text-lg font-bold text-th-fg">{AI_CONSENT_TITLE}</h2>
            <p className="text-sm text-th-fg-sub whitespace-pre-line">{AI_CONSENT_TEXT}</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost px-6 py-3 text-sm" onClick={() => consentAnswer.current?.(false)}>Vazgeç</button>
              <button type="button" className="btn-gold px-6 py-3 text-sm" onClick={() => consentAnswer.current?.(true)}>Kabul Ediyorum</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
