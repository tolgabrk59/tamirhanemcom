'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  AlertCircle, ArrowLeft, CarFront, CheckCircle2, ChevronRight, Clock, HelpCircle, List, MapPin, MessagesSquare, PencilLine,
  RefreshCw, Reply, Search, Send, Star, UserRound, X, XCircle,
} from '@/components/icons'
import AccountPage, { AccountPhoto, ListSection, ProfileSummary, usePerson } from '@/components/account/AccountPage'
import ReportReview from '@/components/ReportReview'
import { useStoredServiceType } from '@/components/ServiceMode'
import { api, mobileButton as btn, token, useAccount } from '@/lib/mobil'
import { ANSWER_MAX, validateAnswer } from '@/lib/earningsRules'
import {
  emptyQuestionText, pictureUrl, questionCatalog, questionCounts, questionDate, questionList, serviceOptions, washQuestions,
  type Business, type Filter, type Question,
} from '@/lib/questionRules'
import { cn } from '@/lib/utils'
import { Loader } from '@/components/shared/Loader'

// The panel stylesheet sets h2, h3, p and label by attribute selector (globals.css); the "!" keeps the mobile sizes and colours.
const filters = [['all', 'Tümü', List], ['answered', 'Yanıtlananlar', CheckCircle2], ['pending', 'Bekleyenler', Clock]] as const
// The hidden bold copy (after:) keeps a filter button as wide unchosen as chosen, so the row does not move.
const inputBox = 'flex items-center gap-2 rounded-xl border border-black/5 bg-[#F7F8FA] px-3.5 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 dark:border-th-border/20 dark:bg-th-overlay/5'
const inputText = 'min-h-11 min-w-0 flex-1 bg-transparent text-sm text-th-fg outline-none placeholder:text-th-fg-muted [&::-webkit-search-cancel-button]:hidden'
const textArea = 'block w-full min-h-28 resize-none rounded-xl border border-black/10 bg-[#F7F8FA] p-3.5 text-sm text-th-fg outline-none placeholder:text-th-fg-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-th-border/20 dark:bg-th-overlay/5'
const cancelButton = 'min-h-12 flex-1 rounded-xl border-2 border-brand-500 bg-brand-500/10 px-4 font-bold text-th-fg disabled:opacity-50'
const iconButton = 'flex size-11 shrink-0 items-center justify-center rounded-full text-th-fg-sub hover:bg-th-overlay/5 disabled:opacity-50'

type Result = { type: 'success' | 'error' | 'warning'; title: string; message: string }
const resultLook = {
  success: { icon: CheckCircle2, circle: 'bg-emerald-100 text-emerald-500', button: 'bg-emerald-600' },
  error: { icon: XCircle, circle: 'bg-red-100 text-red-500', button: 'bg-red-600' },
  warning: { icon: AlertCircle, circle: 'bg-amber-100 text-amber-500', button: 'bg-amber-600' },
}

/** Outcome window; opened over the form window, so Escape closes only this one. */
function ResultDialog({ result, onClose }: { result: Result; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])
  const { icon: Icon, circle, button } = resultLook[result.type]
  return (
    <dialog ref={dialog} aria-labelledby="question-result-title" aria-describedby="question-result-message" onClose={onClose}
      className="m-auto w-[85vw] max-w-[340px] rounded-[20px] bg-white p-6 text-center text-th-fg backdrop:bg-black/50 dark:bg-th-bg">
      <span aria-hidden className={cn('mx-auto mb-4 flex size-16 items-center justify-center rounded-full', circle)}><Icon className="size-8" /></span>
      <h2 id="question-result-title" className="mb-2 !text-lg !font-bold">{result.title}</h2>
      <p id="question-result-message" className="mb-5 break-words !text-sm !text-th-fg-sub">{result.message}</p>
      <button type="button" className={cn('min-h-12 w-full rounded-xl font-semibold text-white', button)} onClick={() => { dialog.current?.close(); onClose() }}>Tamam</button>
    </dialog>
  )
}

export default function Questions() {
  // Both routes are guarded by RequireAccount.
  const { account } = useAccount()
  if (!account) return null
  return <QuestionList key={account.id + '/' + account.service?.id} selected={account.service} accountId={account.id} />
}

