'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  MciAlertCircleOutline, MciCalendar, MciCalendarPlus, MciCalendarRefresh, MciCarSide, MciCashMultiple, MciCashRemove, MciCheckCircle, MciClock, MciClose,
  MciCloseCircle, MciDeleteAlert, MciDeleteSweep, MciEyeOutline, MciMapMarker, MciNoteEdit, MciNoteTextOutline, MciRefresh, MciStore,
} from '@/components/icons/mobil'
import { api, token, field } from '@/lib/mobil'
import { applyOfferField, completedDateInput, completedDateParts, daysInMonth, OFFER_FIELD_TEXT, OFFER_MONTHS,
  offerPickerYears, offerUpdateError, paymentAmountInput, saveOfferField, storedUserId, type OfferDetails, type OfferField } from '@/lib/pastOffer'
import { money } from '@/lib/paymentStatus'
import OfferDialog from './OfferDialog'
import { offerDay } from '../../teklifler/OfferInfo'
import PastOfferCard from './PastOfferCard'
import PanelPage from '@/components/panel/PanelPage'
import { useGoBack } from '@/components/panel/useGoBack'
import { Loader } from '@/components/shared/Loader'

export type OfferRow = {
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
  serviceImage?: string
  serviceRating?: number | null
}

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; cls: string }> = {
  approved: {label:'Onaylandı',icon:MciCheckCircle,cls:'border-emerald-500/20 text-emerald-600'},
  bekliyor:    { label: 'Bekliyor',    icon: MciClock,         cls: 'bg-amber-400/10 border-amber-400/20 text-amber-400' },
  gorusuldu:   { label: 'Görüşüldü',  icon: MciEyeOutline,           cls: 'bg-sky-400/10 border-sky-400/20 text-sky-400' },
  tamamlandi:  { label: 'Tamamlandı', icon: MciCheckCircle,   cls: 'bg-emerald-400/10 border-emerald-400/20 text-emerald-400' },
  iptal:       { label: 'İptal',      icon: MciCloseCircle,       cls: 'bg-red-400/10 border-red-400/20 text-red-400' },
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
  const history = useSearchParams().get('gecmis') === '1'
  const [session, setSession] = useState({ jwt: '', version: 0 })
  useEffect(() => {
    function read(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      const jwt = token()
      setSession(prev => jwt === prev.jwt ? prev : { jwt, version: prev.version + 1 })
    }
    read()
    window.addEventListener('storage', read)
    window.addEventListener('th-auth', read)
    return () => {
      window.removeEventListener('storage', read)
      window.removeEventListener('th-auth', read)
    }
  }, [])
  return session.jwt ? <Offers key={session.version + '/' + history} jwt={session.jwt} history={history} /> : null
}

