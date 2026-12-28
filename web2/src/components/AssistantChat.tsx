'use client'

// Mobile reference: app/(tabs)/Assistant.tsx. The conversation lives in memory only and no history is sent.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2, type LucideIcon } from '@/components/icons'
import {
  IonAttach, IonCalendar, IonCar, IonCheckmark, IonCheckmarkDone, IonClose, IonConstruct, IonHeart, IonLocation, IonPricetag, IonSend, IonVideocam, IonWallet,
  MciAccountLock, MciArrowLeft,
} from '@/components/icons/mobil'
import { api, login, token } from '@/lib/mobil'
import { ASSISTANT_IMAGE, QUICK_EVENT, QUICK_PANEL_ID } from '@/components/layout/MobileTabs'
import PanelPage from '@/components/panel/PanelPage'
import { PHONE_BACK, PHONE_BAR, PHONE_BLEED, PHONE_H1, PHONE_SUB, PHONE_TITLE, PHONE_TITLE_BLOCK, phonePullTop } from '@/components/panel/phoneBar'
import { useGoBack } from '@/components/panel/useGoBack'
import { cn } from '@/lib/utils'
import { Loader } from '@/components/shared/Loader'
import { AI_CONSENT_TEXT, AI_CONSENT_TITLE, hasAiConsent, setAiConsent } from '@/lib/aiConsent'
import { useStoredServiceType } from '@/components/ServiceMode'
import { GuestBanner } from '../app/(panel)/oto-yikama/HomeCards'
import {
  ASSISTANT_GREETING,
  ASSISTANT_NO_REPLY,
  ASSISTANT_TYPING,
  MAX_TEXT,
  MEDIA_ACCEPT,
  PICKED_TOO_LARGE,
  assistantErrorText,
  canSend,
  fileTooLarge,
  isVideoType,
  mediaError,
  mediaTooLarge,
  quickMessages,
  RAW_IMAGE_TYPES,
  splitBold,
  type ChatMedia,
} from '@/lib/assistantRules'

type Message = {
  id: string; text: string; type: 'user' | 'ai'; media?: ChatMedia[]; tool?: string; isError?: boolean
  /** Like the app: sending → sent (the request has left) → delivered (the answer came). An error leaves "sent". */
  status?: 'sending' | 'sent' | 'delivered'
}

/** Mobile Assistant.tsx getQuickMessages: calendar, car, pricetag, location, heart, wallet. */
const QUICK_ICONS: Record<string, LucideIcon> = {
  '1': IonCalendar, '2': IonCar, '3': IonPricetag, '4': IonLocation, '5': IonHeart, '6': IonWallet,
}
const STATUS_TEXT = { sending: 'Gönderiliyor', sent: 'Gönderildi', delivered: 'İletildi' } as const

/** The page fills the phone screen (see "Phone column" below); the window in hizmet-sec keeps its own box. */
function Frame({ compact, children }: { compact: boolean; children: ReactNode }) {
  return compact ? children : <div className="flex h-[calc(100dvh_-_65px_-_env(safe-area-inset-bottom)_-_2rem)] flex-col md:contents [&>div]:flex [&>div]:h-full [&>div]:min-h-0 [&>div]:flex-col [&>div]:md:h-auto lg:[&>div]:flex-auto">{children}</div>
}

function session(): { id: number; phone: string } | null {
  try {
    const u = JSON.parse(localStorage.getItem('th_user') || '{}')
    return u.jwt && u.id ? { id: Number(u.id), phone: String(u.phone || '') } : null
  } catch {
    return null
  }
}

/** The app picker sends HEIC/HEIF and videos untouched (Assistant.tsx:311-320: type and mimeType as they came, base64 data); they are read as picked. */
function asPicked(file: File): Promise<ChatMedia> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ type: isVideoType(file.type) ? 'video' : 'image', mimeType: file.type, data: String(reader.result), name: file.name || 'media_' + Date.now() })
    reader.onerror = () => reject(new Error('file'))
    reader.readAsDataURL(file)
  })
}

