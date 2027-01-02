'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { CarFront, UserRound } from '@/components/icons'
import { MciClockOutline, MciCommentText, MciHeart, MciHeartOutline, MciRefresh, MciStar, MciStarHalfFull, MciStarOutline } from '@/components/icons/mobil'
import AccountPage, { AccountPhoto, ListSection, ProfileSummary, usePerson } from '@/components/account/AccountPage'
import { useStoredServiceType } from '@/components/ServiceMode'
import { api, useAccount } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { ratingStats, formatAverage, ratingDate, emptyText } from '@/lib/ratingRules'
import { Loader } from '@/components/shared/Loader'

interface Review {
  id: number
  serviceName: string
  serviceLocation: string
  serviceImage: string | null
  rating: number
  comment: string
  createdAt: string
}

interface Like {
  id: number
  serviceName: string
  serviceLocation: string
  serviceImage: string | null
  createdAt: string
}

type Tab = 'ratings' | 'likes'

const ROW = 'min-w-0 rounded-xl border border-emerald-500/15 bg-white p-2.5 shadow-sm dark:bg-th-bg lg:border-th-border/20 lg:shadow-none'

function StarRating({ value }: { value: number }) {
  return (
    <div role="img" aria-label={`5 üzerinden ${value}`} className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => i <= value
        ? <MciStar key={i} className="size-3 text-[#FBC300]" />
        : <MciStarOutline key={i} className="size-3 text-[#DDD] dark:text-th-border/30" />)}
    </div>
  )
}

function ServiceHead({ name, location, image, date, children }: { name: string; location: string; image: string | null; date: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <AccountPhoto src={image} icon={CarFront} className="size-[42px]" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="!text-sm lg:!text-base !font-bold text-th-fg truncate">{name || 'Servis Adı'}</h3>
          <div className="flex-shrink-0">{children}</div>
        </div>
        {location && <p className="!text-xs lg:!text-sm font-medium !text-th-fg-sub truncate">{location}</p>}
        <p className="flex items-center gap-1 !text-[11px] !text-th-fg-sub mt-0.5 max-lg:font-medium">
          <MciClockOutline aria-hidden className="size-2.5 lg:size-3" />
          {ratingDate(date)}
        </p>
      </div>
    </div>
  )
}

export default function DegerlendirmelerPage() {
  // The route is guarded by RequireAccount; another account starts with an empty page.
  const { account } = useAccount()
  return account ? <Ratings key={account.id} accountId={account.id} /> : null
}

