'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Tag, MapPin, Car, Building2, Clock, CheckCircle, XCircle, Eye, X, MessageSquare } from 'lucide-react'
import { api, token, mobileButton } from '@/lib/mobil'
import type { OfferDetails } from '@/lib/pastOffer'
import { money } from '@/lib/paymentStatus'
import OfferInfo, { offerDay } from './OfferInfo'
import { useOfferHistory } from './useOfferHistory'

interface TeklifTalebi {
  id: number
  city: string
  district: string
  scope: string
  status: string
  notes: string
  createdAt: string
  serviceName: string
  serviceLocation: string
  serviceId: number | null
  categoryName: string
  vehicleInfo: string
  offerPrice?: number
  vehiclePlate: string
  details?: OfferDetails
  pastnote?: string
}

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; cls: string }> = {
  approved: {label:'Onaylandı',icon:CheckCircle,cls:'border-emerald-500/20 text-emerald-600'},
  bekliyor:    { label: 'Bekliyor',    icon: Clock,         cls: 'bg-amber-400/10 border-amber-400/20 text-amber-400' },
  gorusuldu:   { label: 'Görüşüldü',  icon: Eye,           cls: 'bg-sky-400/10 border-sky-400/20 text-sky-400' },
  tamamlandi:  { label: 'Tamamlandı', icon: CheckCircle,   cls: 'bg-emerald-400/10 border-emerald-400/20 text-emerald-400' },
  iptal:       { label: 'İptal',      icon: XCircle,       cls: 'bg-red-400/10 border-red-400/20 text-red-400' },
}

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  try {
    return new Date(dateStr).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch { return dateStr }
}

export default function TekliflerPage() {
  return <Suspense><OfferSession /></Suspense>
}

function OfferSession() {
  const router = useRouter()
  const history = useSearchParams().get('gecmis') === '1'
  const [session, setSession] = useState({ jwt: '', version: 0 })
  useEffect(() => {
    function read(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      const jwt = token()
      setSession(prev => jwt === prev.jwt ? prev : { jwt, version: prev.version + 1 })
      if (!jwt) router.replace('/')
    }
    read()
    window.addEventListener('storage', read)
    window.addEventListener('th-auth', read)
    return () => {
      window.removeEventListener('storage', read)
      window.removeEventListener('th-auth', read)
    }
  }, [router])
  return session.jwt ? <Offers key={session.version + '/' + history} jwt={session.jwt} history={history} /> : null
}

function OfferRating({id,jwt}:{id:number;jwt:string}) {
  const [rating,setRating]=useState<number|null|'error'>()
  const [revision,retry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const current=()=>!controller.signal.aborted && token()===jwt
    setRating(undefined)
    api('/api/user/ratings?scope=offer&appointmentId='+id,'GET',undefined,jwt,controller.signal)
      .then(result=>{
        if(result.success!==true || !(result.rating===null ||
          (Number.isInteger(result.rating)&&result.rating>=1&&result.rating<=5)))throw Error()
        if(current())setRating(result.rating)
      }).catch(()=>{if(current())setRating('error')})
    return ()=>controller.abort()
  },[id,jwt,revision])
  return <div role="status" className="text-sm text-th-fg-sub">
    {rating===undefined?'Değerlendirme kontrol ediliyor…':rating==='error'
      ? <>Değerlendirme alınamadı. <button type="button" className="underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></>
      :rating===null?'Randevu tamamlandıktan sonra değerlendirebilirsiniz.':`Puanınız: ${rating}/5`}
  </div>
}