/** Like the app's picker (quality 0.8): a JPEG small enough for the 2 MB request limit. */
function toJpeg(file: File): Promise<ChatMedia> {
  if (RAW_IMAGE_TYPES.includes(file.type) || isVideoType(file.type)) return asPicked(file)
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

/** The app's TamirHanem bot (Lottie there, the still image here); decorative, alt stays empty. */
function Avatar({ className }: { className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={ASSISTANT_IMAGE} alt="" className={className + ' shrink-0 rounded-full object-cover'} />
}

/** A video shows a labelled tile like the app's "Video" placeholder (Assistant.tsx:560-563); browsers cannot decode HEIC/HEIF either, so those get a tile too. */
function Thumb({ item, className }: { item: ChatMedia; className: string }) {
  if (item.type === 'video')
    return <span className={className + ' rounded-xl border border-th-border/40 bg-th-bg-alt flex flex-col items-center justify-center gap-0.5 text-[10px] text-th-fg-sub'}><IonVideocam aria-hidden size={16} /><span>Video</span></span>
  if (RAW_IMAGE_TYPES.includes(item.mimeType))
    return <span className={className + ' rounded-xl border border-th-border/40 bg-th-bg-alt flex items-center justify-center text-xs text-th-fg-sub'}>HEIC görsel</span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item.data} alt={item.name} className={className + ' object-cover rounded-xl'} />
}
/** Heard by this chat and by the tab bar, so both agree. */
const closeQuick = () => window.dispatchEvent(new CustomEvent(QUICK_EVENT, { detail: false }))
const dialog = 'w-full max-w-md rounded-2xl bg-th-bg border border-th-border/30 p-6 space-y-4'

export default function AssistantChat({compact=false,onLogin}:{compact?:boolean;onLogin?:()=>void}) {
  const goBack = useGoBack()
  const [messages, setMessages] = useState<Message[]>([{ id: '1', text: ASSISTANT_GREETING, type: 'ai' }])
  const [input, setInput] = useState('')
  const [media, setMedia] = useState<ChatMedia[]>([])
  const [loading, setLoading] = useState(false)
  const [showLogin, setShowLogin] = useState(false)
  const [showConsent, setShowConsent] = useState(false)
  const [notice, setNotice] = useState('')
  const [accountId, setAccountId] = useState(() => session()?.id ?? 0)
  // Phones: the quick messages are a card opened by the centre button of the tab bar.
  const [quickOpen, setQuickOpen] = useState(false)
  const mode = useStoredServiceType(accountId)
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
      setAccountId(session()?.id ?? 0)
      cancel()
      setInput('')
      setMedia([])
      setConverting(false)
      setLoading(false)
      setShowLogin(false)
      closeQuick()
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
    if (compact) return
    const changed = (event: Event) => setQuickOpen((event as CustomEvent<boolean>).detail)
    window.addEventListener(QUICK_EVENT, changed)
    return () => window.removeEventListener(QUICK_EVENT, changed)
  }, [compact])
  useEffect(() => {
    if (!quickOpen) return
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') closeQuick() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [quickOpen])

  useEffect(() => {
    const list=end.current?.parentElement
    if(list)list.scrollTop=list.scrollHeight
  }, [messages, loading])
  // Hidden (/hizmet-sec keeps the closed chat mounted) the list cannot scroll: go to the end when it is shown again.
  // From lg the page's list also gives its height to the picked files and the notice: a reader at the end stays at the end.
  // Other size changes leave the reader's position alone.
  useEffect(() => {
    const list=end.current?.parentElement
    if(!list)return
    let before=list.clientHeight
    const observer=new ResizeObserver(()=>{
      const height=list.clientHeight
      const shownAgain=height>0 && before===0
      const shrunkAtEnd=!compact && height>0 && height<before && list.scrollTop+before>=list.scrollHeight-1 && window.matchMedia('(min-width: 1024px)').matches
      if(shownAgain || shrunkAtEnd)list.scrollTop=list.scrollHeight
      before=height
    })
    observer.observe(list)
    return ()=>observer.disconnect()
  }, [compact])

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
    // A video or HEIC goes as picked, so its size is known before reading: one that cannot fit the request is refused unloaded.
    if (files.some(f => (isVideoType(f.type) || RAW_IMAGE_TYPES.includes(f.type)) && fileTooLarge(f.size))) return setNotice(PICKED_TOO_LARGE)
    const task=Symbol()
    conversion.current=task
    setConverting(true)
    try {
      const next = [...media, ...(await Promise.all(files.map(toJpeg)))]
      if(jwt!==token() || conversion.current!==task)return
      if (mediaTooLarge(next)) return setNotice('Medya çok büyük. Daha az veya daha küçük dosya seçin.')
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
    const userMessage: Message = { id: 'user-' + Date.now(), text, type: 'user', media: sent.length ? sent : undefined, status: 'sending' }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setMedia([])
    setNotice('')
    // Mobile: "sent" is given right before the request and stays when it fails.
    setMessages((prev) => prev.map((m) => (m.id === userMessage.id ? { ...m, status: 'sent' as const } : m)))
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
    const delivered = !reply.isError
    setMessages((prev) => [...prev.map((m) => (m.id === userMessage.id && delivered ? { ...m, status: 'delivered' as const } : m)), reply])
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

  // Phone column when embedded; the panel page container when it is the page.
  // Phones (the page, not the window): the remaining screen height under the 56 px top bar and the 65 px tab bar;
  // the list takes what is left and scrolls, the input stays above the tab bar. From md the page flow.
  // From lg the same column again, without a fixed height: main, the page box and the column grow into the window (PanelShell),
  // the list takes what the title, the quick messages, the picked files and the input leave (its basis is 0, so a long
  // conversation scrolls inside it) and is never lower than 240px; a shorter window scrolls the page.
  const body = <>
    <Frame compact={compact}>
    <div className={compact?'space-y-3':'space-y-4'}>
        {/* Below lg the app's yellow bar (GlobalHeader); its right end holds the panel's own bell, so the bot stands there from lg. */}
        {!compact && <header data-panel-title="" className={cn('lg:flex lg:items-start lg:justify-between lg:gap-3', PHONE_BAR, PHONE_BLEED, phonePullTop([]))}>
          <button type="button" onClick={goBack} aria-label="Geri" className={PHONE_BACK}><MciArrowLeft size={24} aria-hidden /></button>
          <div className={PHONE_TITLE_BLOCK}>
            <h1 className={cn('text-2xl font-bold text-th-fg', PHONE_H1, PHONE_TITLE)}>TamirHanem Asistan</h1>
            <p className={cn('text-th-fg-sub text-sm', PHONE_SUB, PHONE_TITLE)}>Size nasıl yardımcı olabilirim?</p>
          </div>
          <Avatar className="mt-1 size-9 max-lg:hidden" />
        </header>}
        {!compact && accountId === 0 && <GuestBanner className="mb-4 lg:mb-0" />}

        <div className={'rounded-2xl border border-th-border/30 p-4 space-y-3 overflow-y-auto '+(compact?'h-[42dvh]':'min-h-0 flex-1 md:flex-none md:min-h-[320px] md:max-h-[60vh] max-md:rounded-none max-md:border-0 max-md:px-0 max-md:py-1 lg:flex-[1_0_0px] lg:min-h-[240px] lg:max-h-none')} aria-live="polite">
          {messages.map((m) => (
            <div key={m.id} className={'flex gap-2 max-lg:mb-1 max-lg:items-center md:gap-3 ' + (m.type === 'user' ? 'justify-end' : 'justify-start')}>
              {m.type === 'ai' && <Avatar className="size-10 bg-[#FFD32E] lg:mt-1 lg:size-9 lg:bg-transparent" />}
              <div className={'flex min-w-0 flex-col ' + (m.type === 'user' ? 'items-end' : 'items-start')}>
              <div
                className={
                  // Mobile Assistant.tsx messageBubble: at most 75% of the screen width, a long message wraps.
                  'max-w-[75%] rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap break-words max-lg:max-w-[min(100%,75vw)] max-lg:rounded-[18px] max-lg:py-3 max-lg:text-[15px] max-lg:leading-[22px] ' +
                  (m.type === 'user' ? 'bg-[#FFC507] text-[#353535] max-lg:font-medium' : m.isError ? 'bg-red-500/10 border border-red-500/30 text-th-fg' : 'bg-th-border/10 text-th-fg max-lg:border max-lg:border-[#FFC507]/20 max-lg:bg-mobile-line-soft dark:max-lg:bg-th-overlay/10')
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
                <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-th-border/30 px-2 py-0.5 text-xs text-th-fg-sub max-lg:border-transparent max-lg:bg-[#FFC507] max-lg:px-2.5 max-lg:py-1 max-lg:text-[11px] max-lg:font-semibold max-lg:text-[#353535]">
                  <IonConstruct className="w-3 h-3" />
                  {m.tool}
                </span>
              )}
              {m.type === 'user' && m.status && (
                <span data-status className="mt-1 flex items-center justify-end gap-1 text-xs text-th-fg-sub">
                  {m.status === 'sending' ? <IonCheckmark className="w-3.5 h-3.5" /> : <IonCheckmarkDone className={'w-3.5 h-3.5' + (m.status === 'delivered' ? ' text-[#4CAF50]' : '')} />}
                  {STATUS_TEXT[m.status]}
                </span>
              )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex gap-2 md:gap-3" data-status>
              <Avatar className="size-10 bg-[#FFD32E] lg:mt-1 lg:size-9 lg:bg-transparent" />
              <div className="flex items-center gap-3 rounded-2xl bg-th-border/10 px-4 py-3 text-sm text-th-fg-sub max-lg:flex-col max-lg:items-start max-lg:gap-2 max-lg:rounded-[18px] max-lg:border max-lg:border-[#FFC507]/20 max-lg:bg-mobile-line-soft max-lg:text-[13px] max-lg:italic dark:max-lg:bg-th-overlay/10">
                <span aria-hidden className="flex gap-1">
                  {[0, 1, 2].map((dot) => <span key={dot} className="size-2 animate-bounce rounded-full bg-th-fg-sub max-lg:bg-[#FFC507] motion-reduce:animate-none" style={{ animationDelay: dot * 150 + 'ms' }} />)}
                </span>
                {ASSISTANT_TYPING}
              </div>
            </div>
          )}
          <div ref={end} />
        </div>

        {!compact && <div className="hidden md:flex flex-wrap gap-2">
          {quickMessages(mode).map((q) => (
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
                <button type="button" aria-label={item.type === 'video' ? 'Videoyu kaldır' : 'Görseli kaldır'} disabled={busy} onClick={() => {cancelQuick();setMedia(media.filter((_, n) => n !== i))}} className="absolute -top-2 -right-2 rounded-full bg-red-500 text-white p-0.5 before:absolute before:-inset-3 before:content-[''] max-lg:p-1">
                  <IonClose className="size-4 lg:size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        {converting && <Loader size="small" label="Medya hazırlanıyor…" />}
        {notice && <p role="alert" className="text-sm text-red-500">{notice}</p>}

        <div className={'flex items-end gap-2' + (compact ? '' : ' max-md:-mx-4 max-md:-mb-4 max-md:gap-2.5 max-md:border-t-4 max-md:border-[#FFC507] max-md:bg-white max-md:px-3 max-md:py-3 dark:max-md:bg-th-bg')}>
          <input
            ref={picker}
            disabled={busy}
            type="file"
            accept={MEDIA_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              void pick(files)
            }}
          />
          {!compact && <button type="button" aria-label="Görsel ekle" disabled={busy} onClick={() => {cancelQuick();picker.current?.click()}} className="p-3 rounded-xl border border-th-border/40 text-th-fg disabled:opacity-50 max-lg:grid max-lg:size-11 max-lg:shrink-0 max-lg:place-items-center max-lg:rounded-full max-lg:border-0 max-lg:bg-[#FFC507] max-lg:p-0 max-lg:text-[#353535]">
            <IonAttach className="size-[26px] lg:size-5" />
          </button>}
          <textarea
            aria-label="Mesajınız"
            className="flex-1 min-w-0 rounded-xl border border-th-border/40 bg-th-bg text-th-fg p-3 resize-none max-lg:max-h-[100px] max-lg:min-h-11 max-lg:rounded-[22px] max-lg:border-2 max-lg:border-[#FFC507]/30 max-lg:px-4 max-lg:py-2 max-lg:text-[15px] max-lg:[field-sizing:content]"
            rows={2}
            value={input}
            maxLength={MAX_TEXT}
            disabled={loading}
            placeholder="Mesajınızı yazın..."
            onChange={(e) => {cancelQuick();setInput(e.target.value)}}
            onKeyDown={(e) => {
              // An Enter that confirms an IME candidate (nativeEvent.isComposing, keyCode 229) is not a send.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <button type="button" aria-label="Gönder" disabled={!canSend(input, media.length, busy)} onClick={() => void send()} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#FFC507] text-[#353535] disabled:opacity-50 lg:rounded-xl">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <IonSend className="size-[22px] lg:size-5" />}
          </button>
        </div>
      </div>
    </Frame>

      {quickOpen && <>
        <div className="md:hidden fixed inset-0 z-30 bg-black/40" onClick={closeQuick} />
        <div id={QUICK_PANEL_ID} role="dialog" aria-labelledby="assistant-quick-title" className="md:hidden fixed inset-x-4 bottom-[calc(65px+env(safe-area-inset-bottom)+32px)] z-30 max-h-[60dvh] overflow-y-auto rounded-[20px] border-2 border-[#FFC507]/30 bg-white p-4 space-y-3 shadow-lg dark:bg-th-bg">
          <div className="flex items-start gap-2">
            <span aria-hidden className="w-11" />
            <div className="flex-1 text-center">
              <h2 id="assistant-quick-title" className="text-[15px] font-bold text-th-fg">Hızlı Mesajlar</h2>
              <p className="text-[11px] font-medium text-th-fg-sub">Aşağıdaki seçeneklerden birini seçebilirsiniz</p>
            </div>
            <button type="button" aria-label="Kapat" onClick={closeQuick} className="grid size-11 shrink-0 place-items-center rounded-full text-[#FFC507]"><span className="grid size-8 place-items-center rounded-full bg-[#FFC507]/[0.125]"><IonClose aria-hidden size={20} /></span></button>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {quickMessages(mode).map((q, i) => {
              const Icon = QUICK_ICONS[q.id]
              return <button key={q.id} type="button" autoFocus={i === 0} disabled={busy} onClick={() => { closeQuick(); void quick(q.message) }} className="flex min-h-11 items-center gap-2.5 rounded-xl border-2 border-[#FFC507]/20 bg-mobile-bg px-2.5 py-2 text-[13px] font-semibold text-th-fg disabled:opacity-50 hover:border-[#FFC507] dark:bg-th-overlay/5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#FFC507]/[0.125]">{Icon ? <Icon size={18} className="text-[#FFC507]" /> : null}</span>
                <span className="text-left">{q.text}</span>
              </button>
            })}
          </div>
        </div>
      </>}

      {showLogin && (
        <div className={overlay} role="dialog" aria-modal="true" aria-labelledby="assistant-login-title">
          <div className={dialog + ' text-center max-lg:rounded-3xl max-lg:border-0 max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FFC507]'}>
            <span aria-hidden className="mx-auto grid size-20 place-items-center rounded-full bg-white/30 text-[#4A4A4A] lg:hidden"><MciAccountLock size={40} /></span>
            <h2 id="assistant-login-title" className="text-lg font-bold text-th-fg max-lg:text-[22px] max-lg:leading-7 max-lg:text-[#4A4A4A]">Giriş Yapmanız Gerekiyor</h2>
            <p className="text-th-fg-sub max-lg:text-[15px] max-lg:font-medium max-lg:leading-[22px] max-lg:text-[#4A4A4A]">TamirHanem AI Asistan özelliğini kullanabilmek için giriş yapmalısınız.</p>
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-gold px-6 py-3 text-sm justify-center max-lg:rounded-[20px] max-lg:!bg-white max-lg:!bg-none max-lg:text-base max-lg:font-bold max-lg:!text-[#4A4A4A]" onClick={() => { setShowLogin(false); onLogin?.(); login() }}>Giriş Yap</button>
              <button type="button" className="btn-ghost px-6 py-3 text-sm justify-center max-lg:rounded-[20px] max-lg:!border-transparent max-lg:!bg-white/20 max-lg:text-[15px] max-lg:font-semibold max-lg:!text-[#4A4A4A]" onClick={() => setShowLogin(false)}>İptal</button>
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
  </>
  return compact ? body : <PanelPage variant="list" className="lg:flex lg:flex-auto lg:flex-col">{body}</PanelPage>
}
