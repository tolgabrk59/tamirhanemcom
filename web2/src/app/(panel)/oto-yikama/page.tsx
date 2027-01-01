'use client'
// Car-wash home in the Pano layout (band, search, a board of two columns, the older sections under "Daha fazla").
// The data and the rules are those of the mobile home screen (CarWashHome.tsx): src/lib/homeRules.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MciChevronDown, MciGift, MciMapMarkerPlus, MciTagHeartOutline } from '@/components/icons/mobil'
import { api, useAccount, mobileButton as btn } from '@/lib/mobil'
import HomeTutorial from './HomeTutorial'
import {
  campaignContext, discountedStartingFrom, homeCategories, loyaltyInfo, nearestServices, retryDelay, topRatedServices, withDistances,
  type Discounted, type ErrorKind, type HomeService, type LatLng,
} from '@/lib/homeRules'
import { useWashRewards } from '@/lib/useWashRewards'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { locationEnabled, setStoredPoint } from '@/lib/devicePermissions'
import { RegionAlert } from './MobileExtras'
import { FavoritesTrigger } from '../profilim/favoriler/FavoritePanel'
import { AppointmentInvite, ConnectionError, GuestBanner, HomeSearch, LiveAppointment, LoyaltyBubble, ReferralCard, WeatherCard, useSignedIn, type RoundData } from './HomeCards'
import { DiscountedWashes, Favorites, Reviews, Tips } from './HomeFeed'
import { PanoMore, PanoRights, PanoServices, PanoTypes } from './PanoHome'
import FlashStories from './FlashStories'
import HomeOffers from './HomeOffers'
import HomeSlides from './HomeSlides'
import ChargingStations from './ChargingStations'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'

