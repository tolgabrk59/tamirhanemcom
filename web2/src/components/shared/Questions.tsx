'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MessagesSquare } from 'lucide-react'
import AccountPage from '@/components/account/AccountPage'
import { useRouter } from 'next/navigation'
import { api, field, login, mobileButton as btn, panel, token, useAccount } from '@/lib/mobil'
import { ANSWER_MAX, validateAnswer } from '@/lib/earningsRules'
import { questionList, serviceOptions, washQuestions, type Business, type Filter, type Question } from '@/lib/questionRules'

const filters = [['all','Tümü'], ['answered','Yanıtlananlar'], ['pending','Bekleyenler']] as const

export default function Questions() {
  const { account, error } = useAccount()
  if (!account) return <section className="mx-auto max-w-2xl space-y-3 p-4">
    <p role="status">{error || 'Sorularınızı görmek için giriş yapın.'}</p>
    <button className={btn} onClick={login}>Giriş yap</button>
  </section>
  return <QuestionList key={account.id + '/' + account.service?.id} selected={account.service} />
}

function QuestionList({selected}: {selected: Business | null}) {
  const router = useRouter()
  const [session] = useState(token)
  const [rows, setRows] = useState<Question[]>([])
  const [services, setServices] = useState<Business[]>([])
  const [query, search] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)
  const [failure, fail] = useState('')
  const [feedback, notice] = useState('')
  const [target, setTarget] = useState<Question | null>(null)
  const [chosen, choose] = useState<Business | null>(null)
  const [term, lookup] = useState('')
  const [text, write] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const alive = useRef(false)
  const version = useRef(0)
  const owner = !!selected

  const load = useCallback(async () => {
    if (!session || token() !== session) return
    const id = ++version.current
    const current = () => alive.current && version.current === id && token() === session
    setLoading(true)
    fail('')
    try {
      // Expo uses the authenticated owner endpoint without a service parameter.
      const [list, catalog] = await Promise.all([
        api(owner ? 'questions/service-questions' : 'questions/my-questions', 'GET', undefined, session),
        owner ? null : api('questions/wash-services', 'GET', undefined, session).catch(() => null),
      ])
      if (!current()) return
      const questions = Array.isArray(list) ? list : list.data
      if (!Array.isArray(questions)) throw Error('Sorular yüklenemedi.')
      const businesses = catalog?.data || []
      setServices(businesses)
      setRows(owner ? questions : washQuestions(questions, businesses))
    } catch (e) {
      if (current()) fail((e as Error).message || 'Sorular yüklenemedi.')
    } finally {
      if (current()) setLoading(false)
    }
  }, [owner, session])

  useEffect(() => {
    alive.current = true
    void load()
    return () => { alive.current = false }
  }, [load])

  function open(question: Question | null) {
    setTarget(question)
    choose(null)
    lookup('')
    write('')
    warn('')
    notice('')
    dialog.current?.showModal()
  }

  async function send() {
    if (sending || !session || token() !== session) return
    const value = text.trim()
    if (owner) {
      if (!target || target.answer) return
      const error = validateAnswer(value)
      if (error) return warn(error)
    } else if (!chosen || !value) return warn('Lütfen bir servis seçin ve sorunuzu yazın.')
    setSending(true)
    warn('')
    try {
      const result = owner && target
        ? await api('questions/' + target.id + '/answer', 'PUT', {answer:value}, session)
        : await api('questions/ask', 'POST', {serviceId:chosen?.id, question:value}, session)
      if (!alive.current || session !== token()) return
      dialog.current?.close()
      notice(result.message || (owner ? 'Yanıtınız başarıyla gönderildi.' : 'Sorunuz başarıyla gönderildi. Servis tarafından yanıtlandığında bildirim alacaksınız.'))
      if (target) setRows(old => old.map(q => q.id === target.id ? {...q, status:'answered', answer:value} : q))
      await new Promise(resolve => setTimeout(resolve, owner ? 500 : 800))
      if (alive.current) await load()
    } catch (e) {
      warn((e as Error).message || 'Gönderim hatası. Lütfen tekrar deneyin.')
    } finally {
      setSending(false)
    }
  }

  const visible = questionList(rows, query, filter)
  const options = serviceOptions(services, term)
  const mismatch = selected && rows.some(q => q.service?.id && q.service.id !== selected.id)
  const secondary = 'inline-flex justify-center items-center min-h-11 px-4 py-2 rounded-xl font-semibold border border-th-border/20 text-th-fg hover:border-brand-500/40 hover:text-brand-950 dark:hover:text-gold transition disabled:opacity-50'
  return <AccountPage title="Sorular ve Yanıtlar" subtitle={owner ? 'Müşterilerinizin sorularını yanıtlayın' : 'Servislere sorduğunuz soruları buradan takip edin'} icon={MessagesSquare} onBack={() => router.back()}
    actions={<div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} disabled={loading || sending} onClick={() => void load()}>Yenile</button>
      {!owner && <button className={btn} disabled={sending} onClick={() => open(null)}>Soru Sor</button>}
    </div>}>
    {mismatch && <p role="status">Seçili işletme {selected.name}. Hesabınıza gelen sorular aşağıda işletme adlarıyla gösteriliyor.</p>}
    <input type="search" aria-label="Sorularda ara" className={field} value={query} onChange={e=>search(e.target.value)} placeholder="Soru, servis veya müşteri ara..." />
    <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-th-border/15 bg-th-overlay/[0.04] p-1">
      {filters.map(([key,label]) => <button key={key} aria-pressed={filter===key} className={filter===key ? btn + ' rounded-xl' : 'px-4 py-2 rounded-xl text-sm font-semibold text-th-fg-sub hover:text-th-fg transition-colors'} onClick={()=>setFilter(key)}>
        {label} ({questionList(rows,'',key).length})
      </button>)}
    </div>
    {feedback && <p role="status">{feedback}</p>}
    {failure && <p role="alert">{failure}</p>}
    {loading ? <p>Yükleniyor…</p> : !failure && !visible.length && <p>{query || filter !== 'all' ? 'Aramanıza uygun soru bulunamadı.' : 'Henüz soru yok.'}</p>}
    {visible.map(q => <article key={q.id} className={panel + ' break-words'}>
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="font-display">{q.service?.name || 'Bilinmeyen Servis'}</strong>
        <span className={'rounded-full px-2.5 py-0.5 text-xs font-bold ' + (q.status==='answered' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400')}>{q.status==='answered' ? 'Yanıtlandı' : 'Bekliyor'}</span>
      </div>
      <p className="text-sm">{owner && (q.customer?.username || 'Bilinmeyen Kullanıcı')} {q.createdAt && new Date(q.createdAt).toLocaleString('tr-TR')}</p>
      <p>{q.question}</p>
      {q.answer ? <div className="rounded-xl bg-th-overlay/5 p-3">
        <strong>Yanıt</strong> {q.answeredAt && <small>{new Date(q.answeredAt).toLocaleString('tr-TR')}</small>}
        <p>{q.answer}</p>
      </div> : owner && <button disabled={sending || loading} className={btn} onClick={()=>open(q)}>Yanıtla</button>}
    </article>)}
    <dialog ref={dialog} aria-label={owner?'Yanıtla':'Soru Sor'} onCancel={e=>{if(sending)e.preventDefault()}}
      className="m-auto max-h-[85dvh] w-[92vw] max-w-lg rounded-2xl bg-th-bg p-5 text-th-fg backdrop:bg-black/50">
      <form className="space-y-4" onSubmit={e=>{e.preventDefault();void send()}}>
        <h2 className="text-lg font-bold">{owner?'Yanıtla':'Soru Sor'}</h2>
        {owner ? <><strong>{target?.service?.name}</strong><p>{target?.question}</p></> : <>
          <input className={field} aria-label="Servis ara" placeholder="Servis ara..." value={term} onChange={e=>{lookup(e.target.value);choose(null)}} />
          {!chosen && <div className="max-h-44 overflow-auto">
            {options.map(item=><button type="button" key={item.id} className="block w-full border-b p-3 text-left" onClick={()=>{choose(item);lookup(item.name)}}>
              {item.name} {item.location}
            </button>)}
            {!options.length && <p>Servis bulunamadı.</p>}
          </div>}
        </>}
        <textarea className={field} aria-label={owner?'Yanıt':'Soru'} rows={4} value={text} maxLength={owner?ANSWER_MAX:undefined}
          onChange={e=>write(e.target.value)} placeholder={owner?'Yanıtınızı yazın...':'Sorunuzu detaylı bir şekilde yazın...'} />
        {owner && <small>{text.length}/{ANSWER_MAX}</small>}
        {problem && <p role="alert">{problem}</p>}
        <div className="flex justify-between gap-2">
          <button type="button" disabled={sending} onClick={()=>dialog.current?.close()}>İptal</button>
          <button className={btn} disabled={sending || !text.trim() || (!owner && !chosen)}>{owner?'Yanıtı Gönder':'Soruyu Gönder'}</button>
        </div>
      </form>
    </dialog>
  </AccountPage>
}
