"use client"
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, token, panel, field, mobileButton as btn } from '@/lib/mobil'
import type { LucideIcon } from '@/components/icons'
import {
  IonAdd, IonChevronForward, IonSend, IonTimeOutline, MciAccountCircleOutline, MciCalendarClock, MciCellphoneCog, MciChatOutline, MciChatProcessingOutline,
  MciCreditCardOutline, MciHeadset, MciHelpCircleOutline, MciMessageTextOutline,
} from '@/components/icons/mobil'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import AccountPage from '@/components/account/AccountPage'
import { Loader } from '@/components/shared/Loader'

// Same list as mobile app/(user)/Support.tsx, its icons in one colour (the app gives each its own).
const CATEGORIES: { id: string; title: string; subtitle: string; icon: LucideIcon }[] = [
  { id: 'payment', title: 'Ödeme Sorunları', subtitle: 'Ödeme, iade ve fatura işlemleri', icon: MciCreditCardOutline },
  { id: 'account', title: 'Hesap İşlemleri', subtitle: 'Giriş, kayıt ve profil ayarları', icon: MciAccountCircleOutline },
  { id: 'appointment', title: 'Randevu Sorunları', subtitle: 'Randevu iptali, değişiklik', icon: MciCalendarClock },
  { id: 'app', title: 'Uygulama Kullanımı', subtitle: 'Uygulama hataları ve sorular', icon: MciCellphoneCog },
  { id: 'feedback', title: 'Öneri ve Şikayetler', subtitle: 'Görüş, öneri ve şikayetleriniz', icon: MciMessageTextOutline },
  { id: 'other', title: 'Diğer Konular', subtitle: 'Yukarıdakiler dışındaki konular', icon: MciHelpCircleOutline },
]
type Category = (typeof CATEGORIES)[number]
type Message = { id: string; text: string; sender: 'user' | 'support'; timestamp: string; isSystem?: boolean }
type Conversation = {
  id: number
  status: 'active' | 'waiting_response' | 'responded' | 'closed'
  messages?: Message[]
  lastMessageAt: string
  lastMessagePreview: string
  unreadByUser: number
  title: string
}
type Stats = { total?: number; unread?: number; waitingResponse?: number; responded?: number }
type View = 'categories' | 'conversations' | 'chat'

