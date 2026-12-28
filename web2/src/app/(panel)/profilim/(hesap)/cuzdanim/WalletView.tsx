'use client'
import {useState,useEffect,useCallback} from 'react'
import Link from 'next/link'
import {
  AlertCircle,Banknote,CalendarDays,ChevronLeft,ChevronRight,CircleX,Clock,CreditCard,Gift,Hand,MinusCircle,Receipt,RefreshCw,ShieldCheck,
  TicketPercent,Undo2,Wallet,
} from '@/components/icons'
import {api,token,panel,mobileButton,useRole} from '@/lib/mobil'
import {activeCredit,type WalletRight,walletTitle,walletSubtitle,historyLine,statusLabel,amountTone,shortDate} from '@/lib/walletRules'
import {formatMoney} from '@/lib/homeRules'
import {homeTarget} from '@/lib/panelTabs'
import {cn} from '@/lib/utils'
import PanelPage from '@/components/panel/PanelPage'
import { useGoBack } from '@/components/panel/useGoBack'
import { Loader } from '@/components/shared/Loader'

type Balance={balance:number;held:number;total:number;currency:string;expiry:{amount:number;expiresAt:string}|null}
type Tx={id:number;kind:string;amount:number;type:string;description:string;status:string;createdAt:string;appointmentId:number|null;provider:string;guarantee:boolean;historyId?:number|null;storeName?:string;reason?:string}
// Extra web states on top of the mobile list.
const done=['SETTLED','COMPLETED','TAMAMLANDI']
const extraStates:Record<string,string>={COMPLETED:'Tamamlandı',TAMAMLANDI:'Tamamlandı',FAILED:'Başarısız',CANCELLED:'İptal Edildi'}
const state=(s:string)=>extraStates[s]||statusLabel(s)
const tones={
  blue:{text:'text-blue-600',circle:'bg-blue-500/10 text-blue-600'},
  green:{text:'text-emerald-600',circle:'bg-emerald-500/10 text-emerald-600'},
  red:{text:'text-red-500',circle:'bg-red-500/10 text-red-500'},
}
const gradient='bg-gradient-to-br from-[#FFD32E] to-[#FFC507]'

function walletIcon(tx: Tx) {
  if (tx.kind === 'DEPOSIT_PAYMENT') return ShieldCheck
  if (tx.kind === 'REFUND' && tx.guarantee) return ShieldCheck
  if (['REFUND', 'GUVENCE_REFUND'].includes(tx.kind)) return Undo2
  if (['COMPLETION_BONUS', 'REFERRAL_REWARD', 'PROMO_CREDIT'].includes(tx.kind)) return Gift
  if (['FORFEIT', 'NO_SHOW_FORFEIT'].includes(tx.kind)) return CircleX
  if (['STOPAJ_DEDUCTION', 'CREDIT_EXPIRY'].includes(tx.kind)) return MinusCircle
  if (tx.kind === 'TOKEN_PURCHASE') return Wallet
  return tx.kind === 'CAR_WASH_PAYMENT' ? CreditCard : Banknote
}

/** Mobile PaymentHistory getTransactionConfig: the icon colour follows the kind of payment, not the amount. */
function historyIcon(tx: Tx) {
  if (['FORFEIT', 'NO_SHOW_FORFEIT'].includes(tx.kind)) return { Icon: CircleX, circle: 'bg-red-500/10 text-red-600' }
  if (tx.kind === 'REFUND') return { Icon: Undo2, circle: 'bg-green-500/10 text-green-600' }
  if (tx.kind === 'DEPOSIT_PAYMENT') {
    return tx.provider === 'WALLET' || tx.provider === 'MANUAL'
      ? { Icon: Wallet, circle: 'bg-sky-500/10 text-sky-600' }
      : { Icon: CreditCard, circle: 'bg-amber-500/10 text-amber-600' }
  }
  if (tx.type === 'giris') {
    return { Icon: tx.kind === 'TOKEN_PURCHASE' ? Wallet : tx.kind === 'GUVENCE_REFUND' ? Undo2 : Gift, circle: 'bg-green-500/10 text-green-600' }
  }
  return { Icon: Banknote, circle: 'bg-th-overlay/5 text-th-fg-sub' }
}

