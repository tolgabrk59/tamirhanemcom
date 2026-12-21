'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Star, Heart, ThumbsUp, MessageCircle, ChevronDown, ChevronUp, RefreshCw, Clock } from 'lucide-react'
import { api, token } from '@/lib/mobil'
import { ratingStats, formatAverage, ratingDate, emptyText } from '@/lib/ratingRules'

interface Review {
  id: number
  serviceName: string
  serviceLocation: string
  serviceImage: string | null
  rating: number
  comment: string
  createdAt: string
  helpfulCount: number
  replyFrom?: string
  reply?: string
}

interface Like {
  id: number
  serviceName: string
  serviceLocation: string
  serviceImage: string | null
  createdAt: string
}

type Tab = 'ratings' | 'likes'

function StarRating({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          className={`w-4 h-4 ${i <= value ? 'text-gold fill-gold' : 'text-th-border/30'}`}
        />
      ))}
    </div>
  )
}

function ServiceHead({ name, location, image, date, children }: { name: string; location: string; image: string | null; date: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
      ) : (
        <div className="w-10 h-10 rounded-full bg-gold/10 flex items-center justify-center flex-shrink-0 text-gold font-bold">
          {(name || 'S').charAt(0).toUpperCase()}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-th-fg truncate">{name || 'Servis Adı'}</h3>
          <div className="flex-shrink-0">{children}</div>
        </div>
        {location && <p className="text-xs text-th-fg-muted truncate">{location}</p>}
        <p className="flex items-center gap-1 text-[10px] text-th-fg-muted mt-0.5">
          <Clock className="w-3 h-3" />
          {ratingDate(date)}
        </p>
      </div>
    </div>
  )
}

