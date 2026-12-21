'use client'
import Link from 'next/link'
import { PaymentDialog, type PaymentCard } from '../profilim/randevular/PaymentStatus'
import { money as formatMoney, stepTime } from '@/lib/paymentStatus'
import ReportReview from '@/components/ReportReview'
import { useEffect, useMemo, useState } from 'react'
import { api, panel } from '@/lib/mobil'
import { SCENARIO_LABELS, settlementStatus, settlementTotals, visibleSettlements } from '@/lib/earningsRules'
type Person = {name?:string|null; surname?:string|null; username?:string|null; avatar?: {data?: {attributes?: {url?:string}}|null; url?:string}|null}
type Visit = PaymentCard & {serviceId?:number; serviceItems?: {name:string; price:number}[]}
const personName = (p?: Person|null) => [p?.name, p?.surname].filter(Boolean).join(' ').trim() || p?.username || 'Müşteri'
type Entry = { visit?: Visit | null; komisyon_orani?:number; user?: {data?: {id:number; attributes?: Person} | null}; id: number; value?: number; comment?: string; createdAt?: string; odenen_tutar?: number; platform_komisyonu?: number; servis_payi?: number; kullanici_iade?: number; odeme_durumu?: string; durum?: string; senaryo?: string; odeme_kanali?: string | null; sgate_released_at?: string | null; odeme_tarihi?: string | null; tamamlandi_at?: string | null; platform_kredi_faturasi?: boolean; attributes?: Entry }
export default function BusinessRecords({id, kind, accountId, appointments, revision = 0}: {revision?:number; appointments?:Visit[]; accountId?:number; id: number; kind: 'reviews' | 'settlements'}) {
 const visits = useMemo(() => new Map((appointments || []).filter(a => a.serviceId === id).map(a => [a.id,a])),[appointments,id])
 const [rows,setRows] = useState<Entry[]>([]), [error,setError] = useState(''), [loading,setLoading] = useState(true), [filter,setFilter] = useState('all')
 const [blocking, setBlocking] = useState(false)
 const [notice, setNotice] = useState('')
 async function block(target: number) {
   if (blocking || !accountId || target === accountId || !Number.isSafeInteger(target) || target < 1) return
   if (!window.confirm('Bu kullanıcı engellensin mi? Tüm işletmelerinizde bu kişinin içerikleri sizden gizlenecek.')) return
   setBlocking(true)
   setNotice('')
   try {
     const result = await api('kullanici-engelleri', 'POST', { kullaniciId: target })
     if (result.ok !== true) throw Error('Engelleme doğrulanamadı.')
     setRows(current => current.filter(row => row.user?.data?.id !== target))
     setNotice('Kullanıcı engellendi. Engeli gizlilik ayarlarından kaldırabilirsiniz.')
   } catch (e) {
     setNotice(e instanceof Error ? e.message : 'Engelleme başarısız.')
   } finally {
     setBlocking(false)
   }
 }
 useEffect(() => {
   let active = true
   setLoading(true)
   setError('')
   setRows([])
   setFilter('all')
   async function load() {
     const all: Entry[] = []
     const seen = new Set<number>()
     for (let page = 1; active; page++) {
       if (page > 9999) throw Error('Kayıt sınırı aşıldı.')
       const r = await api('business-' + kind + '/' + id + '/' + page)
       if (!active) return
       const entries: Entry[] = r.data
       if (!Array.isArray(entries)) throw Error('Geçersiz kayıt yanıtı.')
       const previous = all.length
       for (const entry of entries) {
         if (seen.has(entry.id)) continue
         seen.add(entry.id)
         all.push({ ...entry, ...entry.attributes })
       }
       if (kind === 'reviews' ? entries.length < 100 : page >= Number(r.meta?.pagination?.pageCount || 1)) break
       if (all.length === previous) throw Error('Kayıt sayfası tekrarladı.')
     }
     if (active) setRows(kind === 'settlements' ? visibleSettlements(all) : all)
   }
   load().catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
   return () => { active = false }
 }, [id,kind,revision])
 const money = (v?:number) => v == null ? '-' : Number(v).toLocaleString('tr-TR',{style:'currency',currency:'TRY'})
 const status = (r: Entry) => settlementStatus(r as Parameters<typeof settlementStatus>[0])
 const totals = settlementTotals(rows as Parameters<typeof settlementTotals>[0])
 const visible = rows.filter(r=>filter==='all' || (kind==='reviews'?String(r.value)===filter:status(r).label===filter))
 const sum = (key: 'odenen_tutar'|'platform_komisyonu'|'servis_payi'|'kullanici_iade') => rows.reduce((n,r)=>n+Number(r[key] || 0),0)
 return <section className={panel}><h2 className="font-bold">{kind==='reviews'?'Müşteri Yorumları':'Mali Hesaplaşmalar'}</h2>{notice && <p role="status">{notice}</p>}{!loading && !error && <><div className="grid grid-cols-2 gap-2">{kind==='reviews'?<><p>Ortalama: {rows.length?(rows.reduce((n,r)=>n+Number(r.value||0),0)/rows.length).toFixed(1):'-'}/5</p><p>{rows.length} yorum</p>{[5,4,3,2,1].map(n=><p key={n}>{n} / 5: {rows.filter(r=>r.value===n).length}</p>)}</>:<><p>Toplam Hakediş: <strong>{money(totals.total)}</strong></p><p>Aktarım Bekleyen: {money(totals.pending)}</p><p>Aktarılan: {money(totals.paid)}</p><p>Platform komisyonu: {money(totals.commission)}</p><p>Toplam tahsilat: {money(sum('odenen_tutar'))}</p><p>İade: {money(sum('kullanici_iade'))}</p></>}</div><small>{rows.length} kayıt için</small><select aria-label="Filtre" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tümü</option>{(kind==='reviews'?['5','4','3','2','1']:Array.from(new Set(rows.map(r=>status(r).label)))).map(v=><option key={v} value={v}>{v}</option>)}</select></>}{loading?<p>Yükleniyor...</p>:error?<p role="alert">{error}</p>:!visible.length?<p>Kayıt bulunamadı.</p>:visible.map(r=><article className="border-b border-th-border/30 py-2" key={r.id}>{kind==='reviews'?<><strong>{personName(r.user?.data?.attributes)} · {r.value}/5</strong><p>{r.comment}</p>{accountId && r.user?.data?.id !== accountId && <ReportReview id={r.id} />}
 {accountId && r.user?.data?.id && r.user.data.id !== accountId &&
   <button type="button" className="min-h-11 underline" disabled={blocking}
     onClick={() => block(Number(r.user?.data?.id))}>Kullanıcıyı engelle</button>}
 </>:<SettlementCard row={r} visit={r.visit ? visits.get(r.visit.id) ?? r.visit : null} />}
 {kind === 'reviews' && <small>{r.createdAt?.slice(0,10)}</small>}</article>)}</section>
}

