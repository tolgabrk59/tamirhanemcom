'use client'
// Car-wash home. Sections follow the mobile home screen (CarWashHome.tsx); rules live in src/lib/homeRules.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { Droplets, MapPin, Search, ChevronRight, Clock, Star, Shield, Leaf } from 'lucide-react'
import AnimatedSection from '@/components/shared/AnimatedSection'
import ResponsiveRow from '@/components/shared/ResponsiveRow'
import { api, login, useAccount, mobileButton as btn } from '@/lib/mobil'
import HomeTutorial from './HomeTutorial'
import {
  campaignContext, discountedStartingFrom, homeCategories, loyaltyInfo, nearestServices, retryDelay, topRatedServices, withDistances,
  type Discounted, type ErrorKind, type HomeService, type LatLng,
} from '@/lib/homeRules'
import { useWashRewards } from '@/lib/useWashRewards'
import { useRoadDistances } from '@/lib/useRoadDistances'
import MobileExtras, { RegionAlert } from './MobileExtras'
import { FavoritesTrigger } from '../profilim/favoriler/FavoritePanel'
import { ConnectionError, GuestBanner, HomeSearch, LiveAppointment, LoyaltyBubble, ReferralCard, WeatherCard, useSignedIn, type RoundData } from './HomeCards'
import { Categories, DiscountedWashes, Favorites, Reviews, ServiceRow, Tips } from './HomeFeed'
import FlashStories from './FlashStories'

const benefits = [
  { icon: Star, title: 'Profesyonel Ekipman', description: 'Yüksek kaliteli basınçlı yıkama ve buhar makineleri ile temizlik.' },
  { icon: Leaf, title: 'Çevre Dostu', description: 'Su tasarrufu sağlayan ve çevre dostu temizlik ürünleri kullanılır.' },
  { icon: Clock, title: 'Randevulu Hizmet', description: 'Online randevu ile bekleme süresini sıfıra indirin.' },
  { icon: Shield, title: 'Garanti', description: 'Detaylı temizlik ve kaplama işlemlerinde hizmet garantisi.' },
]
const steps = [
  { step: '01', title: 'Konum Seçin', description: 'Size en yakın oto yıkama noktasını bulun' },
  { step: '02', title: 'Paket Belirleyin', description: 'İhtiyacınıza uygun yıkama paketini seçin' },
  { step: '03', title: 'Randevu Alın', description: 'Uygun saatte online randevu oluşturun' },
  { step: '04', title: 'Tertemiz Araç', description: 'Aracınız profesyonelce temizlensin' },
]
const popularCities = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Konya', 'Adana', 'Tekirdağ']

type Feed = {
  services: HomeService[]
  discounted: Discounted[]
  categories: { id: number; name: string; icon: string | null }[]
  rounds: RoundData[]
  favorites: HomeService[]
}

export default function OtoYikamaPage() {
  const signedIn = useSignedIn()
  const { account, checking, error, retryAccount } = useAccount()
  const router=useRouter()
  const business=!!account?.service
  useEffect(()=>{
    if(business) router.replace('/isletmem')
  },[business,router])
  if (error) return <div className="section-container py-12" role="alert">{error} <button className={btn} onClick={retryAccount}>Tekrar dene</button></div>
  if (checking || signedIn===null || business) return <p role="status" className="section-container py-12">{business?'İşletme paneli açılıyor…':'Yükleniyor…'}</p>
  return <WashHome key={account?.id ?? 'guest'} account={account} signedIn={signedIn} />
}