export default function DegerlendirmelerPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [reviews, setReviews] = useState<Review[]>([])
  const [likes, setLikes] = useState<Like[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('ratings')
  const [expanded, setExpanded] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const ratings = await api('/api/user/likes?kind=ratings')
      setReviews(Array.isArray(ratings.data) ? ratings.data : [])
      // A failing likes call leaves the tab empty, like mobile.
      try {
        const liked = await api('/api/user/likes?kind=likes')
        setLikes(Array.isArray(liked.data) ? liked.data : [])
      } catch {
        setLikes([])
      }
    } catch (e) {
      setError((e as Error).message || 'Veriler yüklenirken hata oluştu')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!token()) { router.push('/'); return }
    setReady(true)
    void load()
  }, [router, load])

  if (!ready) return null

  const stats = ratingStats(reviews.map(r => r.rating))
  const empty = emptyText(tab)
  const count = tab === 'ratings' ? reviews.length : likes.length

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16">
      <div className="max-w-3xl mx-auto px-4 py-6">

        {/* Geri */}
        <button onClick={() => router.back()} className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Geri
        </button>

        {/* Başlık */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center">
            <Star className="w-5 h-5 text-gold" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-black text-th-fg">Yorum ve Beğenilerim</h1>
            <p className="text-xs text-th-fg-muted">Oto yıkama değerlendirmeleriniz</p>
          </div>
          <button aria-label="Yenile" disabled={loading} onClick={() => void load()} className="text-th-fg-muted hover:text-th-fg">
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error ? (
          <div role="alert" className="glass-card rounded-2xl p-8 text-center border border-th-border/[0.06]">
            <h3 className="text-base font-bold text-th-fg mb-2">Bir Hata Oluştu</h3>
            <p className="text-sm text-th-fg-muted mb-4">{error}</p>
            <button onClick={() => void load()} className="px-4 py-2 rounded-xl bg-gold text-surface-900 font-bold text-sm">Tekrar Dene</button>
          </div>
        ) : loading && !reviews.length && !likes.length ? (
          <div className="space-y-4">
            <p role="status" className="text-sm text-th-fg-muted">Veriler Yükleniyor...</p>
            {[1, 2].map(i => <div key={i} className="h-36 rounded-2xl bg-th-overlay/5 animate-pulse" />)}
          </div>
        ) : (
          <>
            {/* Özet */}
            <div className="glass-card rounded-2xl p-5 border border-th-border/[0.06] mb-6">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="text-2xl font-black text-th-fg">{stats.total}</div>
                  <div className="text-xs text-th-fg-muted">Değerlendirme</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-gold">{formatAverage(stats)}</div>
                  <div className="text-xs text-th-fg-muted">Ortalama</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-th-fg">{likes.length}</div>
                  <div className="text-xs text-th-fg-muted">Beğeni</div>
                </div>
              </div>
              {stats.total > 0 && (
                <div className="space-y-1.5 mt-4">
                  {([5, 4, 3, 2, 1] as const).map(star => {
                    const n = stats.distribution[star]
                    return (
                      <div key={star} className="flex items-center gap-2">
                        <span className="text-xs text-th-fg-muted w-3">{star}</span>
                        <Star className="w-3 h-3 text-gold/60 fill-gold/60 flex-shrink-0" />
                        <div className="flex-1 h-1.5 bg-th-overlay/10 rounded-full overflow-hidden">
                          <div className="h-full bg-gold rounded-full transition-all" style={{ width: `${(n / stats.total) * 100}%` }} />
                        </div>
                        <span className="text-xs text-th-fg-muted w-4 text-right">{n}</span>
                      </div>
                    )
                  })}
                </div>
              )}
              <p className="text-xs font-bold text-th-fg-muted mt-4 mb-2">Görüntüle</p>
              <div role="tablist" className="grid grid-cols-2 gap-2">
                <button
                  role="tab"
                  aria-selected={tab === 'ratings'}
                  onClick={() => setTab('ratings')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${tab === 'ratings' ? 'bg-gold text-surface-900' : 'bg-th-overlay/10 text-th-fg-muted'}`}
                >
                  <Star className="w-4 h-4" />
                  Değerlendirme ({reviews.length})
                </button>
                <button
                  role="tab"
                  aria-selected={tab === 'likes'}
                  onClick={() => setTab('likes')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${tab === 'likes' ? 'bg-red-500 text-white' : 'bg-th-overlay/10 text-th-fg-muted'}`}
                >
                  <Heart className="w-4 h-4" />
                  Beğeni ({likes.length})
                </button>
              </div>
            </div>

            {/* Liste */}
            {count === 0 ? (
              <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20">
                <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center mx-auto mb-4">
                  {tab === 'ratings' ? <Star className="w-8 h-8 text-gold/40" /> : <Heart className="w-8 h-8 text-red-400/60" />}
                </div>
                <h3 className="text-base font-bold text-th-fg mb-2">{empty.title}</h3>
                <p className="text-sm text-th-fg-muted">{empty.subtitle}</p>
              </div>
            ) : (
              <>
                <h2 className="text-[11px] font-bold text-th-fg-muted tracking-widest uppercase mb-2 px-1">
                  {tab === 'ratings' ? 'Değerlendirmeler' : 'Beğeniler'}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {tab === 'likes' && likes.map(l => (
                    <div key={l.id} className="glass-card rounded-2xl border border-th-border/[0.06] p-5">
                      <ServiceHead name={l.serviceName} location={l.serviceLocation} image={l.serviceImage} date={l.createdAt}>
                        <Heart className="w-4 h-4 text-red-500 fill-red-500" />
                      </ServiceHead>
                    </div>
                  ))}
                  {tab === 'ratings' && reviews.map(r => {
                    const isExp = expanded === r.id
                    return (
                      <div key={r.id} className="glass-card rounded-2xl border border-th-border/[0.06] hover:border-gold/20 transition-all overflow-hidden">
                        <div className="p-5">
                          <ServiceHead name={r.serviceName} location={r.serviceLocation} image={r.serviceImage} date={r.createdAt}>
                            <StarRating value={r.rating} />
                          </ServiceHead>

                          {/* Yorum */}
                          {r.comment && (
                            <div className="mt-3">
                              <div className="text-xs font-bold text-emerald-600 mb-1">Yorum</div>
                              <p className="text-sm text-th-fg-muted leading-relaxed">&quot;{r.comment}&quot;</p>
                            </div>
                          )}

                          {/* Alt */}
                          {(r.helpfulCount > 0 || r.reply) && (
                            <div className="flex items-center justify-between mt-3 pt-3 border-t border-th-border/[0.06]">
                              <div className="flex items-center gap-1.5 text-xs text-th-fg-muted">
                                {r.helpfulCount > 0 && <><ThumbsUp className="w-3.5 h-3.5" /><span>{r.helpfulCount} kişi faydalı buldu</span></>}
                              </div>
                              {r.reply && (
                                <button
                                  onClick={() => setExpanded(isExp ? null : r.id)}
                                  aria-expanded={isExp}
                                  className="flex items-center gap-1 text-xs text-brand-500 font-semibold hover:text-brand-400 transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  Yanıt var
                                  {isExp ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Servis Yanıtı */}
                        {isExp && r.reply && (
                          <div className="mx-5 mb-4 p-4 rounded-xl bg-brand-500/[0.04] border border-brand-500/10">
                            <div className="text-xs font-bold text-brand-500 mb-1">{r.replyFrom}</div>
                            <p className="text-xs text-th-fg-muted leading-relaxed">{r.reply}</p>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
