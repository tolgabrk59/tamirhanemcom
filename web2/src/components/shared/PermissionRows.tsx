'use client'
import { useCallback, useEffect, useState } from 'react'
import { MciBellOff, MciBellRing, MciCheckCircle, MciMapMarkerRadius } from '@/components/icons/mobil'
import { api, ensureGuest, mobileButton, token } from '@/lib/mobil'
import {
  BROWSER_SETTINGS, LOCATION_EVENT, campaignConsent, currentSubscription, iosNeedsHomeScreen, locationShared, notificationsEnabled,
  ownerKey, pushSupported, requestLocation, setCampaignConsent, setLocationEnabled, setNotificationsEnabled, setStoredPoint, subscribeDevice, unsubscribeDevice,
  setGeolocationGranted, updateCampaignConsent,
} from '@/lib/devicePermissions'

// Below lg the checkbox is drawn as the app's switch; from lg it stays the browser's checkbox.
export const phoneSwitch = "max-lg:relative max-lg:h-[26px] max-lg:w-11 max-lg:cursor-pointer max-lg:appearance-none max-lg:rounded-full max-lg:bg-gray-400 max-lg:transition-colors max-lg:before:absolute max-lg:before:left-0.5 max-lg:before:top-0.5 max-lg:before:size-[22px] max-lg:before:rounded-full max-lg:before:bg-white max-lg:before:shadow max-lg:before:transition-transform max-lg:before:content-[''] max-lg:checked:before:translate-x-[18px] motion-reduce:before:transition-none"
export const switchCls = 'w-5 h-5 shrink-0 accent-[#FBC300] max-lg:checked:bg-[#FBC300] ' + phoneSwitch

const row = 'flex items-center gap-3 border-t border-th-border/10 py-3 first:border-t-0'
const disc = 'grid size-10 shrink-0 place-items-center'
const IOS_MESSAGE = 'Safari’de Paylaş → Ana Ekrana Ekle seçeneğini kullanın. Ardından Tamirhanem’i ana ekrandan açın.'
const PUSH_DENIED = 'Bildirim izni verilmedi. ' + BROWSER_SETTINGS
const LOCATION_DENIED = 'Konum izni verilmedi. ' + BROWSER_SETTINGS
const PUSH_FAILED = 'Bildirim ayarı değiştirilemedi. Tekrar deneyin.'
const PUSH_UNREACHABLE = 'Bildirim servisine ulaşılamadı.'
const GRANTED_EVENT = 'th-permission-granted'

/** The two device permissions: "Bildirimler" is this browser's push subscription, "Konum" the point the lists sort by.
  * mode "intro": one button per row asks the browser (first visit); mode "settings": a switch (Profilim → Tercihler).
  * A refused browser is not asked again: the row says so and the control is locked. */