function SettlementCard({ row, visit }: { row: Entry; visit: Visit | null }) {
  const [payment, showPayment] = useState(false)
  const [expanded, expand] = useState(false)
  const status = settlementStatus(row)
  const share = Math.max(0, Number(row.servis_payi) || 0)
  const credit = row.platform_kredi_faturasi
  const rate = Number(row.komisyon_orani)
  const car = [visit?.vehicleBrand, visit?.vehicleModel, visit?.vehiclePlate].filter(Boolean).join(' ')
  const slot = [visit?.appointmentDate?.slice(0,10).split('-').reverse().join('.'), visit?.timeSlot].filter(Boolean).join(' · ')
  const method = visit?.paymentMethod ?? (credit ? 'wallet' : 'card')
  const paidAt = stepTime(row.odeme_tarihi || row.sgate_released_at)
  return <div className="space-y-3 py-2" data-settlement={row.id}>
    <div className="flex flex-wrap justify-between gap-2">
      <strong className={status.paid ? 'text-emerald-600' : ''}>{status.label}</strong>
      <span>{SCENARIO_LABELS[row.senaryo || ''] || row.senaryo || 'Tamamlandı'}</span>
    </div>
    {visit && <div>
      <strong>{visit.customerName || 'Müşteri'} · Randevu #{visit.id}</strong>
      <p>{car || slot}</p>
      <p>{visit.serviceItems?.[0]?.name || visit.services?.[0]}</p>
    </div>}
    {share > 0 ? <dl className="space-y-1 text-sm tabular-nums">
      <div className="flex justify-between gap-2"><dt>Müşterinin ödediği</dt><dd>{formatMoney(row.odenen_tutar)}</dd></div>
      {Number(row.kullanici_iade)>0 && <div className="flex justify-between gap-2"><dt>Müşteriye iade</dt><dd>− {formatMoney(row.kullanici_iade)}</dd></div>}
      <div className="flex justify-between gap-2"><dt>{credit ? 'Kredi farkı' : 'Platform payı' + (rate>0 ? ' (%'+rate.toLocaleString('tr-TR',{maximumFractionDigits:1})+')' : '')}</dt><dd>− {formatMoney(row.platform_komisyonu)}</dd></div>
      <div className="flex justify-between gap-2 font-bold"><dt>{credit ? 'Fatura tutarınız (KDV dahil)' : status.paid ? 'Hesabınıza geçen' : 'Net hakediş'}</dt><dd>{formatMoney(share)}</dd></div>
    </dl> : <p>Bu kayıttan ödeme yok.</p>}
    {status.meta && <p className="text-sm">{status.meta}</p>}
    <div className="flex flex-wrap gap-3">
      <button type="button" className="min-h-11 rounded-xl bg-[#FFC507] px-3 text-sm font-semibold text-[#353535] disabled:opacity-50" disabled={!visit} onClick={()=>showPayment(true)}>Ödeme durumu</button>
      {visit ? <Link className="inline-flex min-h-11 items-center underline" href={'/profilim/randevular?appointmentId='+visit.id}>Randevuyu aç</Link> : <button disabled>Randevuyu aç</button>}
    </div>
    <div className="flex flex-wrap justify-between gap-2 text-sm">
      <button type="button" aria-expanded={expanded} onClick={()=>expand(v=>!v)}>{expanded?'Detayları gizle':'Detayları gör'}</button>
      <small>{paidAt ? 'Ödeme '+paidAt : row.createdAt?.slice(0,10)}</small>
    </div>
    {expanded && <div className="rounded-xl bg-th-overlay/5 p-3 text-sm">
      <p>Hesaplaşma #{row.id}</p>
      {visit?.serviceItems?.map((item,index)=><p key={index}>{item.name} · {item.price>0 ? formatMoney(item.price) : 'Ücretsiz'}</p>)}
      {slot && <p>Randevu · {slot}</p>}
      {car && <p>Araç · {car}</p>}
      {visit?.customerPhone && <p>Telefon · {visit.customerPhone}</p>}
      <p>Ödeme · {method==='wallet'?'Platform kredisi':method==='card'?'Kart':'Serviste'}</p>
    </div>}
    {payment && visit && <PaymentDialog a={visit} role="servis" onClose={()=>showPayment(false)} />}
  </div>
}
