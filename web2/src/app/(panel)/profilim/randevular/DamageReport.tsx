'use client'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  DAMAGE_MAX_DESCRIPTION,
  DAMAGE_MAX_PHOTOS,
  DAMAGE_MAX_TOTAL_BYTES,
  DAMAGE_MIN_DESCRIPTION,
  DAMAGE_MIN_PHOTOS,
  damageRemaining,
  damageReportStatus,
  damageStatusFields,
  damageWindow,
  markDamageReported,
  readDamageNotes,
  type DamageReportNote,
  type DamageRecordStatus,
  type DamageReportStatus,
} from '@/lib/damageReport'
import { field, token, mobileButton as btn } from '@/lib/mobil'

export type DamageVisit = {
  id: number
  status: string
  noShowMarked: boolean
  completedDate?: string | null
  updatedAt?: string
  freeRebookUsed?: boolean
  replacedByAppointment?: number | { id: number } | null
  damageReportedAt?: string | null
  damageReportResponseDeadline?: string | null
  damageReportStatus?: string | null
}

type Props = {
  appointment: DamageVisit
  userId: number
  busy: boolean
  notify: (message: string) => void
  onSubmitted?: (result: DamageReportNote) => void
  // Live status read by the list through GET /api/user/appointments/damage (owner-only fault record).
  recordStatus?: DamageRecordStatus | null
}

type Feedback = { tone: 'warning' | 'error'; title: string; message: string }

const storage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)
// Identity of the signed-in account (th_user.id, '' when logged out). Only a change of this identity
// invalidates an in-flight report: preference writes, other keys and a same-account token refresh do not.
function signedInAccount(): string {
  try {
    const id = JSON.parse(localStorage.getItem('th_user') || '{}')?.id
    return id === undefined || id === null ? '' : String(id)
  } catch {
    return ''
  }
}
const isAuthEvent = (event: StorageEvent) => !event.key || event.key === 'th_user'
const legal =
  'Mesafeli Hizmet Sözleşmesi m.4.2 gereği hasar bildirimleri, hizmet tamamlandıktan itibaren 48 saat içinde yapılmalıdır.'
const totalLabel = `Fotoğrafların toplam boyutu en fazla ${DAMAGE_MAX_TOTAL_BYTES / 1048576} MB olabilir.`

// The app reads the position only when permission was already granted; the web card never prompts.
async function currentLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation || !navigator.permissions) return null
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    if (status.state !== 'granted') return null
  } catch {
    return null
  }
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 3000)
    navigator.geolocation.getCurrentPosition(
      position => {
        clearTimeout(timer)
        resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude })
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
      { enableHighAccuracy: false, timeout: 2500, maximumAge: 60000 },
    )
  })
}

// Mobile AppointmentDetailModals 5099-5130: pending → "İnceleme Süreci", expired → "Yanıt Süresi Doldu",
// dispute → "İtiraz incelemede", resolved → "Sonuçlandı" (and the Tekrar Al action returns; AppointmentList).
function Reported({ status }: { status: DamageReportStatus }) {
  const tone = status.isResolved
    ? 'border-emerald-300/60 bg-emerald-50 dark:bg-emerald-500/10'
    : 'border-amber-300/60 bg-amber-50 dark:bg-amber-500/10'
  const detail = status.isResolved
    ? 'İşletme değerlendirmesi tamamlandı. Ayrıntılar için işletmeyle iletişime geçebilirsiniz.'
    : status.isDisputed
      ? 'Talebiniz işletme tarafından reddedildi; TamirHanem incelemesi sürüyor. Karar size bildirilecek.'
      : status.isExpired
        ? 'Servisin maksimum yanıt süresi doldu. Süreci TamirHanem ekibi takip edebilir; aynı randevu için tekrar bildirim açmanıza gerek yok.'
        : `Hasar bildiriminiz takipte. ${status.remainingLabel}. Servis yanıt verdiğinde süreç burada güncellenecek; aynı randevu için ikinci bir hasar bildirimi oluşturulamaz.`
  return (
    <div
      role="status"
      className={'w-full space-y-1 rounded-xl border p-3 text-sm ' + tone}
    >
      <strong>Hasar bildirimi alındı · {status.label}</strong>
      <p>{detail}</p>
      <p className="text-xs text-th-fg-sub">
        Bildirim: {new Date(status.reportedAt).toLocaleString('tr-TR')} · Yanıt süresi:{' '}
        {new Date(status.responseDeadline).toLocaleString('tr-TR')}
      </p>
    </div>
  )
}