function StatusBadge({ status, historyOnly }: { status: string; historyOnly: boolean }) {
  const label = state(status)
  return <span className={'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ' + (
    status === 'HELD' ? 'bg-blue-500/10 text-blue-600' :
    status === 'PENDING' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' :
    done.includes(status) ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
    ['FORFEITED','FAILED','CANCELLED'].includes(status) ? 'bg-red-500/10 text-red-600 dark:text-red-300' : 'bg-th-overlay/5 text-th-fg-muted'
  )}>
    {!historyOnly && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current"/>}
    {historyOnly ? label.toLocaleUpperCase('tr-TR') : label}
  </span>
}

function Row({ tx, historyOnly }: { tx: Tx; historyOnly: boolean }) {
  const line = historyOnly ? historyLine(tx) : { title: walletTitle(tx), subtitle: walletSubtitle(tx), prefix: tx.type === 'giris' ? '+' : '-' }
  const { Icon, circle } = historyOnly ? historyIcon(tx) : { Icon: walletIcon(tx), circle: tones[amountTone(tx)].circle }
  const amount = !historyOnly ? tones[amountTone(tx)].text
    : line.prefix === '+' ? tones.green.text
    : tx.kind !== 'DEPOSIT_PAYMENT' ? tones.red.text
    : tx.provider === 'WALLET' || tx.provider === 'MANUAL' ? tones.blue.text : 'text-amber-600'
  const appointmentId = historyOnly && (tx.historyId || tx.appointmentId)
  // Internal "Manuel ..." notes are not shown, like mobile; a note already in the sub-line is not repeated.
  const note = historyOnly && tx.reason && !/^manuel/i.test(tx.reason.trim()) && !line.subtitle.endsWith(tx.reason) ? tx.reason : ''
  return <article className={cn(panel, 'flex items-center gap-3 space-y-0 p-3.5')}>
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full', historyOnly ? 'h-12 w-12' : 'h-10 w-10', circle)}><Icon size={historyOnly ? 24 : 20}/></span>
    <div className="min-w-0 flex-1">
      <strong className="block text-sm lg:text-base font-semibold">{line.title}</strong>
      {line.subtitle && <p className="line-clamp-2 text-xs lg:text-sm text-th-fg-sub">{line.subtitle}</p>}
      <time className="block text-xs lg:text-sm text-th-fg-muted">{shortDate(tx.createdAt)}</time>
      {appointmentId && <Link href={'/profilim/randevular?appointmentId=' + appointmentId}
        className="mt-1 inline-flex items-center gap-1 rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600"><CalendarDays aria-hidden size={12}/>Randevu #{appointmentId}</Link>}
      {note && <p className="mt-1 line-clamp-2 text-xs lg:text-sm italic text-th-fg-muted">{note}</p>}
      {!historyOnly && <div className="mt-1"><StatusBadge status={tx.status} historyOnly={false}/></div>}
    </div>
    <div className="shrink-0 text-right">
      <strong className={'block whitespace-nowrap ' + amount}>{line.prefix}{formatMoney(tx.amount)}</strong>
      {!historyOnly && tx.status === 'HELD' && <span className="block text-[10px] font-medium text-blue-600">Blokeli</span>}
      {historyOnly && <StatusBadge status={tx.status} historyOnly/>}
    </div>
  </article>
}

/** Mobile PaymentDisabledScreen, without its promise of a reopening date. */
function PaymentsClosed({ title, text, back }: { title: string; text: string; back: () => void }) {
  const { role } = useRole()
  return <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
    <span aria-hidden className={'grid h-24 w-24 place-items-center rounded-full text-white shadow-lg ' + gradient}><Hand size={48}/></span>
    <h2 className="text-xl font-bold">{title}</h2>
    <p className="text-sm lg:text-base text-th-fg-muted">{text}</p>
    <Link replace href={homeTarget(role === 'owner')} className={mobileButton + ' mt-2 w-full lg:min-h-12 lg:px-5 lg:text-base'}>Ana Sayfaya Dön</Link>
    <button type="button" onClick={back} className="min-h-11 lg:min-h-12 w-full text-sm lg:text-base font-semibold text-th-fg-sub">Geri Dön</button>
  </div>
}

export default function WalletView({historyOnly=false}:{historyOnly?:boolean}){
  const back = useGoBack()
  const [right,setRight]=useState<WalletRight|null>(null)
  const [,expire]=useState(0)
  const [balance,setBalance]=useState<Balance|null>(null)
  const [rows,setRows]=useState<Tx[]>([])
  // The list was read at least once: an unread list is never shown as an empty one.
  const [loaded,setLoaded]=useState(false)
  const [version,refresh]=useState(0)
  const [busy,lock]=useState(true)
  const [error,fail]=useState('')
  const [closed,disable]=useState(false)
  const reload = useCallback(() => refresh(n => n + 1), [])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function focus() {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(reload, 150)
    }
    function reset() {
      clearTimeout(timer)
      setRight(null)
      setRows([])
      setBalance(null)
      setLoaded(false)
      reload()
    }
    const storage = (event: StorageEvent) => { if (!event.key || event.key === 'th_user') reset() }
    window.addEventListener('th-auth', reset)
    window.addEventListener('storage', storage)
    window.addEventListener('focus', focus)
    document.addEventListener('visibilitychange', focus)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('th-auth', reset)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', focus)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [reload])
  useEffect(()=>{
    const jwt=token()
    if(!jwt)return
    let active=true
    const valid=()=>active&&token()===jwt
    async function load(){
      lock(true);fail('')
      const config=await api('app-config')
      if(!valid())return
      // Mobile usePaymentMode: only 'enabled' opens; every other value is lead_gen, the closed screen.
      if(config?.features?.paymentMode!=='enabled'){
        disable(true);setRight(null);setRows([]);setBalance(null);setLoaded(false);return
      }
      disable(false)
      const [wallet,tx,telafi]=await Promise.allSettled([
        historyOnly?Promise.resolve(null):api('/api/user/wallet','GET',undefined,jwt),
        api('/api/user/transactions?page=1&pageSize='+(historyOnly?100:50),'GET',undefined,jwt),
        historyOnly?Promise.resolve(null):api('/api/user/telafi','GET',undefined,jwt)
      ])
      if(!valid())return
      if(telafi.status==='fulfilled'&&telafi.value)setRight(telafi.value.data)
      if(telafi.status==='rejected')setRight(null)
      const walletData=wallet.status==='fulfilled'?wallet.value?.data:null
      if(walletData)setBalance(walletData)
      if(tx.status==='fulfilled'){setRows(tx.value.data);setLoaded(true)}
      if((!historyOnly&&!walletData)||tx.status==='rejected')fail('Bazı bilgiler yüklenemedi. Yeniden deneyin.')
    }
    load().catch(()=>{if(valid())fail('Ödeme bilgileri alınamadı.')}).finally(()=>{if(valid())lock(false)})
    return ()=>{active=false}
  },[historyOnly,version])
  useEffect(()=>{
    if (historyOnly || closed || !right?.deadline) return
    const jwt=token()
    if (!jwt) return
    let active=true, requested=false
    let timer: ReturnType<typeof setTimeout>
    const check=()=>{
      clearTimeout(timer)
      if (!active || requested || token()!==jwt) return
      const remaining=right.deadline-Date.now()
      if (remaining>0) {
        timer=setTimeout(check,Math.min(remaining,2147483647))
        return
      }
      requested=true
      expire(n=>n+1)
      void api('/api/user/telafi','GET',undefined,jwt).then(result=>{
        if (active && token() === jwt) setRight(result.data && (!result.data.deadline || result.data.deadline > Date.now()) ? result.data : null)
      }).catch(()=>{})
    }
    check()
    return () => { active = false; clearTimeout(timer) }
  }, [right, historyOnly, closed])
  const credit=activeCredit(right,Date.now())
  const currency=balance?.currency||'TRY'
  const money=(amount:number)=>currency==='TRY'?formatMoney(amount):amount.toLocaleString('tr-TR',{style:'currency',currency})
  const ready=historyOnly?loaded:!!balance
  const closedTitle=historyOnly?'Geçmiş Ödemelerim':'TamirHanem Cüzdan'
  const title=closed?closedTitle:historyOnly?'Ödeme Geçmişi':'Cüzdan'
  const subtitle=closed?'Online ödeme kapalı':historyOnly?'Tüm ödeme işlemleriniz':'Kredi ve işlemleriniz'
  const list=<section className="space-y-3">
    <h2 className="font-semibold">İşlem Geçmişi</h2>
    {loaded&&!rows.length&&<div className="py-10 text-center">
      {historyOnly?<CreditCard aria-hidden size={56} className="mx-auto mb-4 text-th-fg-muted opacity-50"/>:<Receipt aria-hidden size={56} className="mx-auto mb-4 text-th-fg-muted opacity-50"/>}
      <p className="font-bold">{historyOnly?'Henüz Ödeme Yok':'Henüz İşlem Yok'}</p>
      <p className="text-sm lg:text-base opacity-70">{historyOnly?'Randevu oluşturduğunuzda ödeme geçmişiniz burada görünecek':'İlk randevunuzu oluşturduğunuzda işlem geçmişiniz burada görünecek'}</p>
    </div>}
    {rows.length>0&&<div data-transactions className={'grid gap-3 md:grid-cols-2 '+(historyOnly?'xl:grid-cols-3':'lg:grid-cols-1')}>
      {rows.map(tx=><Row key={tx.id} tx={tx} historyOnly={historyOnly}/>)}
    </div>}
  </section>
  return <PanelPage variant="list" className="space-y-5 pt-4 lg:pt-6">
    {/* Below lg the hidden button keeps the title in the middle; from lg the header is the PanelPage one. */}
    <header className="flex items-center justify-between gap-2 lg:gap-3">
      <button aria-label="Geri" onClick={back} className="invisible grid size-11 shrink-0 place-items-center text-th-fg lg:visible"><ChevronLeft aria-hidden className="size-5"/></button>
      <div className="text-center lg:min-w-0 lg:flex-1 lg:text-left"><h1 className="text-xl font-bold lg:font-display lg:text-3xl lg:font-extrabold lg:tracking-tight">{title}</h1><p className="text-sm lg:text-base opacity-70 lg:text-th-fg-sub lg:opacity-100">{subtitle}</p></div>
      {closed?<span aria-hidden className="w-11 shrink-0"/>:<button disabled={busy} aria-label="Yenile" onClick={reload} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-th-overlay/5 disabled:opacity-50"><RefreshCw className={busy?'animate-spin':''}/></button>}
    </header>
    {closed?<PaymentsClosed title={closedTitle} back={back}
      text={historyOnly?'Ödeme geçmişi şu anda kapalı. Eski kayıtlarınız korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.':'Cüzdan özelliği şu anda kapalı. Mevcut krediniz korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.'}/>
    :!ready&&error&&!busy?<div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
      <AlertCircle aria-hidden size={64} className="text-red-500"/>
      <h2 className="text-lg font-bold">Bir Hata Oluştu</h2>
      <p className="text-sm lg:text-base text-th-fg-sub">Veriler yüklenemedi</p>
      <button className={mobileButton+' mt-3 gap-2 lg:min-h-12 lg:px-5 lg:text-base'} onClick={reload}><RefreshCw aria-hidden size={18}/>Tekrar Dene</button>
    </div>
    :!ready?<div className="flex flex-col items-center gap-4 py-24">
      <Loader label={historyOnly?'Ödeme geçmişi yükleniyor...':'Cüzdan yükleniyor...'} />
    </div>
    :<>
      {error&&<div role="alert">{error} <button disabled={busy} className="underline" onClick={reload}>Tekrar dene</button></div>}
      {historyOnly?<>
        <section className={'rounded-2xl p-6 text-center text-[#353535] '+gradient}><p className="font-bold">Toplam İşlem</p><strong className="block text-4xl">{rows.length}</strong><p className="text-sm lg:text-base">ödeme işlemi bulundu</p></section>
        {list}
      </>:balance&&<div className="space-y-5 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4">
          <section data-balance className={'rounded-2xl p-5 text-[#353535] '+gradient}>
            <div className="flex justify-between font-bold">Cüzdan Kredisi<Wallet aria-hidden/></div>
            <strong className="my-3 block text-4xl">{money(balance.total)}</strong>
            <p className="text-sm lg:text-base">{balance.expiry&&balance.expiry.amount>0?money(balance.expiry.amount)+' kredi '+shortDate(balance.expiry.expiresAt)+' tarihinde sona erer':'Platform kredisi; nakde çevrilemez, randevu bedelinden düşülür'}</p>
          </section>
          <div className="grid grid-cols-2 gap-3">
            <div className={cn(panel,'space-y-1 lg:p-5')}><Banknote aria-hidden size={20} className="text-emerald-600"/><span className="block text-sm lg:text-base font-semibold">Kullanılabilir</span><strong className="block text-lg text-emerald-600">{money(balance.balance)}</strong></div>
            <div className={cn(panel,'space-y-1 lg:p-5')}><ShieldCheck aria-hidden size={20} className="text-blue-600"/><span className="block text-sm lg:text-base font-semibold">Blokeli (Güvence)</span><strong className="block text-lg text-blue-600">{money(balance.held)}</strong></div>
          </div>
          {right&&credit!==null&&<Link href={'/profilim/randevular?appointmentId='+right.id} className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-slate-700">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-600"><TicketPercent size={22}/></span>
            <span className="min-w-0 flex-1">
              <strong className="block text-sm lg:text-base">Telafi Randevu Kredisi</strong>
              <span className="block truncate text-xs lg:text-sm text-slate-500">{right.all?'Tüm servislerde':right.service}</span>
              {right.deadline>0&&<span className="mt-0.5 flex items-center gap-1 text-xs lg:text-sm font-semibold text-orange-600"><Clock aria-hidden size={12} className="shrink-0"/>Son kullanma: {new Date(right.deadline).toLocaleString('tr-TR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</span>}
              <span className="mt-1 block text-[11px] text-slate-500">{right.all?'Seçtiğin hizmetten bu tutar düşülür.':'Aynı hizmet ücretsiz; farklı hizmette bu tutar düşülür.'} Nakde çevrilmez.</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1"><strong className="whitespace-nowrap text-emerald-700">{money(credit)}</strong><ChevronRight aria-hidden size={16} className="text-slate-400"/></span>
          </Link>}
        </div>
        {list}
      </div>}
    </>}
  </PanelPage>
}