function QuestionList({selected, accountId}: {selected: Business | null; accountId: number}) {
  const [session] = useState(token)
  const [rows, setRows] = useState<Question[]>([])
  const [services, setServices] = useState<Business[]>([])
  const [query, search] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [failure, fail] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [target, setTarget] = useState<Question | null>(null)
  const [chosen, choose] = useState<Business | null>(null)
  const [picking, setPicking] = useState(false)
  const [term, lookup] = useState('')
  const [text, write] = useState('')
  const [sending, setSending] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const outside = useRef(false)
  const alive = useRef(false)
  const version = useRef(0)
  const owner = !!selected
  const { person, reload: reloadPerson } = usePerson(!owner)
  const type = useStoredServiceType(accountId)
  const carWash = type === 'car_wash'

  const load = useCallback(async (quiet = false) => {
    // The stored type decides the catalog and the list: nothing is requested before it is read.
    if (!type || !session || token() !== session) return
    const id = ++version.current
    const current = () => alive.current && version.current === id && token() === session
    const catalogPath = questionCatalog(owner, carWash)
    if (!quiet) setLoading(true)
    try {
      // Expo uses the authenticated owner endpoint without a service parameter.
      const [list, catalog] = await Promise.all([
        api(owner ? 'questions/service-questions' : 'questions/my-questions', 'GET', undefined, session),
        catalogPath ? api(catalogPath, 'GET', undefined, session).catch(() => null) : null,
      ])
      if (!current()) return
      const questions = Array.isArray(list) ? list : list.data
      if (!Array.isArray(questions)) throw Error('Sorular yüklenemedi.')
      const businesses = catalog?.data || []
      setServices(businesses)
      setRows(!owner && carWash ? washQuestions(questions, businesses) : questions)
      setLoaded(true)
      fail('')
    } catch (e) {
      if (current()) fail((e as Error).message || 'Sorular yüklenemedi.')
    } finally {
      if (current()) setLoading(false)
    }
  }, [owner, session, type, carWash])

  useEffect(() => {
    alive.current = true
    void load()
    return () => { alive.current = false }
  }, [load])

  function refresh() {
    void load()
    void reloadPerson()
  }
  function open(question: Question | null) {
    setTarget(question)
    choose(null)
    setPicking(false)
    lookup('')
    write('')
    dialog.current?.showModal()
  }
  function close() {
    if (!sending) dialog.current?.close()
  }
  function pick(service: Business) {
    choose(service)
    lookup('')
    setPicking(false)
  }

  async function send() {
    if (sending || !session || token() !== session) return
    const value = text.trim()
    const missing = owner ? validateAnswer(value) : !chosen || !value ? 'Lütfen bir servis seçin ve sorunuzu yazın.' : null
    if (owner && (!target || target.answer)) return
    if (missing) return setResult({type: 'warning', title: 'Eksik Bilgi', message: missing})
    setSending(true)
    try {
      const response = owner && target
        ? await api('questions/' + target.id + '/answer', 'PUT', {answer:value}, session)
        : await api('questions/ask', 'POST', {serviceId:chosen?.id, question:value}, session)
      if (!alive.current || session !== token()) return
      dialog.current?.close()
      if (target) setRows(old => old.map(q => q.id === target.id ? {...q, status:'answered', answer:value} : q))
      setResult(owner
        ? {type: 'success', title: 'Yanıt Gönderildi', message: response.message || 'Yanıtınız başarıyla gönderildi.'}
        : {type: 'success', title: 'Soru Gönderildi', message: response.message || 'Sorunuz başarıyla gönderildi. Servis tarafından yanıtlandığında bildirim alacaksınız.'})
      // The backend needs a moment before the new record is listed.
      setTimeout(() => { if (alive.current) void load(true) }, owner ? 500 : 800)
    } catch (e) {
      // Only an answer of the server carries a status; a network error has no message for the user.
      const known = (e as { status?: number }).status ? (e as Error).message : ''
      setResult({type: 'error', title: 'Gönderim Hatası', message: known || `${owner ? 'Yanıt' : 'Soru'} gönderilirken bir hata oluştu. Lütfen tekrar deneyin.`})
    } finally {
      setSending(false)
    }
  }

  const visible = questionList(rows, query, filter)
  const options = picking ? serviceOptions(services, term) : []
  const counts = questionCounts(rows)
  const empty = emptyQuestionText(owner, carWash, !!query || filter !== 'all')
  const mismatch = selected && rows.some(q => q.service?.id && q.service.id !== selected.id)
  const broken = !!failure && !loaded
  const canAsk = !owner && loaded
  const customerName = (q: Question) => q.customer?.username || 'Bilinmeyen Kullanıcı'
  // A press that starts inside (selecting text) and ends on the backdrop does not close the window.
  const backdrop = {
    onPointerDown: (e: PointerEvent<HTMLDialogElement>) => { outside.current = e.target === e.currentTarget },
    onClick: (e: MouseEvent<HTMLDialogElement>) => { if (outside.current && e.target === e.currentTarget) close() },
  }

  return <AccountPage title="Soru ve Yanıtlarım" mobileTitle icon={MessagesSquare}
    subtitle={!type ? '\u00a0' : carWash ? 'Oto yıkama soru ve yanıtlarınız' : 'Tüm soru ve yanıtlarınız'}
    actions={<div className="flex items-center gap-2">
      <button type="button" aria-label="Yenile" title="Yenile" className={iconButton} disabled={loading || sending} onClick={refresh}><RefreshCw aria-hidden className={cn('size-5', loading && 'animate-spin')} /></button>
      {canAsk && <button type="button" className={cn(btn, 'hidden gap-2 md:inline-flex')} disabled={sending} onClick={() => open(null)}><PencilLine aria-hidden className="size-5" />Soru Sor</button>}
    </div>}>
    {broken ? <div role="alert" className="mx-auto max-w-lg rounded-3xl border border-th-border/10 bg-white p-8 text-center dark:bg-th-bg">
      <AlertCircle aria-hidden className="mx-auto size-16 text-red-500" />
      <h2 className="mt-4 !text-[22px] !font-extrabold !text-th-fg">Bir Hata Oluştu</h2>
      <p className="mb-6 mt-2 !text-sm !text-th-fg-sub">{failure}</p>
      <button type="button" className={cn(btn, 'w-4/5')} disabled={loading} onClick={refresh}>Tekrar Dene</button>
    </div> : !loaded ? <Loader label="Yükleniyor..." className="flex justify-center py-16" /> : <>
      {mismatch && <p role="status" className="!text-sm !text-th-fg-sub">Seçili işletme {selected.name}. Hesabınıza gelen sorular aşağıda işletme adlarıyla gösteriliyor.</p>}
      {failure && <p role="alert" className="!text-sm !text-red-600 dark:!text-red-400">{failure}</p>}
      <div className={cn('grid gap-3 md:gap-4 lg:grid-cols-3 lg:items-start lg:gap-6', !owner && 'pb-20 md:pb-0')}>
        <div className="grid min-w-0 gap-3 md:grid-cols-2 md:items-start md:gap-4 lg:sticky lg:top-6 lg:grid-cols-1">
          <ProfileSummary
            name={selected ? selected.name : person.name}
            image={selected ? selected.picture : person.image}
            icon={owner ? CarFront : UserRound}
            subtitle={owner ? 'Servisime Gelen Sorular' : 'Sorularım ve Yanıtlarım'}
            stats={[
              {icon: HelpCircle, tone: 'text-brand-500', value: counts.total, label: 'Soru'},
              {icon: CheckCircle2, tone: 'text-emerald-500', value: counts.answered, label: 'Yanıtlandı'},
              {icon: Clock, tone: 'text-amber-500', value: counts.pending, label: 'Bekliyor'},
            ]} />
          <section aria-label="Ara ve Filtrele" className="min-w-0 rounded-2xl border border-blue-500/15 bg-[rgba(245,248,255,0.92)] p-3.5 shadow-[0_6px_16px_rgba(59,130,246,0.08)] dark:bg-blue-500/10">
            <h2 className="mb-3 !text-sm !font-bold !text-blue-500">Ara ve Filtrele</h2>
            <div className={cn(inputBox, 'mb-2.5')}>
              <Search aria-hidden className="size-5 shrink-0 text-th-fg-sub" />
              <input type="search" aria-label="Sorularda ara" className={inputText} value={query} onChange={e => search(e.target.value)} placeholder="Soru, servis veya müşteri ara..." />
              {query && <button type="button" aria-label="Aramayı temizle" className={cn(iconButton, '-mr-3')} onClick={() => search('')}><X aria-hidden className="size-5" /></button>}
            </div>
            <div role="group" aria-label="Durum" className="grid grid-cols-[auto_auto_auto] gap-1 rounded-2xl bg-[#F7F8FA] p-1.5 dark:bg-th-overlay/5">
              {filters.map(([key, label, Icon]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                className={cn('flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold text-th-fg-sub transition-colors',
                  filter === key && 'bg-gradient-to-br from-mobile-brand-light to-mobile-brand font-bold text-mobile-text shadow-md')}>
                <Icon aria-hidden className="size-3.5 shrink-0 lg:hidden xl:block" /><span data-label={label} className="truncate after:invisible after:block after:h-0 after:overflow-hidden after:font-bold after:content-[attr(data-label)]">{label}</span>
              </button>)}
            </div>
          </section>
        </div>
        <div className="min-w-0 lg:col-span-2">
          <ListSection title="Soru ve Yanıtlar">
            {!visible.length ? <div className="flex flex-col items-center px-6 py-9 text-center">
              <span aria-hidden className="mb-3 flex size-16 items-center justify-center rounded-full bg-brand-500/10 text-brand-500"><HelpCircle className="size-12" /></span>
              <p className="!text-[15px] !font-bold !text-th-fg">{empty.title}</p>
              {empty.subtitle && <p className="mt-1 !text-xs !text-th-fg-sub"><span className="md:hidden">{empty.subtitle}</span><span className="hidden md:inline">{empty.wide}</span></p>}
            </div> : <div className="grid gap-2.5 md:grid-cols-2 md:items-start lg:grid-cols-1 xl:grid-cols-2">
              {visible.map(q => <article key={q.id} className="min-w-0 break-words rounded-[14px] border border-emerald-500/15 bg-white p-3 shadow-sm dark:bg-th-bg lg:border-th-border/20 lg:shadow-none">
                <div className="flex items-center gap-3">
                  <AccountPhoto src={pictureUrl(q.service?.ProfilePicture)} icon={CarFront} className="size-[50px]" />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <h3 className="min-w-0 flex-1 truncate !text-sm !font-bold !text-th-fg">{q.service?.name || 'Bilinmeyen Servis'}</h3>
                      <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-bold', q.status === 'answered' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400')}>
                        {q.status === 'answered' ? <CheckCircle2 aria-hidden className="size-3" /> : <Clock aria-hidden className="size-3" />}{q.status === 'answered' ? 'Yanıtlandı' : 'Bekliyor'}
                      </span>
                      {owner && !!q.customer?.id && <ReportReview tur="soru" id={q.id} userId={q.customer.id} userName={customerName(q)} onBlocked={(userId, message) => {
                        setRows(old => old.filter(row => Number(row.customer?.id) !== userId))
                        setResult({type: 'success', title: 'Kullanıcı Engellendi', message})
                      }} />}
                    </div>
                    <p className="mb-1.5 line-clamp-3 !text-[13px] !font-medium !leading-snug !text-th-fg">{q.question}</p>
                    <p className="flex items-center gap-1 !text-[11px] !font-medium !text-th-fg-sub"><Clock aria-hidden className="size-3" />{questionDate(q.createdAt)}</p>
                  </div>
                </div>
                {q.answer ? <div className="mt-2 rounded-lg border border-l-2 border-emerald-500/20 border-l-emerald-500 bg-emerald-500/[0.08] p-2">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span aria-hidden className="flex size-[18px] items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500"><Reply className="size-3.5" /></span>
                    <strong className="flex-1 text-xs text-emerald-700 dark:text-emerald-400">Yanıt</strong>
                    {q.answeredAt && <small className="text-[10px] font-medium text-th-fg-sub">{questionDate(q.answeredAt)}</small>}
                  </div>
                  <p className="rounded-md border border-brand-500/15 bg-white p-2.5 !text-xs !font-medium !text-th-fg dark:bg-th-bg">{q.answer}</p>
                </div> : owner && <button type="button" disabled={sending || loading} className={cn(btn, 'mt-2 w-full gap-1.5 text-xs')} onClick={() => open(q)}><Reply aria-hidden className="size-[18px]" />Yanıtla</button>}
              </article>)}
            </div>}
          </ListSection>
        </div>
      </div>
    </>}
    {/* Not direct children of the page box: its space-y margin would push the windows to the top. */}
    <div className="contents">
    {canAsk && <button type="button" data-ask-button disabled={sending} onClick={() => open(null)}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+20px)] max-lg:[body:has([data-panel-bar])_&]:bottom-[calc(65px+env(safe-area-inset-bottom)+20px)] right-5 z-30 flex h-14 items-center gap-2 rounded-full bg-gradient-to-br from-mobile-brand-light to-mobile-brand px-[18px] text-sm font-bold text-mobile-text shadow-[0_6px_12px_rgba(255,197,7,0.3)] disabled:opacity-50 md:hidden">
      <PencilLine aria-hidden className="size-[22px]" />Soru Sor
    </button>}
    {owner ? <dialog ref={dialog} aria-labelledby="answer-title" onCancel={e => { if (sending) e.preventDefault() }} {...backdrop}
      className="m-auto max-h-[90dvh] w-[92vw] max-w-lg rounded-3xl bg-white p-0 text-th-fg backdrop:bg-black/50 dark:bg-th-bg">
      <form onSubmit={e => { e.preventDefault(); void send() }}>
        <div className="flex items-center gap-3 bg-gradient-to-br from-mobile-brand-light to-mobile-brand py-4 pl-5 pr-3 text-mobile-text">
          <span aria-hidden className="flex size-[42px] shrink-0 items-center justify-center rounded-xl bg-white/55"><Reply className="size-[22px]" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="answer-title" className="!text-[17px] !font-extrabold !text-mobile-text">Soru Yanıtla</h2>
            <p className="!text-[11px] !font-medium !text-mobile-text">Detaylı yanıtınız müşteriye bildirim olarak iletilir</p>
          </div>
          <button type="button" aria-label="Kapat" className={cn(iconButton, 'text-mobile-text')} disabled={sending} onClick={close}><X aria-hidden className="size-5" /></button>
        </div>
        <div className="space-y-4 p-5">
          {target && <div className="rounded-[14px] border-l-[3px] border-brand-500 bg-[#F8F9FC] p-3.5 dark:bg-th-overlay/5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF5CC] px-2 py-0.5 text-[10px] font-bold text-mobile-text"><HelpCircle aria-hidden className="size-3" />Soru</span>
              <span className="min-w-0 truncate text-[11px] font-medium text-th-fg-sub">{customerName(target)} • {questionDate(target.createdAt)}</span>
            </div>
            <p className="break-words !text-[13px] !font-medium">{target.question}</p>
          </div>}
          <div>
            <div className="mb-2 flex items-center justify-between text-[13px] font-bold"><label htmlFor="answer-text" className="!text-[13px] !font-bold !text-th-fg">Yanıtınız</label><span className="text-[11px] font-semibold text-th-fg-sub">{text.length}/{ANSWER_MAX}</span></div>
            <textarea id="answer-text" aria-label="Yanıtınız" className={textArea} rows={5} value={text} maxLength={ANSWER_MAX} onChange={e => write(e.target.value)} placeholder="Soruya detaylı, profesyonel bir yanıt yazın..." />
            <p className="mt-1.5 !text-[11px] !font-medium !text-th-fg-sub">İpucu: Net, saygılı ve çözüm odaklı yanıtlar müşteri memnuniyetini artırır.</p>
          </div>
          <div className="flex gap-2.5">
            <button type="button" disabled={sending} className="min-h-12 flex-1 rounded-[14px] bg-[#F5F6FA] text-sm font-bold disabled:opacity-50 dark:bg-th-overlay/10" onClick={close}>Vazgeç</button>
            <button type="submit" disabled={sending || !text.trim()} className={cn(btn, 'min-h-12 flex-[1.4] gap-2 rounded-[14px] text-sm font-extrabold')}><Send aria-hidden className="size-4" />Yanıtı Gönder</button>
          </div>
        </div>
      </form>
    </dialog> : <dialog ref={dialog} aria-labelledby={picking ? 'pick-title' : 'ask-title'} {...backdrop}
      onCancel={e => { if (sending) e.preventDefault(); else if (picking) { e.preventDefault(); setPicking(false) } }}
      className="mx-0 mb-0 mt-auto h-[max(60dvh,27rem)] max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-[28px] bg-white p-0 text-th-fg backdrop:bg-black/60 open:flex dark:bg-th-bg md:m-auto md:h-[34rem] md:w-[92vw] md:max-w-lg md:rounded-3xl">
      {picking ? <div className="flex min-h-0 flex-1 flex-col px-6 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Geri" className={cn(iconButton, 'bg-[#F7F8FA] dark:bg-th-overlay/5')} onClick={() => setPicking(false)}><ArrowLeft aria-hidden className="size-5" /></button>
          <h2 id="pick-title" className="!text-lg !font-bold">Servis Seç</h2>
          <span aria-hidden className="w-11" />
        </div>
        <div className={cn(inputBox, 'mb-3')}>
          <Search aria-hidden className="size-5 shrink-0 text-th-fg-sub" />
          <input type="search" autoFocus aria-label="Servis ara" className={inputText} placeholder="Servis ara..." value={term} onChange={e => lookup(e.target.value)} />
          {term && <button type="button" aria-label="Servis aramasını temizle" className={cn(iconButton, '-mr-3')} onClick={() => lookup('')}><X aria-hidden className="size-5" /></button>}
        </div>
        <p role="status" className="mb-3 !text-xs !font-medium !text-th-fg-sub">{term.trim() ? `${options.length} sonuç` : `${services.length} servis`}</p>
        <div className="min-h-0 flex-1 overflow-y-auto pb-8">
          {options.map(item => <button key={item.id} type="button" aria-pressed={chosen?.id === item.id} onClick={() => pick(item)}
            className={cn('mb-2 flex w-full items-center gap-3 rounded-xl border border-th-border/10 p-3 text-left shadow-sm hover:border-brand-500/50', chosen?.id === item.id && 'border-brand-500 bg-brand-500/10')}>
            <AccountPhoto src={pictureUrl(item.picture)} icon={CarFront} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-bold">{item.name}</span>
              <span className="my-0.5 flex items-center gap-1 text-xs font-medium text-th-fg-sub"><Star aria-hidden className="size-3 fill-brand-500 text-brand-500" />{(item.rating || 0).toFixed(1).replace('.', ',')}{!!item.ratingCount && <span className="text-[11px]">({item.ratingCount})</span>}</span>
              {item.location && <span className="flex items-center gap-1 text-[11px] text-th-fg-sub"><MapPin aria-hidden className="size-2.5 shrink-0" /><span className="truncate">{item.location}</span></span>}
            </span>
            {chosen?.id === item.id && <CheckCircle2 aria-hidden className="size-5 shrink-0 text-brand-500" />}
          </button>)}
          {!options.length && <div className="flex flex-col items-center p-6 text-center text-sm font-medium text-th-fg-sub"><Search aria-hidden className="mb-2 size-8 text-th-fg-muted" />
            <p>{term ? `"${term}" için sonuç bulunamadı` : 'Henüz servis bulunamadı'}</p>
          </div>}
        </div>
      </div> : <form className="flex min-h-0 flex-1 flex-col px-6 pt-4" onSubmit={e => { e.preventDefault(); void send() }}>
        <div className="mb-3 flex items-center justify-between border-b border-black/5 pb-2 dark:border-th-border/20">
          <h2 id="ask-title" className="!text-xl !font-bold">Soru Sor</h2>
          <button type="button" aria-label="Kapat" className={cn(iconButton, '-mr-2.5')} disabled={sending} onClick={close}><X aria-hidden className="size-6" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-0.5 pb-4">
          <p id="ask-service" className="mb-2.5 mt-1 !text-[15px] !font-semibold">Servis Seçin:</p>
          <button type="button" autoFocus aria-describedby="ask-service" disabled={sending} onClick={() => { lookup(''); setPicking(true) }} className="mb-3 flex min-h-12 w-full items-center gap-3 rounded-[14px] border border-black/5 bg-[#F7F8FA] p-3.5 text-left shadow-sm dark:border-th-border/20 dark:bg-th-overlay/5">
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-[15px]', chosen ? 'font-bold' : 'font-semibold text-th-fg-sub')}>{chosen ? chosen.name : 'Bir servis seçin...'}</span>
              {chosen?.location && <span className="mt-1 block truncate text-xs text-th-fg-sub">{chosen.location}</span>}
            </span>
            <ChevronRight aria-hidden className="size-[22px] shrink-0 text-th-fg-sub" />
          </button>
          <label htmlFor="ask-text" className="mb-2.5 mt-2 block !text-[15px] !font-semibold">Sorunuzu yazın:</label>
          <textarea id="ask-text" aria-label="Sorunuz" className={textArea} rows={5} value={text} onChange={e => write(e.target.value)} placeholder="Sorunuzu detaylı bir şekilde yazın..." />
        </div>
        <div className="flex gap-3 border-t border-black/5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3.5 dark:border-th-border/20">
          <button type="button" className={cancelButton} disabled={sending} onClick={close}>Vazgeç</button>
          <button type="submit" className={cn(btn, 'min-h-12 flex-1 font-bold')} disabled={sending}>Gönder</button>
        </div>
      </form>}
    </dialog>}
    {result && <ResultDialog result={result} onClose={() => setResult(null)} />}
    </div>
  </AccountPage>
}