export function PermissionRows({ id, jwt = token(), mode = 'settings' }: { id: number | null; jwt?: string; mode?: 'intro' | 'settings' }) {
  const [pushOn, setPushOn] = useState(false)
  const [key, setKey] = useState('')
  const [pushBlocked, setPushBlocked] = useState(false)
  const [pushNote, setPushNote] = useState('')
  const [locationOn, setLocationOn] = useState(false)
  const [locationBlocked, setLocationBlocked] = useState(false)
  const [locationNote, setLocationNote] = useState('')
  const [busy, setBusy] = useState<'' | 'push' | 'location'>('')
  const [version, setVersion] = useState(0)
  // Campaign consent is a separate, off-by-default box; it exists only once the browser allows notifications.
  const [campaign, setCampaign] = useState(false)
  const [campaignNote, setCampaignNote] = useState('')

  useEffect(() => {
    let active = true
    // On as long as the preference is on and the point was shared (kept across pages) or the browser grants the location.
    const sync = () => { if (active) setLocationOn(locationShared()) }
    sync()
    setCampaign(campaignConsent())
    if (iosNeedsHomeScreen()) { setPushBlocked(true); setPushNote(IOS_MESSAGE) }
    else if (!pushSupported()) { setPushBlocked(true); setPushNote('Bu tarayıcıda web bildirimi kullanılamıyor.') }
    else {
      if (Notification.permission === 'denied') { setPushBlocked(true); setPushNote(PUSH_DENIED) }
      currentSubscription()
        .then(sub => { if (active) setPushOn(!!sub && (id === null || localStorage.getItem(ownerKey) === String(id)) && Notification.permission === 'granted') })
        .catch(() => {})
      api('browser-push/key').then(result => { if (active) setKey(result.publicKey) }).catch(() => {})
    }
    navigator.permissions?.query({ name: 'geolocation' })
      .then(access => {
        if (!active) return
        if (access.state === 'denied') { setLocationBlocked(true); setLocationNote(LOCATION_DENIED) }
        else if (access.state === 'granted') { setGeolocationGranted(); sync() }
      })
      .catch(() => {})
    const changed = () => setVersion(v => v + 1)
    window.addEventListener(LOCATION_EVENT, sync)
    window.addEventListener('th-push-change', changed)
    return () => { active = false; window.removeEventListener(LOCATION_EVENT, sync); window.removeEventListener('th-push-change', changed) }
  }, [id, jwt, version])

  const togglePush = useCallback(async () => {
    if (busy) return
    setBusy('push')
    setPushNote('')
    try {
      if (pushOn) {
        await unsubscribeDevice(jwt)
        setNotificationsEnabled(false)
        setPushOn(false)
        return
      }
      if (Notification.permission === 'denied') { setPushBlocked(true); setPushNote(PUSH_DENIED); return }
      // The public key is read on the click: a guest gets the guest session first, so the request carries it.
      let publicKey = key
      if (!publicKey) {
        if (id === null) { try { await ensureGuest() } catch { setPushNote(PUSH_UNREACHABLE); return } }
        try { publicKey = (await api('browser-push/key')).publicKey } catch { setPushNote(PUSH_UNREACHABLE); return }
        if (!publicKey) { setPushNote(PUSH_UNREACHABLE); return }
        setKey(publicKey)
      }
      const result = await subscribeDevice(id, publicKey, jwt, campaign)
      if (result === 'denied') { setPushBlocked(true); setPushNote(PUSH_DENIED); return }
      if (result === 'unsupported') { setPushBlocked(true); setPushNote('Bu tarayıcıda web bildirimi kullanılamıyor.'); return }
      if (result !== 'subscribed') { setPushNote(result === 'failed' && !key ? PUSH_UNREACHABLE : PUSH_FAILED); return }
      setNotificationsEnabled(true)
      setPushOn(true)
      window.dispatchEvent(new CustomEvent(GRANTED_EVENT, { detail: 'notifications' }))
    } catch { setPushNote(PUSH_FAILED) }
    finally {
      setBusy('')
      window.dispatchEvent(new Event('th-push-change'))
    }
  }, [busy, pushOn, key, id, jwt, campaign])

  const toggleCampaign = useCallback(async (checked: boolean) => {
    if (busy) return
    if (!pushOn) return
    setBusy('push')
    setCampaignNote('')
    try {
      let publicKey = key
      if (!publicKey) {
        try { publicKey = (await api('browser-push/key')).publicKey } catch { publicKey = '' }
      }
      const result = publicKey ? await updateCampaignConsent(checked, publicKey, id, jwt) : 'failed'
      if (result !== 'subscribed') { setCampaignNote('Değiştirilemedi. Tekrar deneyin.'); return }
      setCampaignConsent(checked)
      setCampaign(checked)
      setCampaignNote(checked ? 'Kampanya bildirimleri açık' : 'Kampanya bildirimleri kapalı')
    } catch { setCampaignNote('Değiştirilemedi. Tekrar deneyin.') }
    finally { setBusy('') }
  }, [busy, pushOn, key, id, jwt])

  const toggleLocation = useCallback(async () => {
    if (busy) return
    setBusy('location')
    setLocationNote('')
    if (locationOn) { setLocationEnabled(false); setStoredPoint(null); setLocationOn(false); setBusy(''); return }
    const result = await requestLocation()
    if (result === 'granted') {
      setLocationEnabled(true)
      setLocationOn(true)
      setLocationBlocked(false)
      window.dispatchEvent(new CustomEvent(GRANTED_EVENT, { detail: 'location' }))
    }
    else if (result === 'denied') { setLocationBlocked(true); setLocationNote(LOCATION_DENIED) }
    else setLocationNote(result === 'unsupported' ? 'Bu tarayıcıda konum kullanılamıyor.' : 'Konum alınamadı. Tekrar deneyin.')
    setBusy('')
  }, [busy, locationOn])

  const intro = mode === 'intro'
  return <>
    <section data-permission="notifications" className={row}>
      <span aria-hidden className={disc + ' ' + (pushOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-th-fg')}>
        {pushOn ? <MciCheckCircle size={28}/> : pushBlocked ? <MciBellOff size={28}/> : <MciBellRing size={28}/>}
      </span>
      <div className="min-w-0 flex-1">
        <strong>Bildirimler</strong>
        <p className="text-sm text-th-fg-sub">{pushOn ? 'Bu cihazda açık' : 'Randevu ve kampanya haberleri bu cihaza gelsin'}</p>
        {pushNote && <p role="status" className="text-sm">{pushNote}</p>}
        {pushOn && <label className="mt-2 flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#FBC300]" checked={campaign} disabled={!!busy} onChange={e => toggleCampaign(e.target.checked)} />
          <span>
            <span className="block font-medium">Kampanya ve indirim bildirimleri gelsin</span>
            <span className="block text-xs text-th-fg-sub">Ticari elektronik ileti için onayım; istediğim zaman kapatabilirim.</span>
            {campaignNote && <span role="status" className="mt-1 block font-medium">{campaignNote}</span>}
          </span>
        </label>}
      </div>
      {intro && !pushOn
        ? !pushBlocked && <button type="button" disabled={!!busy} className={mobileButton + ' shrink-0'} onClick={togglePush}>Bildirimlere izin ver</button>
        : <input type="checkbox" role="switch" aria-label="Bildirimler" className={switchCls} checked={pushOn} disabled={!!busy || (!pushOn && pushBlocked)} onChange={togglePush} />}
    </section>
    <section data-permission="location" className={row}>
      <span aria-hidden className={disc + ' ' + (locationOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-th-fg')}>
        {locationOn ? <MciCheckCircle size={28}/> : <MciMapMarkerRadius size={28}/>}
      </span>
      <div className="min-w-0 flex-1">
        <strong>Konum</strong>
        <p className="text-sm text-th-fg-sub">{locationOn ? 'Yakınımdaki servisler sıralanıyor' : 'Yakınındaki servisleri görmek için konumunu paylaş'}</p>
        {locationNote && <p role="status" className="text-sm">{locationNote}</p>}
      </div>
      {intro && !locationOn
        ? !locationBlocked && <button type="button" disabled={!!busy} className={mobileButton + ' shrink-0'} onClick={toggleLocation}>Konumuma izin ver</button>
        : <input type="checkbox" role="switch" aria-label="Konum" className={switchCls} checked={locationOn} disabled={!!busy || (intro && locationBlocked)} onChange={toggleLocation} />}
    </section>
  </>
}