export default function Support() {
  const [view, setView] = useState<View>('categories')
  const [category, setCategory] = useState<Category | null>(null)
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [stats, setStats] = useState<Record<string, Stats>>({})
  const [totalUnread, setTotalUnread] = useState(0)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<{ title: string; description: string } | null>(null)
  const [alert, show] = useState<AlertState>(null)
  const close = useCallback(() => show(null), [])
  const end = useRef<HTMLDivElement>(null)

  const loadStats = useCallback(async () => {
    const jwt = token()
    if (!jwt) return
    try {
      const r = await api('support-conversations/my')
      if (jwt !== token()) return
      if (r.categoryStats) setStats(r.categoryStats)
      if (r.totalUnread !== undefined) setTotalUnread(Number(r.totalUnread) || 0)
    } catch {}
  }, [])

  const loadCategory = useCallback(async (id: string) => {
    const jwt = token()
    if (!jwt) return
    setLoading(true)
    try {
      const r = await api('support-conversations/category/' + id)
      if (jwt === token() && r.conversations) setConversations(r.conversations)
    } catch {
      if (jwt === token()) setConversations([])
    } finally {
      if (jwt === token()) setLoading(false)
    }
  }, [])

  const loadConversation = useCallback(async (id: number) => {
    const jwt = token()
    if (!jwt) return
    try {
      const r = await api('support-conversations/' + id)
      if (jwt !== token() || !r.conversation) return
      setConversation(r.conversation)
      setMessages(r.conversation.messages || [])
      if (r.conversation.unreadByUser > 0) await api('support-conversations/' + id + '/read', 'PUT')
    } catch {}
  }, [])

  useEffect(() => {
    let session = token()
    void loadStats()
    // Another account (or none): nothing of the previous one stays, except the text being typed.
    function changed() {
      const jwt = token()
      if (jwt === session) return
      session = jwt
      setView('categories')
      setCategory(null)
      setConversation(null)
      setConversations([])
      setMessages([])
      setStats({})
      setTotalUnread(0)
      setLoading(false)
      setError(null)
      show(null)
      void loadStats()
    }
    window.addEventListener('th-auth', changed)
    window.addEventListener('storage', changed)
    return () => {
      window.removeEventListener('th-auth', changed)
      window.removeEventListener('storage', changed)
    }
  }, [loadStats])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  function selectCategory(c: Category) {
    setError(null)
    setCategory(c)
    setConversations([])
    setView('conversations')
    void loadCategory(c.id)
  }

  function selectConversation(c: Conversation) {
    setError(null)
    setConversation(c)
    setMessages(c.messages || [])
    setView('chat')
    void loadConversation(c.id)
  }

  function startNew() {
    setError(null)
    setConversation(null)
    setMessages([])
    setView('chat')
  }

  function back() {
    setError(null)
    if (view === 'chat') {
      setView('conversations')
      setConversation(null)
      setMessages([])
      if (category) void loadCategory(category.id)
    } else if (view === 'conversations') {
      setView('categories')
      setCategory(null)
      setConversations([])
      void loadStats()
    }
  }

  // Mobile Support.tsx:366-375 (pull to refresh): each view reloads its own data.
  function refresh() {
    setError(null)
    if (view === 'categories') void loadStats()
    else if (view === 'conversations' && category) void loadCategory(category.id)
    else if (view === 'chat' && conversation) void loadConversation(conversation.id)
  }

  async function remove(id: number) {
    const jwt = token()
    try {
      await api('support-conversations/' + id, 'DELETE')
      if (jwt === token() && category) void loadCategory(category.id)
    } catch {
      if (jwt !== token()) return
      setError({ title: 'Silinemedi', description: 'Konuşma silinirken bir hata oluştu.' })
    }
  }

  function askRemove(id: number) {
    show({
      title: 'Konuşmayı Sil',
      message: 'Bu konuşmayı silmek istediğinize emin misiniz?',
      buttons: [
        { text: 'İptal', style: 'cancel' },
        { text: 'Sil', style: 'destructive', onPress: () => void remove(id) },
      ],
    })
  }

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    const jwt = token()
    if (!jwt) {
      setError({ title: 'Giriş Gerekli', description: 'Destek almak için lütfen giriş yapın.' })
      return
    }
    setError(null)
    setSending(true)
    setText('')
    // Optimistic bubble, removed again when the request fails.
    const temp: Message = { id: 'temp-' + Date.now(), text: body, sender: 'user', timestamp: new Date().toISOString() }
    setMessages((m) => [...m, temp])
    const revert = (title: string, description: string) => {
      setMessages((m) => m.filter((x) => x.id !== temp.id))
      setText(body)
      setError({ title, description })
    }
    try {
      if (conversation) {
        const r = await api('support-conversations/' + conversation.id + '/message', 'POST', { message: body }).catch(() => null)
        if (jwt !== token()) return
        if (r?.conversation && r.newMessage) {
          setConversation(r.conversation)
          setMessages(r.conversation.messages || [])
        } else revert('Gönderilemedi', 'Mesaj gönderilemedi. Lütfen tekrar deneyin.')
      } else if (category) {
        const r = await api('support-conversations/start', 'POST', { category: category.id, message: body }).catch(() => null)
        if (jwt !== token()) return
        if (r?.conversation) {
          setConversation(r.conversation)
          setMessages(r.conversation.messages || [])
        } else revert('Bağlantı Hatası', 'Mesaj gönderilemedi. İnternet bağlantınızı kontrol edin.')
      }
    } finally {
      setSending(false)
    }
  }

  const title =
    view === 'chat' && conversation ? conversation.title || 'Konuşma' : view === 'conversations' && category ? category.title : 'Bize Ulaşın'
  const subtitle = view === 'chat' ? 'Canlı Destek' : view === 'conversations' ? `${conversations.length} konuşma` : 'Destek Merkezi'

  const CategoryIcon = category?.icon ?? MciChatOutline

  return (
    <AccountPage title={title} subtitle={subtitle} onBack={view !== 'categories' ? back : undefined}
      actions={
        <>
          {(view !== 'chat' || conversation) && (
            <button type="button" className="min-h-11 lg:min-h-12 px-2 text-sm lg:text-base font-semibold text-th-fg underline decoration-[#FFC507] underline-offset-4" onClick={refresh}>Yenile</button>
          )}
          {view === 'conversations' && <button type="button" className={btn + ' max-lg:hidden'} onClick={startNew}><IonAdd aria-hidden className="mr-1 size-4" />Yeni</button>}
        </>
      }>
      {error && (
        <p role="alert" className="rounded-xl border border-red-500/40 p-3 text-sm lg:text-base lg:p-4">
          <b>{error.title}</b> — {error.description}
        </p>
      )}

      {view === 'categories' && (
        <>
          <div className="text-center space-y-1 max-lg:space-y-2">
            <MciHeadset aria-hidden className="mx-auto mb-2 size-12 text-[#FFC507] lg:hidden" />
            <h2 className="text-lg font-bold max-lg:!text-xl">Size Nasıl Yardımcı Olabiliriz?</h2>
            <p className="text-sm lg:text-base opacity-70">Lütfen destek almak istediğiniz konuyu seçin</p>
            {totalUnread > 0 && <p role="status" className="font-semibold max-lg:mx-auto max-lg:w-fit max-lg:rounded-2xl max-lg:bg-red-600 max-lg:px-3 max-lg:py-1.5 max-lg:!text-xs max-lg:!text-white">{totalUnread} okunmamış mesaj</p>}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
          {CATEGORIES.map((c) => {
            const s = stats[c.id]
            return (
              <button type="button" key={c.id} className={panel + ' flex w-full items-center gap-3.5 text-left space-y-0 max-lg:space-y-0 max-lg:border-[#E5E7EB] max-lg:shadow-none dark:max-lg:border-th-border/30 lg:gap-3 hover:border-brand-500/40 transition-colors lg:p-5'} onClick={() => selectCategory(c)}>
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-[#FFC507]/15 text-[#FFC507] lg:hidden"><c.icon className="size-6" /></span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold max-lg:text-[15px]">{c.title}</span>
                  <span className="mt-0.5 block text-xs opacity-70 lg:mt-0 lg:text-base">{c.subtitle}</span>
                </span>
                {!!s && Number(s.total) > 0 && (
                  <span className="flex items-center gap-1 text-xs font-bold max-lg:text-[10px] max-lg:[&>span]:grid max-lg:[&>span]:h-5 max-lg:[&>span]:min-w-5 max-lg:[&>span]:place-items-center max-lg:[&>span]:px-1.5 lg:text-sm">
                    <span className="rounded-full bg-gray-500 px-2 text-white max-lg:bg-mobile-brand max-lg:text-mobile-ink" title="Konuşma">{s.total}</span>
                    {Number(s.waitingResponse) > 0 && <span className="rounded-full bg-amber-500 px-2 text-white" title="Yanıt bekleniyor"><IonTimeOutline aria-hidden className="size-2.5 lg:inline lg:size-3" /><span className="sr-only">Yanıt bekleniyor</span></span>}
                    {Number(s.unread) > 0 && <span className="rounded-full bg-red-600 px-2 text-white" title="Okunmamış">{s.unread}</span>}
                  </span>
                )}
                <IonChevronForward className="size-5 shrink-0 text-th-fg-muted lg:size-4" aria-hidden />
              </button>
            )
          })}
          </div>
        </>
      )}

      {view === 'conversations' && (
        <>
          <div className="flex items-center gap-2 max-lg:rounded-xl max-lg:bg-[#FFC507]/10 max-lg:px-4 max-lg:py-2">
            <CategoryIcon aria-hidden className="size-5 shrink-0 text-[#FFC507] lg:hidden" />
            <p className="min-w-0 flex-1 font-semibold text-th-fg-sub">{category?.title}</p>
            <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-full bg-mobile-brand px-3 text-xs font-semibold text-mobile-ink lg:hidden" onClick={startNew}><IonAdd aria-hidden className="size-4" />Yeni</button>
          </div>
          {loading && conversations.length === 0 ? (
            <Loader label="Yükleniyor..." className="flex justify-center" />
          ) : conversations.length === 0 ? (
            <div className="text-center space-y-2 py-6 max-lg:py-12">
              <MciChatOutline aria-hidden className="mx-auto mb-4 size-16 text-gray-300 dark:text-th-fg-muted lg:hidden" />
              <p className="font-bold max-lg:!text-lg max-lg:!font-semibold">Henüz konuşma yok</p>
              <p className="text-sm lg:text-base opacity-70">Bu kategoride henüz bir konuşma başlatmadınız</p>
              <button type="button" className={btn} onClick={startNew}>
                Konuşma Başlat
              </button>
            </div>
          ) : (
            conversations.map((c) => {
              const unread = c.unreadByUser > 0
              const dot = c.status === 'responded' ? 'bg-emerald-500' : c.status === 'waiting_response' ? 'bg-amber-500' : 'bg-gray-400'
              return (
                <div key={c.id} className={panel + ' flex items-center gap-3 space-y-0 max-lg:space-y-0 max-lg:!mt-2.5 max-lg:rounded-xl max-lg:p-3.5 max-lg:shadow-none lg:p-5' + (unread ? ' max-lg:border-[#FFC507] max-lg:bg-[#FFFDF5]' : ' max-lg:border-[#E5E7EB] dark:max-lg:border-th-border/30')}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-mobile-bg text-[#FFC507] dark:bg-th-overlay/10 lg:hidden"><CategoryIcon className="size-5" /></span>
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => selectConversation(c)}>
                    <span className="flex justify-between gap-2">
                      <span className={'truncate max-lg:text-sm ' + (unread ? 'font-bold' : 'font-medium')}>{c.title || 'Konuşma'}</span>
                      <span className="text-[11px] opacity-70 lg:text-sm">
                        {new Date(c.lastMessageAt).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' })}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={'truncate text-xs lg:text-base ' + (unread ? 'font-semibold' : 'opacity-70')}>{c.lastMessagePreview || 'Mesaj yok'}</span>
                      <span className="flex items-center gap-1">
                        {unread && <span className="rounded-full bg-red-600 px-2 text-xs lg:text-sm font-bold text-white max-lg:bg-mobile-brand max-lg:px-1.5 max-lg:text-[10px] max-lg:leading-[18px] max-lg:text-mobile-ink">{c.unreadByUser}</span>}
                        <span className={'inline-block h-2 w-2 rounded-full ' + dot} />
                      </span>
                    </span>
                  </button>
                  <button type="button" className="min-h-11 min-w-11 text-sm lg:text-base text-red-600 underline" onClick={() => askRemove(c.id)}>
                    Sil
                  </button>
                </div>
              )
            })
          )}
        </>
      )}

      {view === 'chat' && (
        <>
          <div className="flex items-center justify-between gap-3 text-sm lg:text-base">
            <span className="inline-flex items-center gap-1.5 font-semibold max-lg:rounded-xl max-lg:bg-[#FFC507]/15 max-lg:px-2.5 max-lg:py-1 max-lg:text-xs"><CategoryIcon aria-hidden className="size-3.5 lg:hidden" />{category?.title}</span>
            {conversation && (
              <span className="opacity-70 max-lg:text-[11px] max-lg:font-medium max-lg:!text-emerald-700 dark:max-lg:!text-emerald-400">
                {conversation.status === 'responded' ? 'Yanıt geldi' : conversation.status === 'waiting_response' ? 'Yanıt bekleniyor' : ''}
              </span>
            )}
          </div>
          <section className={panel + ' max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none lg:p-5'}>
            {messages.length === 0 && <div className="max-lg:pt-8">
              <MciChatProcessingOutline aria-hidden className="mx-auto size-12 text-gray-300 dark:text-th-fg-muted lg:hidden" />
              <p className="text-center text-sm lg:text-base opacity-70 py-6 max-lg:pt-3">Mesajınızı yazarak konuşmayı başlatın</p>
            </div>}
            {messages.map((m) =>
              m.isSystem ? (
                <p key={m.id} className="text-center text-xs lg:text-sm opacity-70">{m.text}</p>
              ) : (
                <div key={m.id} className={'flex ' + (m.sender === 'user' ? 'justify-end' : 'items-end justify-start')}>
                  {m.sender !== 'user' && <span aria-hidden className="mr-2 grid size-7 shrink-0 place-items-center rounded-full border border-[#E5E7EB] bg-white text-[#FFC507] dark:border-th-border/30 dark:bg-th-bg lg:hidden"><MciHeadset className="size-4" /></span>}
                  <div className={'max-w-[80%] rounded-xl p-3 max-lg:max-w-[75%] max-lg:rounded-[18px] max-lg:px-3.5 max-lg:py-2.5 ' + (m.sender === 'user' ? 'bg-[#FFC507] text-[#5A5A5A] max-lg:rounded-br max-lg:text-[#4A4A4A]' : 'border border-th-border/40 max-lg:rounded-bl max-lg:border-0 max-lg:bg-mobile-line-soft dark:max-lg:bg-th-overlay/10')}>
                    <p className="whitespace-pre-wrap break-words max-lg:leading-5">{m.text}</p>
                    <small className="block text-right opacity-70 max-lg:mt-1 max-lg:text-[10px]">
                      {new Date(m.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                    </small>
                  </div>
                </div>
              ),
            )}
            <div ref={end} />
          </section>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <textarea
              className={field + ' max-lg:max-h-[100px] max-lg:min-h-11 max-lg:rounded-3xl max-lg:border-[#E5E7EB] max-lg:bg-mobile-bg max-lg:px-4 max-lg:py-2.5 max-lg:text-sm max-lg:[field-sizing:content] lg:min-h-12 lg:text-base'}
              aria-label="Mesajınız"
              rows={2}
              placeholder="Mesajınızı yazın..."
              maxLength={1000}
              value={text}
              disabled={sending}
              onChange={(e) => setText(e.target.value)}
            />
            <button className={btn + ' max-lg:size-11 max-lg:shrink-0 max-lg:rounded-full max-lg:p-0'} disabled={!text.trim() || sending}>
              <IonSend aria-hidden className="size-[18px] lg:hidden" />
              <span className="max-lg:sr-only">{sending ? '…' : 'Gönder'}</span>
            </button>
          </form>
        </>
      )}
      <AppAlert alert={alert} onClose={close} />
    </AccountPage>
  )
}
