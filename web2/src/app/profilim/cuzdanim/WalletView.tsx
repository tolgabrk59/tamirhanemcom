'use client'
import {useState,useEffect,useCallback} from 'react'
import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {ArrowLeft,Wallet,ShieldCheck,RefreshCw,Gift,CreditCard,Undo2,MinusCircle,CircleX,Banknote} from 'lucide-react'
import {api,token,panel} from '@/lib/mobil'
import {transactionDirection,activeCredit,type WalletRight,walletTitle,walletSubtitle,historyLine,statusLabel,amountTone,shortDate} from '@/lib/walletRules'

type Balance={balance:number;held:number;total:number;currency:string;expiry:{amount:number;expiresAt:string}|null}
type Tx={id:number;kind:string;amount:number;type:string;description:string;status:string;createdAt:string;appointmentId:number|null;provider:string;guarantee:boolean;historyId?:number|null;storeName?:string;reason?:string}
// Extra web states on top of the mobile list; totals count these as completed.
const done=['SETTLED','COMPLETED','TAMAMLANDI']
const extraStates:Record<string,string>={COMPLETED:'Tamamlandı',TAMAMLANDI:'Tamamlandı',FAILED:'Başarısız',CANCELLED:'İptal Edildi'}
const state=(s:string)=>extraStates[s]||statusLabel(s)
const tones={blue:'text-blue-600',green:'text-emerald-600',red:'text-red-500'}
function transactionIcon(tx: Tx, historyOnly: boolean) {
  if (tx.kind === 'DEPOSIT_PAYMENT') {
    if (!historyOnly) return ShieldCheck
    return tx.provider === 'MANUAL' || tx.provider === 'WALLET' ? Wallet : CreditCard
  }
  if (tx.kind === 'REFUND' && tx.guarantee && !historyOnly) return ShieldCheck
  if (['REFUND', 'GUVENCE_REFUND'].includes(tx.kind)) return Undo2
  if (['COMPLETION_BONUS', 'REFERRAL_REWARD', 'PROMO_CREDIT'].includes(tx.kind)) return Gift
  if (['FORFEIT', 'NO_SHOW_FORFEIT'].includes(tx.kind)) return CircleX
  if (['STOPAJ_DEDUCTION', 'CREDIT_EXPIRY'].includes(tx.kind)) return MinusCircle
  if (tx.kind === 'TOKEN_PURCHASE') return Wallet
  return tx.kind === 'CAR_WASH_PAYMENT' ? CreditCard : Banknote
}