function Offers({ jwt, history }: { jwt: string; history: boolean }) {
  const router = useRouter(); const back = useGoBack()
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const [teklifler, setTeklifler] = useState<OfferRow[]>([])
  const [error, fail] = useState(false)
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<OfferRow | null>(null)
  const [savedRating, setSavedRating] = useState(0)
  const [rebookTarget, setRebookTarget] = useState<OfferRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<OfferRow | null>(null)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  const [noteTarget, setNoteTarget] = useState<OfferRow | null>(null)
  const [note, setNote] = useState('')
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteError, setNoteError] = useState('')
  const [notice, setNotice] = useState('')
  const [dateTarget, setDateTarget] = useState<OfferRow | null>(null)
  const [picker, setPicker] = useState({ day: 1, month: 0, year: 2000 })
  const [dateBusy, setDateBusy] = useState(false)
  const [dateError, setDateError] = useState('')
  const [amountTarget, setAmountTarget] = useState<OfferRow | null>(null)
  const [amount, setAmount] = useState('')
  const [amountBusy, setAmountBusy] = useState(false)
  const [amountError, setAmountError] = useState('')
  const [toast, setToast] = useState('')
  const [given, setGiven] = useState<Record<number, number> | null>(null)
  const [ratingsFailed, setRatingsFailed] = useState(false)
  const [ratingsRevision, retryRatings] = useState(0)
  const [expanded, setExpanded] = useState<number | null>(null)
  const userId = storedUserId(window.localStorage.getItem('th_user')) || 0
  const dialog = useRef<HTMLDialogElement>(null)
  const detailOpen = !!detail
  useEffect(() => {
    const node = dialog.current
    if (!detailOpen || !node) return
    node.showModal()
    return () => node.close()
  }, [detailOpen, detail?.id])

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

  useEffect(() => {
    if (!history) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && token() === jwt
    setRatingsFailed(false)
    setGiven(null)
    // One request for the whole list (mobile asks per offer); the server answers only valid own ratings.
    api('/api/user/ratings', 'GET', undefined, jwt, controller.signal)
      .then(result => {
        if (!result.success || !Array.isArray(result.data)) throw Error()
        const rated: Record<number, number> = {}
        for (const row of result.data) {
          const id = Number(row.appointmentId), value = Number(row.rating)
          if (Number.isSafeInteger(id) && id > 0 && Number.isInteger(value) && value >= 1 && value <= 5 && !(id in rated)) rated[id] = value
        }
        if (current()) setGiven(rated)
      })
      .catch(() => { if (current()) setRatingsFailed(true) })
    return () => controller.abort()
  }, [jwt, history, revision, ratingsRevision])

  // Mobile PastOffers.tsx 769-771, 867-869: the done text shows for three seconds.
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  async function hide(ids: number[]) {
    if (pending.current || token() !== jwt) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    const current = () => token() === jwt && !controller.signal.aborted
    const removed = new Set<number>()
    for (const id of new Set(ids)) {
      if (!current()) return
      try {
        const result = await api('appointments/' + id + '/hide-history', 'POST', { scope: 'user' }, jwt,
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
        if (result.success === true && result.hiddenField === 'hidden_by_user' && Number(result.data?.id) === id) removed.add(id)
      } catch { /* Count only confirmed writes. */ }
    }
    pending.current = null
    setBusy(false)
    if (!current()) return
    const hidden = removed.size
    setTeklifler(rows => rows.filter(row => !row.details || !removed.has(row.id)))
    if (detail && removed.has(detail.id)) setDetail(null)
    setNotice(hidden + ' teklif geçmişten kaldırıldı.' + (ids.length - hidden ? ' ' + (ids.length - hidden) + ' işlem doğrulanamadı. Listeyi yenileyin.' : ''))
  }
  function startNote(row: OfferRow) { setNote(row.pastnote || ''); setNoteError(''); setNoteTarget(row) }
  async function saveNote() {
    const value = note.trim()
    if (noteBusy || token() !== jwt) return
    if (!noteTarget || !value) return setNoteError('Lütfen bir not girin.')
    if (value.length > 500) return setNoteError('Not en fazla 500 karakter olabilir.')
    setNoteBusy(true); setNoteError('')
    try {
      const result = await api('appointment-note/' + noteTarget.id, 'PUT', { data: { pastnote: value } }, jwt, AbortSignal.timeout(15000))
      if (token() !== jwt) return
      if (result.ok !== true) throw Error(result.message || 'Not kaydı doğrulanamadı.')
      setTeklifler(rows => rows.map(row => row.details && row.id === noteTarget.id ? { ...row, pastnote: value } : row))
      setDetail(prev => prev && prev.id === noteTarget.id ? { ...prev, pastnote: value } : prev)
      setNoteTarget(null)
    } catch (error) { setNoteError(error instanceof Error ? error.message : 'Not kaydedilemedi.') }
    finally { setNoteBusy(false) }
  }
  // The same path and method as the note; the proxy forwards {data:{field}} to PUT /appointments/:id.
  function putField(id: number, field: OfferField, value: string | number) {
    return saveOfferField(id, field, value, (path, method, body) => api(path, method, body, jwt, AbortSignal.timeout(15000)))
  }
  function startDateEdit(row: OfferRow) { setPicker(completedDateParts(row.details?.completed)); setDateError(''); setDateTarget(row) }
  function pickerMonth(month: number) { setPicker(prev => ({ ...prev, month, day: Math.min(prev.day, daysInMonth(prev.year, month)) })) }
  function pickerYear(year: number) { setPicker(prev => ({ ...prev, year, day: Math.min(prev.day, daysInMonth(year, prev.month)) })) }
  async function saveDate() {
    if (!dateTarget || dateBusy || token() !== jwt) return
    const value = completedDateInput(picker.day, picker.month, picker.year)
    if (!value) return setDateError('Geçersiz Tarih')
    setDateBusy(true); setDateError('')
    const target = dateTarget
    try {
      const saved = await putField(target.id, 'CompletedDate', value)
      if (token() !== jwt) return
      setTeklifler(rows => applyOfferField(rows, saved.id, saved.field, saved.value))
      setDateTarget(null)
      setToast(OFFER_FIELD_TEXT.CompletedDate.done)
    } catch (error) { setDateError(error instanceof Error && error.message ? error.message : offerUpdateError(null)) }
    finally { setDateBusy(false) }
  }
  function startAmountEdit(row: OfferRow) {
    // PastOffers.tsx 1503-1504: the input opens on the saved amount, empty when there is none.
    setAmount(row.details?.payment != null ? String(row.details.payment) : ''); setAmountError(''); setAmountTarget(row)
  }
  async function saveAmount() {
    if (!amountTarget || amountBusy || token() !== jwt) return
    const value = paymentAmountInput(amount)
    if (value === null) return setAmountError('Lütfen bir tutar girin.')
    setAmountBusy(true); setAmountError('')
    const target = amountTarget
    try {
      const saved = await putField(target.id, 'PaymentHistory', value)
      if (token() !== jwt) return
      setTeklifler(rows => applyOfferField(rows, saved.id, saved.field, saved.value))
      setAmountTarget(null); setAmount('')
      setToast(OFFER_FIELD_TEXT.PaymentHistory.done)
    } catch (error) { setAmountError(error instanceof Error && error.message ? error.message : offerUpdateError(null)) }
    finally { setAmountBusy(false) }
  }
  function rebook(row: OfferRow) {
    if (!row.serviceId || !row.details?.categoryId) return
    router.push('/randevu?serviceId=' + row.serviceId + '&categoryId=' + row.details.categoryId + '&fromPastOffers=true')
  }

  return (
    <div className="bg-th-bg animate-fade-in">
      <PanelPage variant="list" title={history ? 'Geçmiş Teklifler' : 'Teklif Taleplerim'} back onBack={back}
        subtitle={history ? 'Aldığınız ve verdiğiniz teklifler' : 'Servislere gönderdiğiniz teklif talepleri'}>
        <div className="mb-3 flex flex-wrap justify-between gap-3 text-sm lg:pt-2 lg:text-base font-semibold">
          <button className="inline-flex min-h-11 items-center gap-1.5 underline lg:min-h-12" disabled={loading || busy} onClick={() => refresh(n => n + 1)}>
            <MciRefresh aria-hidden className="size-4 lg:hidden" />{error ? 'Tekrar dene' : 'Yenile'}
          </button>
          {history && !loading && !error && teklifler.length > 0 && <button className="inline-flex min-h-11 items-center gap-1.5 underline max-lg:text-red-600 lg:min-h-12" disabled={busy}
            onClick={() => setDeleteAllOpen(true)}><MciDeleteSweep aria-hidden className="size-5 lg:hidden" />Tümünü geçmişten kaldır</button>}
        </div>
        <p role="status">{busy ? <Loader size="small" label="Güncelleniyor…" status={false} /> : toast || notice}</p>
        {history && ratingsFailed && <p role="alert" className="text-sm lg:text-base text-th-fg-sub">
          Değerlendirme alınamadı. <button type="button" className="min-h-11 lg:min-h-12 underline" onClick={() => retryRatings(n => n + 1)}>Tekrar dene</button>
        </p>}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <div key={i} className="h-28 rounded-2xl bg-th-overlay/5 animate-pulse" />)}
          </div>
        ) : error ? <div className="max-lg:py-12 max-lg:text-center"><MciAlertCircleOutline aria-hidden className="mx-auto mb-4 size-16 text-red-500 lg:hidden" /><p role="alert">Teklifler alınamadı. Lütfen tekrar deneyin.</p></div> : teklifler.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20 max-lg:border-transparent max-lg:bg-white max-lg:p-[30px] dark:max-lg:bg-th-overlay/5">
            <div className="w-16 h-16 flex items-center justify-center mx-auto mb-4 max-lg:mb-5">
              <MciCashRemove className="size-[60px] text-[#FBC300] lg:size-12 lg:text-th-fg" />
            </div>
            <h3 className="text-xl lg:text-base font-bold text-th-fg mb-2">{history ? 'Geçmiş Teklif Yok' : 'Henüz teklif talebi yok'}</h3>
            {history && <p className="mb-6 text-sm leading-5 text-th-fg-sub lg:hidden">Henüz tamamlanmış teklif bazlı randevunuz bulunmamaktadır.</p>}
            {!history && <p className="text-sm lg:text-base text-th-fg-sub lg:text-th-fg-muted mb-4">Servislerden fiyat teklifi almak için talepte bulunun.</p>}
            <button
              onClick={() => router.push(history ? '/randevu' : '/teklif-al')}
              className="btn-gold gap-2 text-sm lg:text-base px-5 py-2.5 max-lg:rounded-[14px] max-lg:py-3.5 max-lg:text-[15px]"
            >
              <MciCalendarPlus aria-hidden className="size-5 lg:hidden" />
              {history ? 'Yeni Randevu Oluştur' : 'Teklif Al'}
            </button>
          </div>
        ) : (
          <div className={history ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
            {history ? teklifler.map(t => <PastOfferCard key={'appointment-' + t.id} row={t} userId={userId} given={given} busy={busy}
              expanded={expanded === t.id} onToggle={() => setExpanded(expanded === t.id ? null : t.id)}
              onRated={value => { setGiven(prev => ({ ...prev, [t.id]: value })); setSavedRating(value) }}
              onNote={() => startNote(t)} onRebook={() => setRebookTarget(t)} onDelete={() => setDeleteTarget(t)}
              onEditDate={() => startDateEdit(t)} onEditPayment={() => startAmountEdit(t)} />) : teklifler.map(t => {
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
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs lg:text-sm font-bold border ${sc.cls}`}>
                      <Icon className="w-3 h-3" />
                      {sc.label}
                    </span>
                    <span className="text-xs lg:text-sm text-th-fg-muted">{t.details ? offerDay(t.details.completedAt || t.details.matched) : formatDate(t.createdAt)}</span>
                  </div>

                  {t.offerPrice != null && <p className="font-semibold">Teklif Fiyatı {money(t.offerPrice)}</p>}
                  {t.details?.total != null && <p>Tutar {money(t.details.total)}</p>}
                  {t.pastnote && <p className="line-clamp-2 break-words text-sm lg:text-base">{t.pastnote}</p>}
                  {/* Konum */}
                  <div className="flex items-center gap-2 mb-2">
                    <MciMapMarker className="w-3.5 h-3.5 shrink-0 text-th-fg" />
                    <span className="text-sm lg:text-base font-semibold text-th-fg truncate">
                      {t.city}{t.district ? ` / ${t.district}` : ''}
                    </span>
                  </div>

                  {/* Araç */}
                  {t.vehicleInfo && (
                    <div className="flex items-center gap-2 mb-2">
                      <MciCarSide className="w-3.5 h-3.5 text-th-fg-muted shrink-0" />
                      <span className="text-xs lg:text-sm text-th-fg-sub truncate">
                        {t.vehicleInfo}{t.vehiclePlate ? ` • ${t.vehiclePlate}` : ''}
                      </span>
                    </div>
                  )}

                  {/* Servis / Kapsam */}
                  <div className="flex items-center gap-2">
                    <MciStore className="w-3.5 h-3.5 text-th-fg-muted shrink-0" />
                    <span className="text-xs lg:text-sm text-th-fg-muted truncate">
                      {t.scope === 'single' && t.serviceName
                        ? t.serviceName
                        : 'Tüm servislerden teklif'}
                    </span>
                  </div>

                  {t.categoryName && (
                    <div className="mt-2.5 pt-2.5 border-t border-th-border/[0.06]">
                      <span className="text-xs lg:text-sm bg-brand-500/10 text-brand-400 px-2 py-0.5 rounded-full">{t.categoryName}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </PanelPage>

      {/* Legacy web request detail; past offers expand inside their card. */}
      {detail && !history && (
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
                <MciClose className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-1">
              {[
                { label: 'Durum', value: (() => { const sc = STATUS_CONFIG[detail.status] || STATUS_CONFIG.bekliyor; const Icon = sc.icon; return <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs lg:text-sm font-bold border ${sc.cls}`}><Icon className="w-3 h-3" />{sc.label}</span> })() },
                ...(detail.offerPrice != null ? [{label:'Teklif Fiyatı',value:detail.offerPrice.toLocaleString('tr-TR') + ' ₺'}] : []),
                { label: 'Konum', value: `${detail.city}${detail.district ? ` / ${detail.district}` : ''}` },
                { label: 'Kapsam', value: detail.scope === 'single' ? 'Tek servis' : 'Tüm servisler' },
                ...(detail.serviceName ? [{ label: 'Servis', value: detail.serviceName }] : []),
                ...(detail.categoryName ? [{ label: 'Kategori', value: detail.categoryName }] : []),
                ...(detail.vehicleInfo ? [{ label: 'Araç', value: `${detail.vehicleInfo}${detail.vehiclePlate ? ` (${detail.vehiclePlate})` : ''}` }] : []),
                { label: 'Tarih', value: formatDate(detail.createdAt) },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between py-3 border-b border-th-border/[0.06] last:border-0">
                  <span className="text-sm lg:text-base text-th-fg-muted">{row.label}</span>
                  <span className="text-sm lg:text-base font-semibold text-th-fg text-right">{row.value}</span>
                </div>
              ))}

              {detail.notes && (
                <div className="pt-3">
                  <div className="flex items-center gap-2 mb-2">
                    <MciNoteTextOutline className="w-3.5 h-3.5 text-th-fg" />
                    <span className="text-sm lg:text-base font-bold text-th-fg">Notlar</span>
                  </div>
                  <p className="text-sm lg:text-base text-th-fg-muted leading-relaxed bg-th-overlay/5 rounded-xl p-3">{detail.notes}</p>
                </div>
              )}
            </div>
          </div>
        </dialog>
      )}
      {savedRating > 0 && <OfferDialog title="Değerlendirme Kaydedildi!" icon={<MciCheckCircle className="size-[60px] text-emerald-500" />} confirmLabel="Tamam" cancelLabel=""
        message={savedRating + ' yıldızlık değerlendirmeniz başarıyla kaydedildi.'}
        onConfirm={() => setSavedRating(0)} onClose={() => setSavedRating(0)} />}
      {rebookTarget && <OfferDialog title="Yeniden Randevu Al" icon={<MciCalendarRefresh className="size-12 text-[#FBC300]" />} confirmLabel="Randevu Al" disabled={!rebookTarget.serviceId || !rebookTarget.details?.categoryId}
        message={(rebookTarget.serviceName || 'Bu servis') + ' ile yeniden randevu almak ister misiniz?'}
        onConfirm={() => { rebook(rebookTarget); setRebookTarget(null) }} onClose={() => setRebookTarget(null)}>
        <dl className="space-y-2 rounded-xl bg-th-overlay/5 p-3 text-sm lg:text-base">
          <div className="flex justify-between gap-3"><dt>Servis:</dt><dd>{rebookTarget.serviceName || 'Bilinmeyen'}</dd></div>
          <div className="flex justify-between gap-3"><dt>Hizmet:</dt><dd>{rebookTarget.categoryName || 'Bilinmeyen'}</dd></div>
        </dl>
        {(!rebookTarget.serviceId || !rebookTarget.details?.categoryId) && <p role="alert">Servis veya kategori bilgisi eksik.</p>}
      </OfferDialog>}
      {deleteTarget && <OfferDialog title="Randevuyu Sil" icon={<MciDeleteAlert className="size-12 text-red-500" />} confirmLabel="Sil" destructive busy={busy}
        message="Bu randevuyu geçmişinizden silmek istediğinizden emin misiniz? Bu işlem geri alınamaz."
        onConfirm={() => { const target = deleteTarget; setDeleteTarget(null); void hide([target.id]) }}
        onClose={() => setDeleteTarget(null)} />}
      {deleteAllOpen && <OfferDialog title="Tüm Geçmişi Sil" icon={<MciDeleteSweep className="size-12 text-red-500" />} confirmLabel="Hepsini Sil" destructive busy={busy}
        message={'Tüm teklif bazlı randevu geçmişinizi (' + teklifler.filter(row => row.details).length + ' randevu) silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.'}
        onConfirm={() => { setDeleteAllOpen(false); void hide(teklifler.filter(row => row.details).map(row => row.id)) }}
        onClose={() => setDeleteAllOpen(false)} />}
      {noteTarget && <OfferDialog title={noteTarget.pastnote ? 'Notu Düzenle' : 'Not Ekle'} icon={<MciNoteEdit className="size-12 text-blue-500" />} confirmLabel="Kaydet"
        busy={noteBusy} disabled={!note.trim()} message="Bu randevuya özel notunuzu ekleyin"
        onConfirm={() => void saveNote()} onClose={() => setNoteTarget(null)}>
        <textarea className={field + ' lg:min-h-12 lg:text-base'} aria-label="Not" maxLength={500} value={note} disabled={noteBusy}
          onChange={e => setNote(e.target.value)} placeholder="Notunuzu buraya yazın..." />
        <small className="block text-right">{note.length}/500</small>
        {noteError && <p role="alert" className="text-sm lg:text-base text-red-600">{noteError}</p>}
      </OfferDialog>}
      {dateTarget && <OfferDialog title="Tamamlanma Tarihi" icon={<MciCalendar className="size-6 text-th-fg" />} confirmLabel="Kaydet" cancelLabel="İptal"
        busy={dateBusy} onConfirm={() => void saveDate()} onClose={() => setDateTarget(null)}>
        <div className="grid grid-cols-3 gap-2 text-sm lg:text-base font-semibold">
          <label>Gün<select className={field + ' lg:min-h-12 lg:text-base'} value={picker.day} disabled={dateBusy}
            onChange={e => setPicker(prev => ({ ...prev, day: Number(e.target.value) }))}>
            {Array.from({ length: daysInMonth(picker.year, picker.month) }, (_, i) => i + 1).map(day => <option key={day} value={day}>{day}</option>)}
          </select></label>
          <label>Ay<select className={field + ' lg:min-h-12 lg:text-base'} value={picker.month} disabled={dateBusy} onChange={e => pickerMonth(Number(e.target.value))}>
            {OFFER_MONTHS.map((month, index) => <option key={month} value={index}>{month}</option>)}
          </select></label>
          <label>Yıl<select className={field + ' lg:min-h-12 lg:text-base'} value={picker.year} disabled={dateBusy} onChange={e => pickerYear(Number(e.target.value))}>
            {offerPickerYears().map(year => <option key={year} value={year}>{year}</option>)}
          </select></label>
        </div>
        <p className="rounded-xl bg-th-overlay/5 p-3 text-center text-sm lg:text-base font-semibold tabular-nums">{picker.day} {OFFER_MONTHS[picker.month]} {picker.year}</p>
        {dateError && <p role="alert" className="text-sm lg:text-base text-red-600">{dateError}</p>}
      </OfferDialog>}
      {amountTarget && <OfferDialog title="Ödenecek Tutar" icon={<MciCashMultiple className="size-6 text-emerald-500" />} confirmLabel="Kaydet" cancelLabel="İptal"
        busy={amountBusy} onConfirm={() => void saveAmount()} onClose={() => setAmountTarget(null)}>
        <input className={field + ' lg:min-h-12 lg:text-base'} aria-label="Ödenecek Tutar" inputMode="decimal" value={amount} disabled={amountBusy}
          onChange={e => setAmount(e.target.value)} placeholder="0.00" />
        {amountError && <p role="alert" className="text-sm lg:text-base text-red-600">{amountError}</p>}
      </OfferDialog>}
    </div>
  )
}