type Feed = {
  services: HomeService[]
  discounted: Discounted[]
  categories: { id: number; name: string; icon: string | null }[]
  rounds: RoundData[]
  favorites: HomeService[]
  slides: unknown[]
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
  if (checking || signedIn===null || business) return business ? <Loader label="İşletme paneli açılıyor…" className="section-container flex justify-center py-12" /> : <Loader label="Yükleniyor…" className="section-container flex justify-center py-12" />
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
      const [services, discounted, categories, rounds, favorites, slides] = await Promise.all([
        api('/api/home?kind=services').then((r) => (r.data || []) as HomeService[]),
        soft<Discounted[]>('/api/home?kind=discounted', []),
        soft<Feed['categories']>('/api/home?kind=categories', []),
        soft<RoundData[]>('/api/home?kind=rounds', []),
        account ? soft<HomeService[]>('/api/home?kind=favorites', []) : Promise.resolve([] as HomeService[]),
        // Read with the feed, so the pictures are in the first paint of the sections and push nothing down later.
        soft<unknown[]>('/api/home?kind=slides', []),
      ])
      if (mine !== generation.current) return
      setFeed({ services, discounted, categories, rounds, favorites, slides })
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
  // With the location preference off (Profilim → Tercihler) nothing is read; the point is shared with the other lists.
  const fix = useRef(0)
  const locate = useCallback((asked: boolean) => {
    const id = ++fix.current
    if (!locationEnabled()) {
      if (asked) setLocationNote('Konumu Profilim → Tercihler bölümünden açın.')
      return
    }
    if (!navigator.geolocation) {
      if (asked) setLocationNote('Tarayıcınız konum paylaşımını desteklemiyor.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (id !== fix.current || !locationEnabled()) return
        const next = { latitude: p.coords.latitude, longitude: p.coords.longitude }
        setLocation(next)
        setStoredPoint(next)
        setLocationNote('')
      },
      () => {
        if (id !== fix.current) return
        setLocation(null)
        setStoredPoint(null)
        if (asked) setLocationNote('Konum alınamadı. Tarayıcınızın konum iznini kontrol edin.')
      },
      { timeout: 10000, maximumAge: 0 },
    )
  }, [])
  useEffect(() => {
    let status: PermissionStatus | undefined
    let active = true
    const ask = () => locate(true)
    const cancelFix = () => { ++fix.current }
    function refresh() {
      if (document.hidden) return
      if (status?.state === 'granted' && locationEnabled()) locate(false)
      else {
        cancelFix()
        setLocation(null)
        setStoredPoint(null)
      }
    }
    window.addEventListener('th-home-locate', ask)
    navigator.permissions?.query({ name: 'geolocation' }).then(result => {
      if (!active) return
      status = result
      status.addEventListener('change', refresh)
      document.addEventListener('visibilitychange', refresh)
      refresh()
    }).catch(() => {})
    return () => {
      active = false
      cancelFix()
      status?.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('th-home-locate', ask)
    }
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
    <PanelPage variant="grid" className="relative pt-3 md:pt-5 lg:pt-6">
      <div className="hidden lg:block glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      <h1 className="sr-only">Profesyonel Oto Yıkama</h1>
      {/* Phone sizes of the page box and of every section add 16px; the box's own is taken back here, so titles and cards start 16px from the edge. */}
      <div className="max-md:-mx-4 md:max-lg:-mx-6 lg:contents">
      {/* The running appointment opens the page; everyone else gets the way in. */}
      <section className="section-container mb-4 lg:mb-7">
        {account
          ? <LiveAppointment key={account.id} userId={account.id} variant="band" fallback={<AppointmentInvite />} />
          : <AppointmentInvite />}
      </section>
      <section className="section-container mb-6 relative z-20">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
          {/* Phone: the field takes the whole row; from lg the basis lets the buttons wrap under it instead of squeezing it. */}
          <div className="w-full min-w-0 lg:flex-1 lg:basis-60">
            <HomeSearch query={query} onChange={setQuery} signedIn={signedIn === true} categories={view?.categories}/>
          </div>
          {/* The app has neither button in this row: below lg the row is not drawn. The heart moves to the header
              (HomeHeader.tsx presses this hidden trigger) and /hizmet-sec stays behind the header's home link. */}
          <div className="hidden lg:contents">
            {account && <FavoritesTrigger userId={account.id}/>}
          <Link className="inline-flex min-h-11 items-center rounded-xl px-4 text-[13px] font-medium text-th-fg-muted hover:text-th-fg lg:border lg:border-th-border/25 lg:text-sm lg:font-semibold lg:text-th-fg" href="/hizmet-sec">Hizmet seç</Link>
          </div>
        </div>
      </section>

      {signedIn === false && <GuestBanner />}

      {showError ? (
        <ConnectionError kind={error as ErrorKind} retrying={retrying} onRetry={load} />
      ) : !feed || !view ? (
        <section className="section-container mb-16" aria-busy="true">
          <div className="glass-card p-8 text-center text-th-fg-sub"><Loader label="Yükleniyor..." /></div>
        </section>
      ) : (
        <>
          <HomeTutorial accountId={customerId}/>
          {/* The board: the services, the wash types and the campaign pictures on the left; the rights, the weather and the
              region on the right (4 of 12 columns from lg). On the phone the right column follows the left one. */}
          <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-7">
            <div className="flex flex-col gap-6 lg:col-span-8 lg:gap-7 [&>section]:w-full">
              <PanoServices nearest={view.nearest} topRated={view.topRated} deals={view.discounted} located={!!location} onLocate={() => locate(true)} />
              {locationNote && <p role="status" className="section-container -mt-2 text-[13px] font-medium text-th-fg-sub lg:-mt-2">{locationNote}</p>}
              <PanoTypes categories={view.categories} />
              <HomeSlides slides={feed.slides} fallback={
                <section aria-label="Oto yıkama" className="section-container mb-6 hidden lg:grid lg:grid-cols-3 lg:gap-4">
                  <Link href={loyalty?.hasReward ? '/randevu?hediye=1' : '/randevu'} className="flex items-center gap-3 rounded-2xl bg-amber-100 p-5 font-bold text-amber-950 hover:bg-amber-200">
                    <MciGift size={28} aria-hidden />{loyalty?.hasReward ? loyalty.availableRewards + ' hediye yıkama' : 'Hediye yıkama'}
                  </Link>
                  <Link href="/firsatlar" className="flex items-center gap-3 rounded-2xl bg-orange-100 p-5 font-bold text-orange-950 hover:bg-orange-200">
                    <MciTagHeartOutline size={28} aria-hidden />Fırsatlar
                  </Link>
                  <a href="#bolge" className="flex items-center gap-3 rounded-2xl bg-sky-100 p-5 font-bold text-sky-950 hover:bg-sky-200">
                    <MciMapMarkerPlus size={28} aria-hidden />
                    <span>Bölgenizdeki işletmeler<span className="block text-sm font-normal">Eklendiğinde haber ver</span></span>
                  </a>
                </section>
              } />
            </div>
            <div className="mt-6 flex flex-col gap-6 lg:col-span-4 lg:mt-0 lg:gap-7 [&>section]:w-full [&_section]:mb-0">
              <PanoRights loyalty={customerId != null ? loyalty : null} rounds={feed.rounds} />
              {signedIn && <WeatherCard />}
              <div id="bolge" className="home-region"><RegionAlert userId={customerId}/></div>
              <PanoMore />
            </div>
          </div>
          {/* The older sections stay one press away; none of them is lost. */}
          <details className="group mx-4 mt-6 overflow-hidden rounded-2xl border border-th-border/30 bg-white dark:bg-th-bg md:mx-6 lg:mx-0 lg:mt-7 [&_.section-container]:mx-0 [&_.section-container]:max-w-none [&_.section-container]:px-0">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14px] font-semibold text-th-fg [&::-webkit-details-marker]:hidden md:px-5">
              <span>Favoriler, şarj istasyonları, yorumlar ve daha fazlası</span>
              <MciChevronDown size={20} className="shrink-0 text-th-fg-sub transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="border-t border-th-border/20 px-4 pb-3 pt-1 md:px-5">
              <DiscountedWashes items={view.discounted} ctx={ctx} signedIn={signedIn === true} />
              <HomeOffers />
              <FlashStories rounds={feed.rounds} ctx={ctx} />
              <Favorites services={view.favorites} />
              <ChargingStations location={location} />
              <ReferralCard signedIn={signedIn === true} />
              <Reviews />
              <Tips />
            </div>
          </details>
          {customerId != null && loyalty && <LoyaltyBubble userId={customerId} loyalty={loyalty} />}
        </>
      )}
      </div>
    </PanelPage>
  )
}
