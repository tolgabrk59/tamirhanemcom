'use client'
// Mobile reference: contexts/AuthContext.tsx (session expiry), hooks/usePendingConsents.ts and
// components/legal/ReConsentGate.tsx (mandatory re-consent after legal texts change).
import Link from 'next/link'
import { createContext, useCallback, useDeferredValue, useEffect, useRef, useState } from 'react'
import { api, login, token } from '@/lib/mobil'

type Pending = { slug: string; title: string; version: string; effectiveDate: string | null; changeSummary: string | null }
type DocumentStatus = Pending & {accepted:boolean}
const PAGES: Record<string, string> = {
  'kullanici-sozlesmesi': '/kullanim-sartlari',
  kvkk: '/kvkk',
  'gizlilik-politikasi': '/gizlilik',
  'iptal-iade': '/iptal-iade',
}
const RETRY_MS = [5000, 10000, 20000, 30000, 60000]

function logout() {
  localStorage.removeItem('th_user')
  window.dispatchEvent(new Event('th-auth'))
}

export const TutorialReady = createContext(false)

export default function SessionGates({children}:{children:React.ReactNode}) {
  const [checked,setChecked] = useState(false)
  const requests=useRef({generation:0,accepting:false})
  const [expired, setExpired] = useState(false)
  const [pending, setPending] = useState<Pending[]>([])
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const attempts = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const check = useCallback(async () => {
    const version=++requests.current.generation
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const jwt = token()
    if (!jwt) {
      setChecked(true)
      setPending([])
      return
    }
    try {
      const r = await api('legal-consent/status', 'GET', undefined, jwt)
      if (jwt !== token() || version!==requests.current.generation) return
      const documents: DocumentStatus[] = r.data?.documents
      if (!Array.isArray(documents) || documents.some(d=>!d?.slug || !d.version || typeof d.accepted!=='boolean'))
        throw Error('Onay durumu okunamadı.')
      setChecked(true)
      setAgreed(false)
      setPending(documents.filter(d=>!d.accepted))
      attempts.current = 0
    } catch {
      // Unknown state: no window, retry with growing intervals like the mobile app.
      if (jwt !== token() || version!==requests.current.generation) return
      setChecked(false)
      const wait = RETRY_MS[Math.min(attempts.current, RETRY_MS.length - 1)]
      attempts.current += 1
      timer.current = setTimeout(check, wait)
    }
  }, [])

  useEffect(() => {
    const active=requests.current
    const onAuth = (event:Event) => {
      if (event instanceof StorageEvent && event.key && event.key!=='th_user') return
      attempts.current = 0
      active.accepting=false
      setChecked(false)
      setBusy(false)
      setPending([])
      setAgreed(false)
      setError('')
      if (token()) setExpired(false)
      void check()
    }
    const onExpired = () => {
      setExpired(true)
      setPending([])
      login()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !active.accepting) void check()
    }
    void check()
    window.addEventListener('th-auth', onAuth)
    window.addEventListener('storage', onAuth)
    window.addEventListener('th-session-expired', onExpired)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active.generation++
      if (timer.current) clearTimeout(timer.current)
      window.removeEventListener('th-auth', onAuth)
      window.removeEventListener('storage', onAuth)
      window.removeEventListener('th-session-expired', onExpired)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [check])

  async function accept() {
    const jwt=token()
    if (!jwt || busy || !agreed || requests.current.accepting) return
    if(timer.current) clearTimeout(timer.current)
    requests.current.accepting=true
    const version=++requests.current.generation
    setBusy(true)
    setError('')
    try {
      const r = await api('legal-consent/accept', 'POST', {
        data: { documents: pending.map((p) => ({ slug: p.slug, version: p.version })) },
      },jwt)
      if (jwt!==token() || version!==requests.current.generation) return
      const documents: DocumentStatus[] = r.data?.documents
      if(!Array.isArray(documents) || documents.some(d=>!d?.slug || !d.version || typeof d.accepted!=='boolean') ||
          pending.some(p=>!documents.some(d=>d.slug===p.slug && d.version===p.version))){
        setAgreed(false)
        await check()
        return
      }
      setPending(documents.filter(d=>!d.accepted))
      setAgreed(false)
    } catch (e) {
      if(jwt!==token() || version!==requests.current.generation) return
      if ((e as { code?: string }).code === 'LEGAL_VERSION_OUTDATED') {
        setError('Siz okurken metinlerden biri güncellendi. Lütfen güncel listeyi kontrol edip tekrar onaylayın.')
        setAgreed(false)
        await check()
      } else setError('Bağlantı hatası. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.')
    } finally {
      if(jwt===token()) {
        requests.current.accepting=false
        setBusy(false)
      }
    }
  }

  function decline() {
    if (
      confirm(
        'Onaylamadan Devam Edilemez\nGüncel yasal metinleri kabul etmeden uygulamayı kullanamazsınız. Çıkış yapılacak, emin misiniz?',
      )
    ) {
      setPending([])
      logout()
    }
  }

  const ready = checked && !expired && !pending.length
  // An urgent context change above a page that still hydrates replaces its server text with the loading screen.
  // Only turning ready waits; turning not ready applies at once.
  const settled = useDeferredValue(ready)

  return (
    <>
      <TutorialReady.Provider value={ready && settled}>{children}</TutorialReady.Provider>
      {expired && (
        <p role="alert" className="fixed inset-x-0 top-0 z-[9998] bg-yellow-100 p-3 text-center text-gray-800">
          <strong>Oturum Süresi Doldu</strong> · Güvenliğiniz için lütfen tekrar giriş yapın.{' '}
          <button type="button" className="underline" onClick={() => setExpired(false)}>
            Kapat
          </button>
        </p>
      )}
      {pending.length > 0 && (
        <div className="fixed inset-0 z-[9998] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-gate-title"
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 text-gray-800 sm:rounded-3xl"
          >
            <h2 id="legal-gate-title" className="text-lg font-semibold">
              Yasal Metinlerimizi Güncelledik
            </h2>
            <p className="text-sm">
              Hizmetimizi kullanmaya devam etmek için aşağıdaki metinleri incelemenizi ve onaylamanızı rica ederiz.
            </p>
            <ul className="space-y-2">
              {pending.map((p) => (
                <li key={p.slug} className="rounded-xl border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <strong>{p.title}</strong>
                      <p className="text-xs text-gray-500">
                        {p.version}
                        {p.effectiveDate ? '  •  ' + new Date(p.effectiveDate).toLocaleDateString('tr-TR') : ''}
                      </p>
                    </div>
                    {PAGES[p.slug] && (
                      <Link href={PAGES[p.slug]} target="_blank" className="shrink-0 underline">
                        Oku
                      </Link>
                    )}
                  </div>
                  {p.changeSummary && (
                    <p className="mt-2 text-sm">
                      <strong>Ne değişti?</strong> {p.changeSummary}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <label className="block text-sm">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> Yukarıdaki
              metinleri okudum ve kabul ediyorum.
            </label>
            <button
              type="button"
              disabled={!agreed || busy}
              onClick={accept}
              className="h-12 w-full rounded-full bg-[#FFC507] font-semibold text-gray-800 disabled:opacity-50"
            >
              Onayla ve Devam Et
            </button>
            <button type="button" disabled={busy} onClick={decline} className="h-10 w-full text-sm text-gray-500">
              Onaylamıyorum, çıkış yap
            </button>
          </div>
        </div>
      )}
    </>
  )
}