function Expired() {
  return (
    <div role="status" className="w-full space-y-1 rounded-xl border border-th-border/20 p-3 text-sm">
      <strong>Bildirim süresi doldu</strong>
      <p>{legal} Süre geçtiği için bu karttan bildirim gönderemezsiniz.</p>
      <p className="text-th-fg-sub">
        Yine de bir talebiniz varsa destek@next-ai.com.tr adresine ayrıntılı e-posta gönderebilirsiniz;
        Şirket durumu inceleyip takdir yoluyla değerlendirebilir.
      </p>
    </div>
  )
}

export default function DamageReport({ appointment, userId, busy, notify, onSubmitted, recordStatus }: Props) {
  const [now, setNow] = useState(() => Date.now())
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [expired, setExpired] = useState(false)
  const [duplicate, setDuplicate] = useState(false)
  const [submitted, setSubmitted] = useState<DamageReportNote | null>(null)
  const latest = useRef(photos)
  latest.current = photos
  // Ownership of an in-flight submission: any account/appointment change (also A→B→A), logout or
  // unmount bumps the generation, so a late location/POST answer is dropped before touching state,
  // storage, notify or the parent's list. The scope is compared during render as well (before effects).
  const generation = useRef(0)
  const scopeKey = userId + '/' + appointment.id
  const scopeRef = useRef(scopeKey)
  const userIdRef = useRef(userId)
  userIdRef.current = userId
  if (scopeRef.current !== scopeKey) {
    scopeRef.current = scopeKey
    generation.current++
  }
  useEffect(() => {
    const owned = generation
    // storage: only th_user (or clear) is a session change; th-auth: only when the account id differs.
    const abandon = () => { if (signedInAccount() !== String(userIdRef.current)) owned.current++ }
    const onStorage = (event: StorageEvent) => { if (isAuthEvent(event)) abandon() }
    window.addEventListener('th-auth', abandon)
    window.addEventListener('storage', onStorage)
    return () => {
      owned.current++
      window.removeEventListener('th-auth', abandon)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  useEffect(
    () => () => {
      latest.current.forEach(photo => URL.revokeObjectURL(photo.url))
    },
    [],
  )
  // A different account or appointment must never inherit this card's photos or submitted state.
  useEffect(() => {
    generation.current++
    setSubmitted(null)
    setDuplicate(false)
    setExpired(false)
    setFeedback(null)
    setSending(false)
    setDescription('')
    setAmount('')
    setPhotos(current => {
      current.forEach(photo => URL.revokeObjectURL(photo.url))
      return []
    })
  }, [appointment.id, userId])

  const damageWin = useMemo(
    () =>
      damageWindow(
        {
          status: appointment.status,
          noShowMarkedAt: appointment.noShowMarked,
          CompletedDate: appointment.completedDate,
          updatedAt: appointment.updatedAt,
          free_rebook_used: appointment.freeRebookUsed,
          replacedByAppointment: appointment.replacedByAppointment,
        },
        now,
      ),
    [appointment, now],
  )
  const local = useMemo(
    () => readDamageNotes(storage(), userId)[appointment.id] ?? null,
    [userId, appointment.id],
  )
  // Server row first, local note only until the row confirms (lib/damageReportStatus); a just-sent
  // report is "pending" at once, exactly like the app's markDamageReportSubmitted.
  const localNote = submitted ?? local
  const status = useMemo(
    () =>
      damageReportStatus(
        damageStatusFields(
          {
            damageReportedAt: appointment.damageReportedAt,
            damageReportResponseDeadline: appointment.damageReportResponseDeadline,
            damageReportStatus: appointment.damageReportStatus,
          },
          localNote,
          recordStatus,
        ),
        localNote,
        now,
      ),
    [appointment.damageReportedAt, appointment.damageReportResponseDeadline, appointment.damageReportStatus, localNote, recordStatus, now],
  )

  if (status) return <Reported status={status} />
  if (expired) return <Expired />
  if (!damageWin.open) return null
  const remaining = damageRemaining(damageWin.deadline, now)

  const trimmed = description.trim()
  const locked = busy || sending || duplicate
  const totalBytes = photos.reduce((sum, photo) => sum + photo.file.size, 0)
  const problem = photos.length < DAMAGE_MIN_PHOTOS
    ? `Hasarın net göründüğü en az ${DAMAGE_MIN_PHOTOS} fotoğraf eklemelisiniz.`
    : trimmed.length < DAMAGE_MIN_DESCRIPTION
      ? `Hasar açıklaması en az ${DAMAGE_MIN_DESCRIPTION} karakter olmalıdır. Şu an ${trimmed.length} karakter girdiniz.`
      : amount && !/^\d{1,7}(\.\d{1,2})?$/.test(amount)
        ? 'Talep edilen tutar geçersiz.'
        : totalBytes > DAMAGE_MAX_TOTAL_BYTES
          ? totalLabel
          : ''
  const addPhotos = (list: FileList | null) => {
    if (!list || locked) return
    const next = [...photos]
    for (const file of Array.from(list)) {
      if (next.length >= DAMAGE_MAX_PHOTOS || !file.type.startsWith('image/')) continue
      next.push({ file, url: URL.createObjectURL(file) })
    }
    setPhotos(next)
  }
  const removePhoto = (index: number) =>
    setPhotos(current => {
      URL.revokeObjectURL(current[index].url)
      return current.filter((_, i) => i !== index)
    })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked) return
    if (problem) {
      setFeedback({
        tone: 'warning',
        title: problem.startsWith('Hasarın')
          ? 'Eksik Fotoğraf'
          : problem.startsWith('Hasar açıklaması')
            ? 'Açıklama Biraz Kısa'
            : 'Kontrol Edin',
        message: problem,
      })
      return
    }
    const jwt = token()
    if (!jwt) {
      setFeedback({
        tone: 'error',
        title: 'Oturum Süresi Doldu',
        message: 'Bildirim göndermek için lütfen yeniden giriş yapın.',
      })
      return
    }
    setSending(true)
    setFeedback(null)
    const started = generation.current
    // Another account signed in (even back to the same one), logout, unmount or another appointment:
    // the answer belongs to nobody and must not reach state, storage, notify or the list. A token
    // refresh of the same account keeps the request valid and lets its finally unlock the form.
    const startedAccount = signedInAccount()
    const stale = () => generation.current !== started || signedInAccount() !== startedAccount
    try {
      const location = await currentLocation()
      if (stale()) return
      const body = new FormData()
      body.append('appointmentId', String(appointment.id))
      body.append('description', trimmed)
      if (amount) body.append('requestedAmount', amount)
      if (location) {
        body.append('latitude', String(location.latitude))
        body.append('longitude', String(location.longitude))
      }
      photos.forEach(photo => body.append('files', photo.file, photo.file.name))
      const response = await fetch('/api/user/appointments/damage', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + jwt },
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(90000),
      })
      if (stale()) return
      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean
        error?: string
        code?: string
        data?: DamageReportNote & { id?: number }
      }
      if (stale()) return
      if (!response.ok || result.success === false || !result.data?.reportedAt || !result.data?.responseDeadline)
        throw Object.assign(
          new Error(result.error || 'Hasar bildirimi gönderilemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.'),
          { code: result.code },
        )
      const saved: DamageReportNote = {
        reportedAt: result.data.reportedAt,
        responseDeadline: result.data.responseDeadline,
        ...(Number.isInteger(result.data?.id) && Number(result.data.id) > 0 ? { recordId: Number(result.data.id) } : {}),
      }
      // Mirror of the app: only status and timestamps, scoped to this account, after the backend confirmed.
      setSubmitted(markDamageReported(storage(), userId, appointment.id, saved) ?? saved)
      onSubmitted?.(saved)
      notify(
        'Hasar bildiriminiz alındı. İşletmenin yanıtlaması için en fazla 7 gün süresi var; süreci randevu kartından takip edebilirsiniz.',
      )
    } catch (error) {
      if (stale()) return
      const code = (error as { code?: string }).code
      if (code === 'EXPIRED') {
        setExpired(true)
        return
      }
      // The duplicate notice replaces the generic failure: one alert, and the card stays locked.
      if (code === 'DUPLICATE') {
        setDuplicate(true)
        setFeedback(null)
        return
      }
      setFeedback({
        tone: 'error',
        title: 'Bildirim Gönderilemedi',
        message: (error as Error).message || 'Hasar bildirimi gönderilemedi.',
      })
    } finally {
      if (generation.current === started) setSending(false)
    }
  }

  const clock = `${remaining.hours}s ${remaining.minutes}d`
  return (
    <details
      className="w-full space-y-3"
      onToggle={event => {
        if (!event.currentTarget.open) setFeedback(null)
      }}
    >
      <summary className="cursor-pointer py-3 font-semibold text-amber-700 dark:text-amber-300 max-lg:flex max-lg:min-h-11 max-lg:list-none max-lg:items-center max-lg:justify-center max-lg:rounded-xl max-lg:border max-lg:border-[#FED7AA] max-lg:bg-[#FFF7ED] max-lg:py-2 max-lg:text-[11px] max-lg:font-extrabold dark:max-lg:border-amber-500/30 dark:max-lg:bg-amber-500/10 max-lg:[&::-webkit-details-marker]:hidden">
        Araçta Hasar Bildir
      </summary>
      <p className="text-sm">
        Kalan süre: {clock}. Hizmet sırasında aracınıza verilen maddi zararı işletmeye bildirin. İşletme 7 gün
        içinde değerlendirir; reddederse TamirHanem arabuluculuk yapar.
      </p>
      {duplicate && (
        <p role="alert" className="text-sm">
          Bu randevu için hasar bildirimi zaten oluşturulmuş. Randevu kartını yenileyerek süreci takip edebilirsiniz.
        </p>
      )}
      {/* Native minlength would swallow the submit before the card's own feedback; the app validates in code. */}
      <form className="space-y-3" onSubmit={submit} noValidate>
        <fieldset disabled={locked} className="min-w-0 space-y-3">
          <legend className="sr-only">Hasar bildirimi</legend>
          <div className="space-y-2">
            <p className="font-medium">
              Hasar fotoğrafları (en az {DAMAGE_MIN_PHOTOS}, en fazla {DAMAGE_MAX_PHOTOS})
            </p>
            {photos.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Eklenen fotoğraflar">
                {photos.map((photo, index) => (
                  <li
                    key={photo.url}
                    className="relative h-24 w-24 overflow-hidden rounded-xl border border-th-border/20"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.url}
                      alt={`Hasar fotoğrafı ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Fotoğrafı kaldır ${index + 1}`}
                      onClick={() => removePhoto(index)}
                      className="absolute right-1 top-1 rounded-full bg-white/90 px-1.5 text-xs"
                    >
                      Kaldır
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <label className={btn + ' cursor-pointer'}>
                Galeriden ekle
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={event => {
                    addPhotos(event.target.files)
                    event.target.value = ''
                  }}
                />
              </label>
              <label className={btn + ' cursor-pointer'}>
                Fotoğraf çek
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={event => {
                    addPhotos(event.target.files)
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
          </div>
          <label className="block">
            Hasar açıklaması
            <textarea
              name="description"
              required
              minLength={DAMAGE_MIN_DESCRIPTION}
              maxLength={DAMAGE_MAX_DESCRIPTION}
              rows={5}
              className={field}
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder="Hasarın nerede, nasıl oluştuğunu detaylıca anlatın."
            />
          </label>
          <div className="flex justify-between text-xs text-th-fg-sub">
            <span>En az {DAMAGE_MIN_DESCRIPTION} karakter</span>
            <span>
              {trimmed.length}/{DAMAGE_MIN_DESCRIPTION}
            </span>
          </div>
          <label className="block">
            Talep edilen tazminat (opsiyonel, TL)
            <input
              name="requestedAmount"
              inputMode="decimal"
              className={field}
              value={amount}
              placeholder="Örn: 1500"
              onChange={event => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
            />
          </label>
          <p className="text-xs text-th-fg-sub">
            Tahmini onarım tutarı. İşletme ve/veya TamirHanem farklı bir tutar belirleyebilir.
          </p>
          {feedback && (
            <p role="alert" className="text-sm">
              <strong>{feedback.title}.</strong> {feedback.message}
            </p>
          )}
          <button type="submit" className={btn} disabled={locked}>
            Hasar Bildirimini Gönder
          </button>
          <p className="text-center text-xs text-th-fg-sub">
            Bildirim Mesafeli Hizmet Sözleşmesi m.4.2 kapsamında gönderilecektir.
          </p>
        </fieldset>
      </form>
    </details>
  )
}
