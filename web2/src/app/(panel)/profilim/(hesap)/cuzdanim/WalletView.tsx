'use client'
import {useState,useEffect,useCallback} from 'react'
import Link from 'next/link'
import type {LucideIcon} from '@/components/icons'
import {
  IonCalendarOutline,IonCard,IonCash,IonChevronForward,IonCloseCircle,IonGift,IonRefresh,IonRemoveCircle,IonReturnDownBack,IonShieldCheckmark,IonTimeOutline,
  IonWallet,MciAlertCircle,MciCashCheck,MciCreditCardOffOutline,MciHandBackRightOutline,MciReceipt,MciShieldLock,MciTicketPercentOutline,MciWallet,
} from '@/components/icons/mobil'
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
  blue:'text-blue-600',
  green:'text-emerald-600',
  red:'text-red-500',
}
/** The app's tinted disc behind the icon of a row, phone only (Wallet.tsx transactionIcon, PaymentHistory.tsx iconBg). */
const discs={blue:'max-lg:bg-blue-500/10',green:'max-lg:bg-emerald-500/10',red:'max-lg:bg-red-500/10'}
const gradient='bg-gradient-to-br from-[#FFD32E] to-[#FFC507]'

/** Mobile utils/walletApi.ts:297-326. */
function walletIcon(tx: Tx): LucideIcon {
  if (tx.kind === 'DEPOSIT_PAYMENT') return IonShieldCheckmark
  if (tx.kind === 'REFUND' && tx.guarantee) return IonShieldCheckmark
  if (['REFUND', 'GUVENCE_REFUND'].includes(tx.kind)) return IonReturnDownBack
  if (['COMPLETION_BONUS', 'REFERRAL_REWARD', 'PROMO_CREDIT'].includes(tx.kind)) return IonGift
  if (['FORFEIT', 'NO_SHOW_FORFEIT'].includes(tx.kind)) return IonCloseCircle
  if (['STOPAJ_DEDUCTION', 'CREDIT_EXPIRY'].includes(tx.kind)) return IonRemoveCircle
  if (tx.kind === 'TOKEN_PURCHASE') return IonWallet
  return tx.kind === 'CAR_WASH_PAYMENT' ? IonCard : IonCash
}