function WashHome({ account, signedIn }: {
  account: ReturnType<typeof useAccount>['account']
  signedIn: boolean | null
}) {
  const customerId = account && !account.service ? account.id : undefined
  const rewards = useWashRewards(customerId, 'platform-loyalty/my-status')
  const loyalty = rewards?.progress ? loyaltyInfo(rewards.progress) : null
  const ctx = useMemo(() => rewards?.services ? campaignContext(rewards.services) : null, [rewards])
  const [query, setQuery] = useState('')
  const [selectedCity, setSelectedCity] = useState('')
  const [feed, setFeed] = useState<Feed | null>(null)
  const [error, setError] = useState<ErrorKind | null>(null)
  const [failures, setFailures] = useState(0)
  const [retrying, setRetrying] = useState(false)
  const [location, setLocation] = useState<LatLng | null>(null)
  const [locationNote, setLocationNote] = useState('')
  const generation = useRef(0)

  // Everything loads together; only the business list is required, the rest falls back to empty.
  const load = useCallback(async () => {
    if (signedIn === null) return
    const mine = ++generation.current
    const soft = <T,>(path: string, fallback: T): Promise<T> => api(path).then((r) => (r.data ?? fallback) as T).catch(() => fallback)
    setRetrying(true)
    try {
      const [services, discounted, categories, rounds, favorites] = await Promise.all([
        api('/api/home?kind=services').then((r) => (r.data || []) as HomeService[]),
        soft<Discounted[]>('/api/home?kind=discounted', []),
        soft<Feed['categories']>('/api/home?kind=categories', []),
        soft<RoundData[]>('/api/home?kind=rounds', []),
        account ? soft<HomeService[]>('/api/home?kind=favorites', []) : Promise.resolve([] as HomeService[]),
      ])
      if (mine !== generation.current) return
      setFeed({ services, discounted, categories, rounds, favorites })
      setError(null)
      setFailures(0)
    } catch (e) {
      if (mine !== generation.current) return
      setError(e instanceof TypeError || navigator.onLine === false ? 'network' : e instanceof SyntaxError ? 'unknown' : 'server')
      setFailures((n) => n + 1)
    } finally {
      if (mine === generation.current) setRetrying(false)
    }
  }, [signedIn, account])
  useEffect(() => {
    const invalidate = () => { generation.current++ }
    void load()
    return invalidate
  }, [load])

  useEffect(() => {
    if (!account) return
    let active = true
    let version = 0
    function reloadFavorites() {
      const request = ++version
      api('/api/home?kind=favorites').then(result => {
        if (active && request === version && Array.isArray(result.data))
          setFeed(old => old ? {...old, favorites:result.data} : old)
      }).catch(() => {})
    }
    window.addEventListener('th-favorites', reloadFavorites)
    window.addEventListener('focus', reloadFavorites)
    return () => {
      active = false
      window.removeEventListener('th-favorites', reloadFavorites)
      window.removeEventListener('focus', reloadFavorites)
    }
  }, [account])

  // Connection error: retry on its own after 4, 8, 15, then every 30 seconds, and when the tab comes back.
  const showError = !!error && !(feed && feed.services.length > 0)
  useEffect(() => {
    if (!showError) return
    const timer = setTimeout(load, retryDelay(failures - 1))
    const again = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('online', again)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('online', again)
    }
  }, [showError, failures, load])

  // Location is read silently only when the browser already allows it; otherwise the visitor asks for it.
  const locate = useCallback((asked: boolean) => {
    if (!navigator.geolocation) {
      if (asked) setLocationNote('Tarayıcınız konum paylaşımını desteklemiyor.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocation({ latitude: p.coords.latitude, longitude: p.coords.longitude })
        setLocationNote('')
      },
      () => {
        if (asked) setLocationNote('Konum alınamadı. Tarayıcınızın konum iznini kontrol edin.')
      },
      { timeout: 10000, maximumAge: 300000 },
    )
  }, [])
  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((status) => {
        if (status.state === 'granted') locate(false)
      })
      .catch(() => {})
  }, [locate])

  const targets = useMemo(()=>feed ? [...feed.services,...feed.favorites] : [],[feed])
  const roads = useRoadDistances(location,targets)
  const view = useMemo(() => {
    if (!feed) return null
    const services = withDistances(feed.services, location, roads)
    return {
      nearest: nearestServices(services),
      topRated: topRatedServices(services),
      favorites: withDistances(feed.favorites, location, roads),
      categories: homeCategories(feed.categories, feed.services),
      discounted: withDistances(feed.discounted, location).map((d) => ({ ...d, startingFrom: discountedStartingFrom(d.pricing, d.campaigns, d.id, ctx) })),
    }
  }, [feed, location, ctx, roads])

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Hero and search */}
      <section className="section-container mb-8 relative z-20">
        <AnimatedSection>
          <div className="flex gap-2 justify-center flex-wrap mb-5">
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-th-border/25 px-4 font-semibold" href="/hizmet-sec">Hizmet seç</Link>
            <Link className={btn} href="/randevu">Randevu Al</Link>
            <Link className={btn} href="/firsatlar">Fırsatlar</Link>
            {account ? (
              <>
                <Link className={btn} href="/profilim/araclar">Araçlarım</Link>
                <FavoritesTrigger userId={account.id}/>
                <Link data-tour="notification" className={btn} href="/profilim/bildirimler">Bildirimler</Link>
              </>
            ) : <button type="button" className={btn} data-tour="login" onClick={login}>Giriş Yap</button>}
          </div>
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 mb-4">
              <Droplets className="w-4 h-4 text-brand-500" />
              <span className="text-sm font-semibold text-brand-500">Oto Yıkama</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-display font-extrabold mb-3">
              Profesyonel Oto <span className="text-gold">Yıkama</span>
            </h1>
            <p className="text-th-fg-sub text-base md:text-lg max-w-2xl mx-auto">
              Dış yıkamadan detaylı temizliğe, seramik kaplamadan pasta cilaya kadar tüm oto yıkama hizmetleri tek çatı altında.
            </p>
          </div>
        </AnimatedSection>
        <div className="glass-card p-4 md:p-8 !overflow-visible hover:!transform-none">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <HomeSearch query={query} onChange={setQuery} signedIn={signedIn === true} categories={view?.categories}/>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub pointer-events-none" />
              <select id="wash-city" name="city" aria-label="Şehir" value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} className="input-dark !pl-9 appearance-none cursor-pointer">
                <option value="">Şehir Seçin</option>
                {popularCities.map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <Link
                href={`/servis-ara?tip=car_wash&q=${encodeURIComponent(query.trim())}${selectedCity ? `&konum=${encodeURIComponent(selectedCity)}` : ''}`}
                className="btn-gold w-full py-3.5 text-sm flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4" />
                Yıkama Bul
              </Link>
            </div>
          </div>
        </div>
      </section>

      {signedIn === false && <GuestBanner />}

      {showError ? (
        <ConnectionError kind={error as ErrorKind} retrying={retrying} onRetry={load} />
      ) : !feed || !view ? (
        <section className="section-container mb-16" aria-busy="true">
          <div className="glass-card p-8 text-center text-th-fg-sub">Yükleniyor...</div>
        </section>
      ) : (
        <>
          <HomeTutorial accountId={customerId}/>
          {account && <LiveAppointment key={account.id} userId={account.id} />}
          {signedIn && <WeatherCard />}
          <RegionAlert userId={customerId}/>
          <FlashStories rounds={feed.rounds} ctx={ctx} />
          <Categories categories={view.categories} />
          <DiscountedWashes items={view.discounted} ctx={ctx} signedIn={signedIn === true} />
          {view.topRated.length > 0 && (
            <ServiceRow title="En Beğenilenler" icon={<Star className="w-5 h-5 text-brand-500" />} href="/servis-ara?tip=car_wash&sirala=puan" services={view.topRated} />
          )}
          {view.nearest.length > 0 && (
            <ServiceRow title="En Yakın Servisler" icon={<MapPin className="w-5 h-5 text-brand-500" />} href="/servis-ara?tip=car_wash&sirala=yakinlik" services={view.nearest} nearby>
              {!location && (
                <button type="button" onClick={() => locate(true)} className="text-sm font-semibold text-th-fg-sub hover:text-th-fg underline underline-offset-2">Konumumu kullan</button>
              )}
            </ServiceRow>
          )}
          {locationNote && <p role="status" className="section-container -mt-8 mb-10 text-sm text-th-fg-sub">{locationNote}</p>}
          <Favorites services={view.favorites} />
          <ReferralCard signedIn={signedIn === true} />
          <Reviews />
          <Tips />
          {customerId != null && loyalty && <LoyaltyBubble userId={customerId} loyalty={loyalty} />}
        </>
      )}

      <MobileExtras key={account?.id || 0} userId={account?.id} />

      {/* How It Works */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Nasıl <span className="text-gold">Çalışır</span>?
            </h2>
          </div>
        </AnimatedSection>
        <ResponsiveRow gridClassName="md:grid-cols-2 lg:grid-cols-4" mobileItemClassName="w-[68%]" gapClassName="gap-4 md:gap-6">
          {steps.map((item, index) => (
            <AnimatedSection key={item.step} delay={0.1 + index * 0.08}>
              <div className="glass-card p-6 h-full relative">
                <span className="text-4xl font-display font-extrabold text-brand-500/20 absolute top-4 right-4">{item.step}</span>
                <h3 className="text-lg font-display font-bold text-th-fg mb-2">{item.title}</h3>
                <p className="text-sm text-th-fg-sub">{item.description}</p>
              </div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* Benefits */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Neden <span className="text-gold">Tamirhanem</span>?
            </h2>
          </div>
        </AnimatedSection>
        <ResponsiveRow gridClassName="md:grid-cols-2" mobileItemClassName="w-[84%]" gapClassName="gap-4 md:gap-6">
          {benefits.map((benefit, index) => (
            <AnimatedSection key={benefit.title} delay={0.1 + index * 0.08}>
              <motion.div className="glass-card p-6 flex items-start gap-4 h-full" whileHover={{ y: -2 }} transition={{ duration: 0.2 }}>
                <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center shrink-0">
                  <benefit.icon className="w-5 h-5 text-brand-500" />
                </div>
                <div>
                  <h3 className="text-base font-display font-bold text-th-fg mb-1">{benefit.title}</h3>
                  <p className="text-sm text-th-fg-sub">{benefit.description}</p>
                </div>
              </motion.div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* CTA */}
      <section className="section-container">
        <AnimatedSection delay={0.2}>
          <div className="glass-card p-8 md:p-12 text-center">
            <h3 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-4">
              Aracınız <span className="text-gold">Tertemiz</span> Olsun
            </h3>
            <p className="text-th-fg-sub text-sm max-w-lg mx-auto mb-8">
              Size en yakın profesyonel oto yıkama noktasını bulun ve aracınızı pırıl pırıl hale getirin.
            </p>
            <Link href="/servis-ara?tip=car_wash" className="btn-gold px-10 py-4 text-sm inline-flex items-center gap-2">
              Oto Yıkama Bul
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