function Ratings({ accountId }: { accountId: number }) {
  const { person, reload: reloadPerson } = usePerson()
  const type = useStoredServiceType(accountId)
  const carWash = type === 'car_wash'
  const version = useRef(0)
  const [reviews, setReviews] = useState<Review[]>([])
  const [likes, setLikes] = useState<Like[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('ratings')

  const load = useCallback(async () => {
    // Nothing is requested before the stored type is read: it decides the filter.
    if (!type) return
    const id = ++version.current
    const current = () => version.current === id
    const only = carWash ? '&tip=car_wash' : ''
    setLoading(true)
    setError('')
    try {
      const ratings = await api('/api/user/likes?kind=ratings' + only)
      if (!current()) return
      setReviews(Array.isArray(ratings.data) ? ratings.data : [])
      // A failing likes call leaves the tab empty, like mobile.
      try {
        const liked = await api('/api/user/likes?kind=likes' + only)
        if (!current()) return
        setLikes(Array.isArray(liked.data) ? liked.data : [])
      } catch {
        if (current()) setLikes([])
      }
    } catch (e) {
      if (current()) setError((e as Error).message || 'Veriler yüklenirken hata oluştu')
    } finally {
      if (current()) setLoading(false)
    }
  }, [type, carWash])

  useEffect(() => {
    void load()
  }, [load])

  function refresh() {
    void load()
    void reloadPerson()
  }

  const stats = ratingStats(reviews.map(r => r.rating))
  const empty = emptyText(tab, carWash)
  const count = tab === 'ratings' ? reviews.length : likes.length

  return (
    <AccountPage title="Yorum ve Beğenilerim" subtitle={!type ? '\u00a0' : carWash ? 'Oto yıkama değerlendirmeleriniz' : 'Tüm değerlendirmeleriniz'}
      actions={
        <button aria-label="Yenile" disabled={loading} onClick={refresh} className="flex size-11 items-center justify-center rounded-full text-[#5A5A5A] lg:text-th-fg-sub lg:hover:text-th-fg">
          <MciRefresh aria-hidden className={`size-[22px] lg:size-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      }>
        {error ? (
          <div role="alert" className="glass-card rounded-2xl p-8 text-center border border-th-border/[0.06]">
            <h3 className="!text-base font-bold text-th-fg mb-2">Bir Hata Oluştu</h3>
            <p className="!text-sm lg:!text-base !text-th-fg-sub mb-4">{error}</p>
            <button onClick={refresh} className="min-h-11 lg:min-h-12 px-4 py-2 rounded-xl bg-brand-500 text-surface-900 font-bold text-sm lg:text-base lg:px-5">Tekrar Dene</button>
          </div>
        ) : loading && !reviews.length && !likes.length ? (
          <div className="space-y-4">
            <Loader label="Veriler Yükleniyor..." className="flex justify-center" />
            {[1, 2].map(i => <div key={i} className="h-36 rounded-2xl bg-th-overlay/5 animate-pulse" />)}
          </div>
        ) : (
          <div className="grid gap-3 md:gap-4 lg:grid-cols-3 lg:items-start lg:gap-6">
            <div className="min-w-0 lg:sticky lg:top-6">
              <ProfileSummary
                name={person.name}
                image={person.image}
                icon={UserRound}
                subtitle="Değerlendirme ve Beğeniler"
                stats={[
                  { icon: MciStar, tone: 'text-[#FBC300]', value: stats.total, label: 'Değerlendirme' },
                  { icon: MciStarHalfFull, tone: 'text-emerald-500', value: formatAverage(stats), label: 'Ortalama' },
                  { icon: MciHeart, tone: 'text-red-500', value: likes.length, label: 'Beğeni' },
                ]}
              >
                <p className="mb-2.5 !text-sm lg:!text-base font-bold !text-amber-500">Görüntüle</p>
                <div role="tablist" aria-label="Görüntüle" className="grid grid-cols-2 gap-3">
                  <button
                    role="tab"
                    aria-selected={tab === 'ratings'}
                    onClick={() => setTab('ratings')}
                    className={`flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] px-1 text-[11px] lg:text-sm font-semibold transition-colors ${tab === 'ratings' ? 'bg-gradient-to-b from-mobile-brand-light to-mobile-brand font-bold text-mobile-text' : 'bg-black/[0.04] text-th-fg-sub dark:bg-th-overlay/10'}`}
                  >
                    <MciStar aria-hidden className="w-4 h-4 shrink-0" />
                    Değerlendirme ({reviews.length})
                  </button>
                  <button
                    role="tab"
                    aria-selected={tab === 'likes'}
                    onClick={() => setTab('likes')}
                    className={`flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] px-1 text-[11px] lg:text-sm font-semibold transition-colors ${tab === 'likes' ? 'bg-gradient-to-b from-mobile-brand-light to-mobile-brand font-bold text-mobile-text max-lg:from-red-600 max-lg:to-red-600 max-lg:text-white' : 'bg-black/[0.04] text-th-fg-sub dark:bg-th-overlay/10'}`}
                  >
                    <MciHeart aria-hidden className="w-4 h-4 shrink-0" />
                    Beğeni ({likes.length})
                  </button>
                </div>
              </ProfileSummary>
            </div>

            {/* Liste */}
            <div className="min-w-0 lg:col-span-2">
              {count === 0 ? (
                <div className="px-6 py-9 text-center">
                  <div className="w-16 h-16 flex items-center justify-center mx-auto mb-3 rounded-full max-lg:bg-[#FBC300]/10">
                    {tab === 'ratings' ? <MciStarOutline className="w-12 h-12 text-[#FBC300] lg:text-th-fg" /> : <MciHeartOutline className="w-12 h-12 text-red-500 lg:text-th-fg" />}
                  </div>
                  <h2 className="!text-[15px] lg:!text-base font-bold text-th-fg mb-1">{empty.title}</h2>
                  <p className="!text-xs lg:!text-sm !text-th-fg-sub">{empty.subtitle}</p>
                </div>
              ) : (
                <ListSection title={tab === 'ratings' ? 'Değerlendirmeler' : 'Beğeniler'}>
                  <div className="grid gap-2 md:grid-cols-2 md:items-start lg:grid-cols-1 xl:grid-cols-2">
                    {tab === 'likes' && likes.map(l => (
                      <article key={l.id} className={ROW}>
                        <ServiceHead name={l.serviceName} location={l.serviceLocation} image={l.serviceImage} date={l.createdAt}>
                          <MciHeart aria-hidden className="w-4 h-4 text-red-500" />
                        </ServiceHead>
                      </article>
                    ))}
                    {tab === 'ratings' && reviews.map(r => (
                      <article key={r.id} className={ROW}>
                        <ServiceHead name={r.serviceName} location={r.serviceLocation} image={r.serviceImage} date={r.createdAt}>
                          <StarRating value={r.rating} />
                        </ServiceHead>
                        {r.comment && (
                          <div className="mt-2 rounded-md border border-l-2 border-emerald-500/20 border-l-emerald-500 bg-emerald-500/[0.08] p-1.5">
                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              <MciCommentText aria-hidden className="size-3.5 lg:size-4" />
                              Yorum
                            </div>
                            <p className="break-words rounded-[5px] border border-brand-500/15 bg-white p-2 !text-[11px] lg:!text-sm font-medium leading-[15px] lg:leading-relaxed text-th-fg dark:bg-th-bg">&quot;{r.comment}&quot;</p>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </ListSection>
              )}
            </div>
          </div>
        )}
    </AccountPage>
  )
}