/** Mobile PaymentHistory getTransactionConfig: the icon follows the kind of payment; only a forfeit and money coming back are coloured. */
function historyIcon(tx: Tx) {
  if (['FORFEIT', 'NO_SHOW_FORFEIT'].includes(tx.kind)) return { Icon: IonCloseCircle, tone: 'text-red-600', disc: 'max-lg:bg-[#FEE2E2] dark:max-lg:bg-red-500/15' }
  if (tx.kind === 'REFUND') return { Icon: IonReturnDownBack, tone: 'text-green-600', disc: 'max-lg:bg-[#DCFCE7] dark:max-lg:bg-green-500/15' }
  if (tx.kind === 'DEPOSIT_PAYMENT') {
    return tx.provider === 'WALLET' || tx.provider === 'MANUAL'
      ? { Icon: IonWallet, tone: 'text-sky-600 lg:text-th-fg', disc: 'max-lg:bg-[#E0F2FE] dark:max-lg:bg-sky-500/15' }
      : { Icon: IonCard, tone: 'text-amber-600 lg:text-th-fg', disc: 'max-lg:bg-[#FEF3C7] dark:max-lg:bg-amber-500/15' }
  }
  if (tx.type === 'giris') {
    return { Icon: tx.kind === 'TOKEN_PURCHASE' ? IonWallet : tx.kind === 'GUVENCE_REFUND' ? IonReturnDownBack : IonGift, tone: 'text-green-600', disc: 'max-lg:bg-[#DCFCE7] dark:max-lg:bg-green-500/15' }
  }
  return { Icon: IonCash, tone: 'text-th-fg', disc: 'max-lg:bg-mobile-line-soft dark:max-lg:bg-th-overlay/10' }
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
  const { Icon, tone, disc } = historyOnly ? historyIcon(tx) : { Icon: walletIcon(tx), tone: tones[amountTone(tx)], disc: discs[amountTone(tx)] }
  const amount = !historyOnly ? tones[amountTone(tx)]
    : line.prefix === '+' ? tones.green
    : tx.kind !== 'DEPOSIT_PAYMENT' ? tones.red
    : tx.provider === 'WALLET' || tx.provider === 'MANUAL' ? tones.blue : 'text-amber-600'
  const appointmentId = historyOnly && (tx.historyId || tx.appointmentId)
  // Internal "Manuel ..." notes are not shown, like mobile; a note already in the sub-line is not repeated.
  const note = historyOnly && tx.reason && !/^manuel/i.test(tx.reason.trim()) && !line.subtitle.endsWith(tx.reason) ? tx.reason : ''
  return <article className={cn(panel, 'flex items-center gap-3 space-y-0 p-3.5', historyOnly ? 'max-lg:border-[#E5E7EB] max-lg:p-4 max-lg:shadow-none dark:max-lg:border-th-border/30' : 'max-lg:rounded-xl max-lg:border-transparent')}>
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full', disc, historyOnly ? 'h-12 w-12' : 'h-10 w-10')}><Icon className={cn(tone, historyOnly ? 'size-6 lg:size-[30px]' : 'size-5 lg:size-[26px]')}/></span>
    <div className="min-w-0 flex-1">
      <strong className={cn('block text-sm lg:text-base font-semibold', historyOnly && 'max-lg:text-[15px] max-lg:font-bold')}>{line.title}</strong>
      {line.subtitle && <p className="line-clamp-2 text-xs lg:text-sm text-th-fg-sub">{line.subtitle}</p>}
      <time className="block text-[11px] text-th-fg-sub lg:text-sm lg:text-th-fg-muted">{shortDate(tx.createdAt)}</time>
      {appointmentId && <Link href={'/profilim/randevular?appointmentId=' + appointmentId}
        className="mt-1 inline-flex items-center gap-1 rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600"><IonCalendarOutline aria-hidden size={12}/>Randevu #{appointmentId}</Link>}
      {note && <p className="mt-1 line-clamp-2 text-xs lg:text-sm italic text-th-fg-muted">{note}</p>}
      {!historyOnly && <div className="mt-1"><StatusBadge status={tx.status} historyOnly={false}/></div>}
    </div>
    <div className="shrink-0 text-right">
      <strong className={cn('block whitespace-nowrap', amount, historyOnly && 'max-lg:mb-1.5 max-lg:text-lg max-lg:font-extrabold max-lg:leading-6')}>{line.prefix}{formatMoney(tx.amount)}</strong>
      {!historyOnly && tx.status === 'HELD' && <span className="block text-[10px] font-medium text-blue-600">Blokeli</span>}
      {historyOnly && <StatusBadge status={tx.status} historyOnly/>}
    </div>
  </article>
}

/** Mobile PaymentDisabledScreen, without its promise of a reopening date. */
function PaymentsClosed({ title, text, back }: { title: string; text: string; back: () => void }) {
  const { role } = useRole()
  return <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
    <span aria-hidden className="grid h-24 w-24 place-items-center"><MciHandBackRightOutline size={64} className="text-th-fg"/></span>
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
  const list=<section className="space-y-3 max-lg:pt-1">
    {/* Wallet.tsx sectionTitle: the brand yellow on the phone; the payment history keeps its own. */}
    <h2 className={cn('font-semibold', !historyOnly && 'max-lg:text-lg max-lg:font-bold max-lg:text-[#FFC507]')}>İşlem Geçmişi</h2>
    {loaded&&!rows.length&&<div className="py-10 text-center">
      {historyOnly?<MciCreditCardOffOutline aria-hidden size={64} className="mx-auto mb-4 text-th-fg-muted"/>:<MciReceipt aria-hidden size={64} className="mx-auto mb-4 text-th-fg-muted"/>}
      <p className="font-bold">{historyOnly?'Henüz Ödeme Yok':'Henüz İşlem Yok'}</p>
      <p className="text-sm lg:text-base opacity-70">{historyOnly?'Randevu oluşturduğunuzda ödeme geçmişiniz burada görünecek':'İlk randevunuzu oluşturduğunuzda işlem geçmişiniz burada görünecek'}</p>
    </div>}
    {rows.length>0&&<div data-transactions className={'grid gap-3 md:grid-cols-2 '+(historyOnly?'xl:grid-cols-3':'lg:grid-cols-1')}>
      {rows.map(tx=><Row key={tx.id} tx={tx} historyOnly={historyOnly}/>)}
    </div>}
  </section>
  // Phone: Yenile stands in the title row, at the right end of the title column, not in a second row of the bar.
  return <PanelPage variant="list" className="space-y-5 max-lg:[&_[data-panel-actions]]:col-span-1 max-lg:[&_[data-panel-actions]]:col-start-2 max-lg:[&_[data-panel-actions]]:row-start-1 max-lg:[&_[data-panel-actions]]:mt-0 max-lg:[&_[data-panel-actions]]:self-center max-lg:[&_[data-panel-actions]]:justify-self-end" title={title} subtitle={subtitle} back onBack={back}
    actions={!closed&&<button disabled={busy} aria-label="Yenile" onClick={reload} className="grid size-11 shrink-0 place-items-center rounded-full text-[#4A4A4A] hover:bg-th-overlay/5 disabled:opacity-50 max-lg:relative max-lg:size-9 max-lg:border max-lg:border-white/30 max-lg:bg-white/25 max-lg:before:absolute max-lg:before:-inset-1 max-lg:before:content-[''] lg:text-th-fg"><IonRefresh className={busy?'animate-spin':''}/></button>}>
    {closed?<PaymentsClosed title={closedTitle} back={back}
      text={historyOnly?'Ödeme geçmişi şu anda kapalı. Eski kayıtlarınız korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.':'Cüzdan özelliği şu anda kapalı. Mevcut krediniz korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.'}/>
    :!ready&&error&&!busy?<div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
      <MciAlertCircle aria-hidden size={64} className="text-red-500"/>
      <h2 className="text-lg font-bold">Bir Hata Oluştu</h2>
      <p className="text-sm lg:text-base text-th-fg-sub">Veriler yüklenemedi</p>
      <button className={mobileButton+' mt-3 gap-2 lg:min-h-12 lg:px-5 lg:text-base'} onClick={reload}><IonRefresh aria-hidden size={18}/>Tekrar Dene</button>
    </div>
    :!ready?<div className="flex flex-col items-center gap-4 py-24">
      <Loader label={historyOnly?'Ödeme geçmişi yükleniyor...':'Cüzdan yükleniyor...'} />
    </div>
    :<>
      {error&&<div role="alert">{error} <button disabled={busy} className="underline" onClick={reload}>Tekrar dene</button></div>}
      {historyOnly?<>
        <section className={'rounded-2xl p-5 text-center text-[#353535] lg:p-6 '+gradient}><p className="font-bold max-lg:mb-2 max-lg:text-sm max-lg:font-semibold">Toplam İşlem</p><strong className="block text-4xl max-lg:font-extrabold">{rows.length}</strong><p className="text-[13px] lg:text-base">ödeme işlemi bulundu</p></section>
        {list}
      </>:balance&&<div className="space-y-5 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4">
          <section data-balance className={'rounded-2xl p-5 text-[#353535] '+gradient}>
            <div className="flex items-center justify-between font-bold max-lg:text-sm max-lg:font-semibold lg:items-stretch">Cüzdan Kredisi<MciWallet aria-hidden/></div>
            <strong className="my-3 block text-4xl max-lg:mb-2 max-lg:text-[32px] max-lg:font-extrabold max-lg:leading-10">{money(balance.total)}</strong>
            <p className="text-[11px] lg:text-base">{balance.expiry&&balance.expiry.amount>0?money(balance.expiry.amount)+' kredi '+shortDate(balance.expiry.expiresAt)+' tarihinde sona erer':'Platform kredisi; nakde çevrilemez, randevu bedelinden düşülür'}</p>
          </section>
          <div className="grid grid-cols-2 gap-3">
            <div className={cn(panel,'space-y-1 max-lg:rounded-xl max-lg:border-transparent lg:p-5')}><MciCashCheck aria-hidden size={20} className="text-emerald-500 max-lg:mb-2"/><span className="block text-sm lg:text-base font-semibold">Kullanılabilir</span><strong className="block text-lg text-emerald-600">{money(balance.balance)}</strong></div>
            <div className={cn(panel,'space-y-1 max-lg:rounded-xl max-lg:border-transparent lg:p-5')}><MciShieldLock aria-hidden size={20} className="text-blue-500 max-lg:mb-2"/><span className="block text-sm lg:text-base font-semibold">Blokeli (Güvence)</span><strong className="block text-lg text-blue-600">{money(balance.held)}</strong></div>
          </div>
          {right&&credit!==null&&<Link href={'/profilim/randevular?appointmentId='+right.id} className="flex items-center gap-3 rounded-[18px] border border-[#CDEFE0] bg-[#F0FBF6] p-3.5 text-slate-700 lg:rounded-2xl lg:border-emerald-200 lg:bg-emerald-50">
            <span aria-hidden className="grid size-[42px] shrink-0 place-items-center rounded-[14px] text-[#0E9F6E] max-lg:bg-[#D9F5E8] lg:size-11"><MciTicketPercentOutline className="size-[22px] lg:size-7"/></span>
            <span className="min-w-0 flex-1">
              <strong className="block text-sm lg:text-base">Telafi Randevu Kredisi</strong>
              <span className="block truncate text-[11.5px] text-slate-500 lg:text-sm">{right.all?'Tüm servislerde':right.service}</span>
              {right.deadline>0&&<span className="mt-0.5 flex items-center gap-1 text-[11px] lg:text-sm font-semibold text-orange-700"><IonTimeOutline aria-hidden size={12} className="shrink-0"/>Son kullanma: {new Date(right.deadline).toLocaleString('tr-TR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</span>}
              <span className="mt-1 block text-[10.5px] leading-[15px] text-slate-500 lg:text-[11px] lg:leading-normal">{right.all?'Seçtiğin hizmetten bu tutar düşülür.':'Aynı hizmet ücretsiz; farklı hizmette bu tutar düşülür.'} Nakde çevrilmez.</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1"><strong className="whitespace-nowrap text-emerald-700">{money(credit)}</strong><IonChevronForward aria-hidden size={16} className="text-slate-400"/></span>
          </Link>}
        </div>
        {list}
      </div>}
    </>}
  </PanelPage>
}