export default function WalletView({historyOnly=false}:{historyOnly?:boolean}){
  const router=useRouter()
  const [right,setRight]=useState<WalletRight|null>(null)
  const [,expire]=useState(0)
  const [balance,setBalance]=useState<Balance|null>(null)
  const [rows,setRows]=useState<Tx[]>([])
  const [page,next]=useState(1)
  const [version,refresh]=useState(0)
  const [more,setMore]=useState(false)
  const [busy,lock]=useState(true)
  const [error,fail]=useState('')
  const [closed,disable]=useState(false)
  const [filter,choose]=useState('all')
  const reload = useCallback(() => {
    next(1)
    refresh(n => n + 1)
  }, [])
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
      setMore(false)
      choose('all')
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
    if(!jwt){router.replace('/');return}
    let active=true
    const valid=()=>active&&token()===jwt
    async function load(){
      lock(true);fail('')
      const config=await api('app-config')
      if(!valid())return
      if(config.features?.paymentMode!=='enabled'){
        if(config.features?.paymentMode!=='lead_gen')throw Error()
        disable(true);setRight(null);setRows([]);setBalance(null);setMore(false);return
      }
      disable(false)
      const [wallet,tx,telafi]=await Promise.allSettled([
        !historyOnly&&page===1?api('/api/user/wallet','GET',undefined,jwt):Promise.resolve(null),
        api('/api/user/transactions?page='+page+'&pageSize='+(historyOnly?100:50),'GET',undefined,jwt),
        !historyOnly&&page===1?api('/api/user/telafi','GET',undefined,jwt):Promise.resolve(null)
      ])
      if(!valid())return
      if(telafi.status==='fulfilled'&&telafi.value)setRight(telafi.value.data)
      if(telafi.status==='rejected')setRight(null)
      if(wallet.status==='fulfilled'&&wallet.value)setBalance(wallet.value.data)
      if(tx.status==='fulfilled'){
        const result=tx.value
        setRows(old=>Array.from(new Map<number,Tx>([...(page===1?[]:old),...result.data].map(t=>[t.id,t])) .values()))
        setMore(result.hasMore)
      }else setMore(false)
      if(wallet.status==='rejected'||tx.status==='rejected')fail('Bazı bilgiler yüklenemedi. Yeniden deneyin.')
    }
    load().catch(()=>{if(valid())fail('Ödeme bilgileri alınamadı.')}).finally(()=>{if(valid())lock(false)})
    return ()=>{active=false}
  },[historyOnly,page,version,router])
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
  const money=(amount:number)=>amount.toLocaleString('tr-TR',{style:'currency',currency:balance?.currency||'TRY'})
  const total=(type:string)=>money(rows.filter(t=>transactionDirection(t,historyOnly)===type&&done.includes(t.status)).reduce((sum,t)=>sum+Math.round(t.amount*100),0)/100)
  const visible=rows.filter(t=>filter==='all'||filter===transactionDirection(t,historyOnly)||filter===t.status)
  return <div className="mx-auto max-w-3xl space-y-5 px-4 pb-24 pt-8">
    <header className="flex items-center justify-between gap-2">
      <button aria-label="Geri" onClick={()=>router.back()}><ArrowLeft/></button>
      <div className="text-center"><h1 className="text-xl font-bold">{historyOnly?'Ödeme Geçmişi':'Cüzdan'}</h1><p className="text-sm opacity-70">{historyOnly?'Tüm ödeme işlemleriniz':'Kredi ve işlemleriniz'}</p></div>
      <button disabled={busy} aria-label="Yenile" onClick={reload}><RefreshCw className={busy?'animate-spin':''}/></button>
    </header>
    <div className="flex flex-wrap justify-between gap-3 text-sm font-semibold underline">
      <Link href={historyOnly?'/profilim/cuzdanim':'/profilim/odeme/gecmis'}>{historyOnly?'Cüzdanım':'Ödeme geçmişi'}</Link>
      <Link href="/profilim/odeme">Ödeme yöntemleri</Link>
    </div>
    {error&&<div role="alert">{error} <button disabled={busy} className="underline" onClick={()=>refresh(n=>n+1)}>Tekrar dene</button></div>}
    {closed?<div className={panel}><h2 className="font-bold">{historyOnly?'Geçmiş Ödemelerim':'TamirHanem Cüzdan'}</h2><p>{historyOnly?'Ödeme geçmişi şu anda kapalı. Eski kayıtlarınız korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.':'Cüzdan özelliği şu anda kapalı. Mevcut krediniz korunuyor — ödeme sistemi yeniden açıldığında erişebileceksiniz.'}</p></div>:<>
      {!historyOnly&&balance&&<>
        <section className="rounded-3xl bg-gradient-to-br from-[#FFE17B] to-[#FFC507] p-6 text-[#353535]">
          <div className="flex justify-between font-bold">Cüzdan Kredisi<Wallet/></div>
          <strong className="my-3 block text-4xl">{money(balance.total)}</strong>
          <p className="text-sm">{balance.expiry&&balance.expiry.amount>0?money(balance.expiry.amount)+' kredi '+shortDate(balance.expiry.expiresAt)+' tarihinde sona erer':'Platform kredisi; nakde çevrilemez, randevu bedelinden düşülür'}</p>
        </section>
        <div className="grid grid-cols-2 gap-3">
          <div className={panel}>Kullanılabilir<strong className="block text-lg text-emerald-600">{money(balance.balance)}</strong></div>
          <div className={panel}><ShieldCheck className="inline" size={16}/> Blokeli (Güvence)<strong className="block text-lg text-blue-600">{money(balance.held)}</strong></div>
        </div>
      </>}
      {!historyOnly&&right&&credit!==null&&<Link href={'/profilim/randevular?appointmentId='+right.id} className="block rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-slate-700"><div className="flex justify-between gap-2"><strong>Telafi Randevu Kredisi</strong><strong className="text-emerald-700">{money(credit)}</strong></div><p>{right.all?'Tüm servislerde':right.service}</p>{right.deadline>0&&<p className="text-sm">Son kullanma: {new Date(right.deadline).toLocaleString('tr-TR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</p>}<p className="text-sm">{right.all?'Seçtiğin hizmetten bu tutar düşülür.':'Aynı hizmet ücretsiz; farklı hizmette bu tutar düşülür.'} Nakde çevrilmez.</p></Link>}
      {rows.length>0&&<section className={panel}>
        <p className="text-sm">Yüklenen {rows.length} işlemde tamamlanan hareketler</p>
        <div className="flex flex-wrap justify-between gap-2 font-semibold"><span>Giriş {total('giris')}</span><span>Çıkış {total('cikis')}</span></div>
      </section>}
      {historyOnly&&<section className="rounded-3xl bg-gradient-to-br from-[#FFE17B] to-[#FFC507] p-6 text-center text-[#353535]"><p className="font-bold">Toplam İşlem</p><strong className="block text-4xl">{rows.length}</strong><p className="text-sm">ödeme işlemi bulundu</p></section>}
      <h2 className="font-semibold">İşlem Geçmişi</h2>
      <div className="flex flex-wrap gap-2">{[['all','Tümü'],['giris','Giriş'],['cikis','Çıkış'],['HELD','Blokeli'],['PENDING','Bekleyen']].map(([key,label])=>
        <button key={key} aria-pressed={filter===key} className={'rounded-full px-3 py-2 text-sm '+(filter===key?'bg-[#FFC507] text-[#353535]':'border border-th-border/30')} onClick={()=>choose(key)}>{label}</button>)}</div>
      {!busy&&!error&&!rows.length&&<div className="py-6 text-center"><p className="font-bold">{historyOnly?'Henüz Ödeme Yok':'Henüz İşlem Yok'}</p><p className="text-sm opacity-70">{historyOnly?'Randevu oluşturduğunuzda ödeme geçmişiniz burada görünecek':'İlk randevunuzu oluşturduğunuzda işlem geçmişiniz burada görünecek'}</p></div>}
      {!busy&&!error&&rows.length>0&&!visible.length&&<p>Gösterilecek işlem bulunamadı.</p>}
      {visible.map(t=>{
        const appointmentId=historyOnly ? t.historyId || t.appointmentId : t.appointmentId || t.historyId
        const line=historyOnly?historyLine(t):{title:walletTitle(t),subtitle:walletSubtitle(t),prefix:t.type==='giris'?'+':'-'}
        // Internal "Manuel ..." notes are not shown, like mobile.
        const Icon = transactionIcon(t, historyOnly)
        const sub = line.subtitle || (/^manuel/i.test(t.description.trim()) || t.description === line.title ? '' : t.description)
        const tone=historyOnly?(line.prefix==='+'?tones.green:t.kind==='DEPOSIT_PAYMENT'?(t.provider==='WALLET'||t.provider==='MANUAL'?tones.blue:'text-amber-600'):tones.red):tones[amountTone(t)]
        return <article key={t.id} className={panel}>
        <div className="flex flex-wrap justify-between gap-2">
          <strong className="flex items-center gap-2"><Icon aria-hidden="true" size={20} className={tone}/>{line.title}</strong>
          <strong className={tone}>{line.prefix}{money(t.amount)}</strong>
        </div>
        {sub&&<p className="text-sm">{sub}</p>}
        {historyOnly&&t.reason&&!/^manuel/i.test(t.reason.trim())&&!sub.endsWith(t.reason)&&<p className="text-sm">{t.reason}</p>}
        <div className="flex flex-wrap justify-between gap-2 text-sm text-th-fg-muted">
          <time>{shortDate(t.createdAt)}</time>
          {appointmentId&&<Link className="underline" href={'/profilim/randevular?appointmentId='+appointmentId}>Randevu #{appointmentId}</Link>}
          <span className={'rounded-full px-2 py-0.5 text-xs font-semibold ' + (
            t.status === 'HELD' ? 'bg-blue-500/10 text-blue-600' :
            t.status === 'PENDING' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' :
            done.includes(t.status) ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
            ['FORFEITED','FAILED','CANCELLED'].includes(t.status) ? 'bg-red-500/10 text-red-600 dark:text-red-300' : ''
          )}>{historyOnly?state(t.status).toLocaleUpperCase('tr-TR'):state(t.status)}</span>
        </div>
      </article>})}
      {more&&!busy&&!error&&<button className="w-full rounded-xl border p-3" onClick={()=>next(n=>n+1)}>Daha fazla göster</button>}
    </>}
    {busy&&<p role="status">{historyOnly?'Ödeme geçmişi yükleniyor...':'Cüzdan yükleniyor...'}</p>}
  </div>
}
