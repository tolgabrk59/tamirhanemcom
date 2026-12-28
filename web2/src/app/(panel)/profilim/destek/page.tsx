"use client"
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, token, panel, field, mobileButton as btn } from '@/lib/mobil'
import { LifeBuoy, ChevronRight } from '@/components/icons'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import AccountPage from '@/components/account/AccountPage'
import { Loader } from '@/components/shared/Loader'

// Same list as mobile app/(user)/Support.tsx
const CATEGORIES = [
  { id: 'payment', title: 'Ödeme Sorunları', subtitle: 'Ödeme, iade ve fatura işlemleri' },
  { id: 'account', title: 'Hesap İşlemleri', subtitle: 'Giriş, kayıt ve profil ayarları' },
  { id: 'appointment', title: 'Randevu Sorunları', subtitle: 'Randevu iptali, değişiklik' },
  { id: 'app', title: 'Uygulama Kullanımı', subtitle: 'Uygulama hataları ve sorular' },
  { id: 'feedback', title: 'Öneri ve Şikayetler', subtitle: 'Görüş, öneri ve şikayetleriniz' },
  { id: 'other', title: 'Diğer Konular', subtitle: 'Yukarıdakiler dışındaki konular' },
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

  return (
    <AccountPage title={title} subtitle={subtitle} icon={LifeBuoy} onBack={view !== 'categories' ? back : undefined}
      actions={
        <>
          {(view !== 'chat' || conversation) && (
            <button type="button" className="min-h-11 lg:min-h-12 px-2 text-sm lg:text-base font-semibold text-th-fg underline decoration-[#FFC507] underline-offset-4" onClick={refresh}>Yenile</button>
          )}
          {view === 'conversations' && <button type="button" className={btn} onClick={startNew}>+ Yeni</button>}
        </>
      }>
      {error && (
        <p role="alert" className="rounded-xl border border-red-500/40 p-3 text-sm lg:text-base lg:p-4">
          <b>{error.title}</b> — {error.description}
        </p>
      )}

      {view === 'categories' && (
        <>
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold">Size Nasıl Yardımcı Olabiliriz?</h2>
            <p className="text-sm lg:text-base opacity-70">Lütfen destek almak istediğiniz konuyu seçin</p>
            {totalUnread > 0 && <p role="status" className="font-semibold">{totalUnread} okunmamış mesaj</p>}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
          {CATEGORIES.map((c) => {
            const s = stats[c.id]
            return (
              <button type="button" key={c.id} className={panel + ' flex w-full items-center gap-3 text-left space-y-0 hover:border-brand-500/40 transition-colors lg:p-5'} onClick={() => selectCategory(c)}>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{c.title}</span>
                  <span className="block text-sm lg:text-base opacity-70">{c.subtitle}</span>
                </span>
                {!!s && Number(s.total) > 0 && (
                  <span className="flex items-center gap-1 text-xs lg:text-sm font-bold">
                    <span className="rounded-full bg-gray-500 px-2 text-white" title="Konuşma">{s.total}</span>
                    {Number(s.waitingResponse) > 0 && <span className="rounded-full bg-amber-500 px-2 text-white" title="Yanıt bekleniyor">⏱</span>}
                    {Number(s.unread) > 0 && <span className="rounded-full bg-red-500 px-2 text-white" title="Okunmamış">{s.unread}</span>}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-th-fg-muted" aria-hidden />
              </button>
            )
          })}
          </div>
        </>
      )}

      {view === 'conversations' && (
        <>
          <p className="font-semibold text-th-fg-sub">{category?.title}</p>
          {loading && conversations.length === 0 ? (
            <Loader label="Yükleniyor..." className="flex justify-center" />
          ) : conversations.length === 0 ? (
            <div className="text-center space-y-2 py-6">
              <p className="font-bold">Henüz konuşma yok</p>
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
                <div key={c.id} className={panel + ' flex items-center gap-3 space-y-0 lg:p-5'}>
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => selectConversation(c)}>
                    <span className="flex justify-between gap-2">
                      <span className={'truncate ' + (unread ? 'font-bold' : 'font-medium')}>{c.title || 'Konuşma'}</span>
                      <span className="text-xs lg:text-sm opacity-70">
                        {new Date(c.lastMessageAt).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' })}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={'truncate text-sm lg:text-base ' + (unread ? 'font-semibold' : 'opacity-70')}>{c.lastMessagePreview || 'Mesaj yok'}</span>
                      <span className="flex items-center gap-1">
                        {unread && <span className="rounded-full bg-red-500 px-2 text-xs lg:text-sm font-bold text-white">{c.unreadByUser}</span>}
                        <span className={'inline-block h-2 w-2 rounded-full ' + dot} />
                      </span>
                    </span>
                  </button>
                  <button type="button" className="text-sm lg:text-base text-red-600 underline" onClick={() => askRemove(c.id)}>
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
            <span className="font-semibold">{category?.title}</span>
            {conversation && (
              <span className="opacity-70">
                {conversation.status === 'responded' ? 'Yanıt geldi' : conversation.status === 'waiting_response' ? 'Yanıt bekleniyor' : ''}
              </span>
            )}
          </div>
          <section className={panel + ' lg:p-5'}>
            {messages.length === 0 && <p className="text-center text-sm lg:text-base opacity-70 py-6">Mesajınızı yazarak konuşmayı başlatın</p>}
            {messages.map((m) =>
              m.isSystem ? (
                <p key={m.id} className="text-center text-xs lg:text-sm opacity-70">{m.text}</p>
              ) : (
                <div key={m.id} className={'flex ' + (m.sender === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={'max-w-[80%] rounded-xl p-3 ' + (m.sender === 'user' ? 'bg-[#FFC507] text-[#5A5A5A]' : 'border border-th-border/40')}>
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    <small className="block text-right opacity-70">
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
              className={field + ' lg:min-h-12 lg:text-base'}
              rows={2}
              placeholder="Mesajınızı yazın..."
              maxLength={1000}
              value={text}
              disabled={sending}
              onChange={(e) => setText(e.target.value)}
            />
            <button className={btn} disabled={!text.trim() || sending}>
              {sending ? '…' : 'Gönder'}
            </button>
          </form>
        </>
      )}
      <AppAlert alert={alert} onClose={close} />
    </AccountPage>
  )
}