function Offers({ jwt, history }: { jwt: string; history: boolean }) {
  const router = useRouter()
  const [revision, refresh] = useState(0)
  const actions = useOfferHistory(history ? 'history' : 'requests', 'user')
  const [teklifler, setTeklifler] = useState<TeklifTalebi[]>([])
  const [error, fail] = useState(false)
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<TeklifTalebi | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!detail || !node) return
    node.showModal()
    return () => node.close()
  }, [detail])

  useEffect(() => {
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && token() === jwt
    fail(false)
    setLoading(true)
    api('/api/user/offers' + (history ? '?gecmis=1' : ''), 'GET', undefined, jwt, controller.signal)
      .then(result => {
        if (!result.success || !Array.isArray(result.data)) throw Error()
        if (current()) setTeklifler(result.data)
      })
      .catch(() => { if (current()) fail(true) })
      .finally(() => { if (current()) setLoading(false) })
    return () => controller.abort()
  }, [jwt, history, revision])

  function hide(ids: number[]) {
    void actions.hide(ids, removed => {
      setTeklifler(rows => rows.filter(row => !row.details || !removed.has(row.id)))
      if (detail && removed.has(detail.id)) setDetail(null)
    })
  }
  function rebook(row: TeklifTalebi) {
    if (!row.serviceId || !row.details?.categoryId) return alert('Servis veya kategori bilgisi eksik.')
    if (!confirm((row.serviceName || 'Bu servis') + ' ile yeniden randevu almak ister misiniz?\nHizmet: ' + row.categoryName)) return
    router.push('/randevu?serviceId=' + row.serviceId + '&categoryId=' + row.details.categoryId + '&fromPastOffers=true')
  }

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16 animate-fade-in">
      <div className="max-w-3xl mx-auto px-4 py-6">

        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors duration-200 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
          Geri
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-brand-500/15 flex items-center justify-center">
            <Tag className="w-5 h-5 text-brand-500" />
          </div>
          <div>
            <h1 className="text-xl font-black text-th-fg">{history ? 'Geçmiş Tekliflerim' : 'Teklif Taleplerim'}</h1>
            <p className="text-xs text-th-fg-muted mt-0.5">{history ? 'Randevu saati geçmiş onaylı teklifler' : 'Servislere gönderdiğiniz teklif talepleri'}</p>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap justify-between gap-3 text-sm font-semibold">
          <button className="min-h-11 underline" disabled={loading || actions.busy} onClick={() => refresh(n => n + 1)}>
            {error ? 'Tekrar dene' : 'Yenile'}
          </button>
          {history && !loading && !error && teklifler.length > 1 && <button className="min-h-11 underline" disabled={actions.busy}
            onClick={() => hide(teklifler.filter(row => row.details).map(row => row.id))}>Tümünü geçmişten kaldır</button>}
        </div>
        <p role="status">{actions.busy ? 'Güncelleniyor…' : actions.message}</p>
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <div key={i} className="h-28 rounded-2xl bg-th-overlay/5 animate-pulse" />)}
          </div>
        ) : error ? <p role="alert">Teklifler alınamadı. Lütfen tekrar deneyin.</p> : teklifler.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20">
            <div className="w-16 h-16 rounded-full bg-brand-500/10 flex items-center justify-center mx-auto mb-4">
              <Tag className="w-8 h-8 text-brand-500/50" />
            </div>
            <h3 className="text-base font-bold text-th-fg mb-2">{history ? 'Geçmiş teklifiniz yok' : 'Henüz teklif talebi yok'}</h3>
            {!history && <p className="text-sm text-th-fg-muted mb-4">Servislerden fiyat teklifi almak için talepte bulunun.</p>}
            <button
              onClick={() => router.push(history ? '/randevu' : '/teklif-al')}
              className="btn-gold text-sm px-5 py-2.5"
            >
              {history ? 'Yeni Randevu Al' : 'Teklif Al'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {teklifler.map(t => {
              const sc = STATUS_CONFIG[t.status] || STATUS_CONFIG.bekliyor
              const Icon = sc.icon
              return (
                <div
                  key={(t.details ? 'appointment-' : 'request-') + t.id}
                  onClick={() => setDetail(t)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetail(t) } }}
                  role="button"
                  tabIndex={0}
                  className="glass-card rounded-2xl p-5 cursor-pointer border border-th-border/[0.06] hover:border-brand-500/20 transition-all duration-300 hover:-translate-y-1 hover:shadow-card group relative overflow-hidden"
                >
                  {/* Durum */}
                  <div className="flex items-center justify-between mb-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${sc.cls}`}>
                      <Icon className="w-3 h-3" />
                      {sc.label}
                    </span>
                    <span className="text-xs text-th-fg-muted">{t.details ? offerDay(t.details.completedAt || t.details.matched) : formatDate(t.createdAt)}</span>
                  </div>

                  {t.offerPrice != null && <p className="font-semibold">Teklif tutarı {money(t.offerPrice)}</p>}
                  {t.details?.total != null && <p>Tutar {money(t.details.total)}</p>}
                  {t.pastnote && <p className="line-clamp-2 break-words text-sm">{t.pastnote}</p>}
                  {/* Konum */}
                  <div className="flex items-center gap-2 mb-2">
                    <MapPin className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                    <span className="text-sm font-semibold text-th-fg truncate">
                      {t.city}{t.district ? ` / ${t.district}` : ''}
                    </span>
                  </div>

                  {/* Araç */}
                  {t.vehicleInfo && (
                    <div className="flex items-center gap-2 mb-2">
                      <Car className="w-3.5 h-3.5 text-th-fg-muted shrink-0" />
                      <span className="text-xs text-th-fg-sub truncate">
                        {t.vehicleInfo}{t.vehiclePlate ? ` • ${t.vehiclePlate}` : ''}
                      </span>
                    </div>
                  )}

                  {/* Servis / Kapsam */}
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-th-fg-muted shrink-0" />
                    <span className="text-xs text-th-fg-muted truncate">
                      {t.scope === 'single' && t.serviceName
                        ? t.serviceName
                        : 'Tüm servislerden teklif'}
                    </span>
                  </div>

                  {t.categoryName && (
                    <div className="mt-2.5 pt-2.5 border-t border-th-border/[0.06]">
                      <span className="text-xs bg-brand-500/10 text-brand-400 px-2 py-0.5 rounded-full">{t.categoryName}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Detay Modal */}
      {detail && (
        <dialog
          ref={dialog}
          className="m-auto max-h-[85dvh] w-[94vw] max-w-md overflow-y-auto rounded-2xl bg-th-bg text-th-fg backdrop:bg-black/60"
          aria-label="Teklif Talebi Detayı"
          onClick={e => { if (e.target === e.currentTarget) setDetail(null) }}
          onCancel={() => setDetail(null)}
        >
          <div className="rounded-2xl w-full max-w-md shadow-card">
            <div className="flex items-center justify-between p-5 border-b border-th-border/[0.08]">
              <h3 className="text-lg font-bold text-th-fg">Teklif Talebi Detayı</h3>
              <button
                onClick={() => setDetail(null)}
                aria-label="Kapat"
                className="w-8 h-8 rounded-full bg-th-overlay/5 flex items-center justify-center text-th-fg-muted hover:text-th-fg transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detail.details ? <div className="p-5 space-y-3 break-words">
              <h4 className="font-bold">{detail.serviceName} · {detail.categoryName || 'Hizmet'}</h4>
              <p>Teklif Fiyatı <strong>{money(detail.offerPrice)}</strong></p>
              <OfferRating key={detail.id} id={detail.id} jwt={jwt}/>
              {detail.pastnote && <p>{detail.pastnote}</p>}
              <OfferInfo info={detail.details} name={detail.serviceName} category={detail.categoryName} note={detail.notes} />
              <div className="flex flex-wrap gap-3">
                <button type="button" className={mobileButton} disabled={actions.busy} onClick={() => rebook(detail)}>Yeniden Randevu Al</button>
                <button type="button" className="min-h-11 text-sm underline" disabled={actions.busy} onClick={() => hide([detail.id])}>Geçmişten kaldır</button>
              </div>
              <p role="status">{actions.busy ? 'Güncelleniyor…' : actions.message}</p>
            </div> : <div className="p-5 space-y-1">
              {[
                { label: 'Durum', value: (() => { const sc = STATUS_CONFIG[detail.status] || STATUS_CONFIG.bekliyor; const Icon = sc.icon; return <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${sc.cls}`}><Icon className="w-3 h-3" />{sc.label}</span> })() },
                ...(detail.offerPrice != null ? [{label:'Teklif tutarı',value:detail.offerPrice.toLocaleString('tr-TR') + ' ₺'}] : []),
                { label: 'Konum', value: `${detail.city}${detail.district ? ` / ${detail.district}` : ''}` },
                { label: 'Kapsam', value: detail.scope === 'single' ? 'Tek servis' : 'Tüm servisler' },
                ...(detail.serviceName ? [{ label: 'Servis', value: detail.serviceName }] : []),
                ...(detail.categoryName ? [{ label: 'Kategori', value: detail.categoryName }] : []),
                ...(detail.vehicleInfo ? [{ label: 'Araç', value: `${detail.vehicleInfo}${detail.vehiclePlate ? ` (${detail.vehiclePlate})` : ''}` }] : []),
                { label: 'Tarih', value: formatDate(detail.createdAt) },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between py-3 border-b border-th-border/[0.06] last:border-0">
                  <span className="text-sm text-th-fg-muted">{row.label}</span>
                  <span className="text-sm font-semibold text-th-fg text-right">{row.value}</span>
                </div>
              ))}

              {detail.notes && (
                <div className="pt-3">
                  <div className="flex items-center gap-2 mb-2">
                    <MessageSquare className="w-3.5 h-3.5 text-brand-400" />
                    <span className="text-sm font-bold text-th-fg">Notlar</span>
                  </div>
                  <p className="text-sm text-th-fg-muted leading-relaxed bg-th-overlay/5 rounded-xl p-3">{detail.notes}</p>
                </div>
              )}
            </div>}
          </div>
        </dialog>
      )}
    </div>
  )
}
