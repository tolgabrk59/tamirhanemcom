'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { api, token } from '@/lib/mobil'
import { loginBusiness, selectBusiness, type Account } from '@/lib/business-selection'
import { loginDestination } from '@/lib/loginDestination'
import SocialLogin from './SocialLogin'
import SocialRegistration, { type SocialProfile } from './SocialRegistration'
import SocialLink, { LINK_BACK, LINK_ERRORS, LINK_FAILED, LINK_TEXT_ID } from './SocialLink'
import OtpStep from './OtpStep'
import { LegalLink } from './LegalReader'
import { LOGIN_FAILED, LOGIN_OFFLINE, LOGIN_SUCCESS, PHOTO_FAILED, PostRegisterVehicle, RegisterPhoto, WELCOME, uploadRegisterPhoto } from './RegisterSteps'
import { motion, AnimatePresence } from 'framer-motion'
import { Loader2 } from '@/components/icons'
import {
  IonAlertCircle, IonAtOutline, IonBusiness, IonCalendarOutline, IonCallOutline, IonCarSport, IonCheckmarkCircle, IonChevronDown,
  IonChevronForward, IonClose, IonCloseCircle, IonConstruct, IonEyeOffOutline, IonEyeOutline, IonGiftOutline, IonKey, IonLocationOutline,
  IonLockClosedOutline, IonLogIn, IonMailOutline, IonPersonAdd, IonPersonOutline, IonShieldCheckmark, IonWarning, MciArrowLeft, MciCarKey,
} from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
import {
  ageOn, availabilityState, CHECK_UNREACHABLE, cleanPassword, cleanReferralCode, cleanUsername, formatPhone, loginInputError, referralState, referralToSend,
  registrationError, LOGIN_NETWORK_ERROR, LOGIN_UNEXPECTED_ERROR, NAME_MAX, OTP_LENGTH_ERROR, PASSWORD_MAX, REFERRAL_DEBOUNCE_MS, REFERRAL_IDLE,
  REFERRAL_MAX, REFERRAL_MIN, REFERRAL_STORAGE_KEY, USERNAME_MAX, type Availability, type ReferralState,
} from '@/lib/authRules'

// Apple sends the identity token once (login) and never keeps it: a new account is continued with the
// backend's 30-minute kayitBileti, held in this state only (never storage).
// Error text for every auth endpoint answer: routes answer `error` as a string, the shared
// rate limiter answers `error:{code,message}` on 429 (rate-limit.ts:108-113). Only a non-empty string is returned.
export function errorText(value:unknown,fallback:string):string{
  const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():''
  const object=typeof value==='object'&&value!==null?(value as {message?:unknown}):null
  return text(value)||text(object?.message)||fallback
}

// Name of each provider as the app's fallback line says it (SignIn.tsx:168,232,291; SignUp.tsx:755,797,838).
const SOCIAL_PROVIDER: Record<string, string> = { google: 'Google', apple: 'Apple', facebook: 'Facebook' }
// Text of a social request that failed before or around its answer, as the app's hooks word it. Sign-in: no connection is
// the hooks' catch line (useGoogleAuth.ts:159, useFacebookAuth.ts:153) or, for Apple, its own (useAppleAuth.ts:106-109); an
// unreadable body is "Sunucu yanıtı geçersiz." (useGoogleAuth.ts:127, useFacebookAuth.ts:121), for Apple its fallback (:50,101).
// Sign-up: every failure is the register catch line (useGoogleAuth.ts:199, useFacebookAuth.ts:193, useAppleAuth.ts:119) but an unreadable Apple body, "Kayıt yapılamadı." (useAppleAuth.ts:50,116).
export function socialErrorText(e:unknown,provider:string,registering:boolean):string{
  const apple=provider==='apple'
  if(e instanceof TypeError)return apple&&!registering?'Apple ile giriş yapılamadı. Lütfen tekrar deneyin.':'Bağlantı hatası. Lütfen tekrar deneyin.'
  if(e instanceof SyntaxError){
    if(registering)return apple?'Kayıt yapılamadı.':'Bağlantı hatası. Lütfen tekrar deneyin.'
    return apple?'Apple ile giriş yapılamadı.':'Sunucu yanıtı geçersiz.'
  }
  return (e as Error).message
}

type SocialCredential = {
  provider: string; idToken?: string; accessToken?: string; action?: string
  identityToken?: string; nonce?: string; authorizationCode?: string; givenName?: string; familyName?: string; kayitBileti?: string
  profile?: SocialProfile; password?: string
}
const credentialKey = (c: SocialCredential) => c.provider+'|'+String(c.kayitBileti??c.idToken??c.accessToken??'')

// Short type names of the mobile business picker (SignIn getServiceTypeLabel); anything else is 'Servis'.
const SERVICE_TYPES: Record<string, string> = {
  car_wash: 'Oto Yıkama', industrial: 'Sanayi', roadside: 'Yol Yardım', car_rental: 'Araç Kiralama', insurance: 'Sigorta',
}
// Their icons (SignIn getServiceTypeIcon).
const SERVICE_ICONS: Record<string, typeof IonBusiness> = {
  car_wash: IonCarSport, industrial: IonConstruct, roadside: IonWarning, car_rental: IonKey, insurance: IonShieldCheckmark,
}
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TITLE_ID = 'login-modal-title'
// Ids of the two register fields whose inline error is tied to the input (aria-describedby) and announced.
const USERNAME_ERROR_ID = 'register-username-error'
const PHONE_ERROR_ID = 'register-phone-error'
// The form's own button (brand yellow) and the one that goes to the other tab (grey); the box is globals.css .auth-button.
const SUBMIT = 'auth-button auth-stripe bg-[#FBC300] text-[#5A5A5A]'
const SWITCH = 'auth-button auth-stripe bg-[#555] text-white'

// Phone look (below lg) of the app's GlobalHeader and of the fields of SignIn.tsx (inputWrapper) and SignUp.tsx (inputRowModern).
// The yellow of the app is too pale for text on white: links take amber-800, placeholders a grey of 4.5:1.
const PHONE_HEAD = 'lg:hidden sticky top-0 z-10 flex min-h-[88px] flex-col items-center justify-center bg-gradient-to-b from-[#FFD32E] to-[#FBC300] px-[74px] py-2 text-center text-[#5A5A5A] shadow-lg'
const PHONE_LOGIN = 'max-lg:h-12 max-lg:border-[1.5px] max-lg:bg-[#F9FAFB] max-lg:pl-11 max-lg:focus:border-[#FBC300] max-lg:focus:bg-white dark:max-lg:bg-th-overlay/5 dark:max-lg:focus:bg-th-overlay/5 max-lg:placeholder:text-gray-500 dark:max-lg:placeholder:text-th-fg-sub'
const PHONE_REGISTER = 'max-lg:h-12 max-lg:bg-[#F3F4F6] dark:max-lg:bg-th-overlay/5 max-lg:placeholder:text-[#676E7C] dark:max-lg:placeholder:text-th-fg-sub'
const LOGIN_ICON = 'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none max-lg:left-3.5 max-lg:size-5 max-lg:text-gray-500 dark:max-lg:text-th-fg-sub max-lg:[div:focus-within>&]:text-[#FBC300]'
const REGISTER_ICON = 'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none max-lg:size-[18px] max-lg:text-[#FBC300]'
const EYE = 'absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg transition-colors max-lg:right-0 max-lg:flex max-lg:size-11 max-lg:items-center max-lg:justify-center max-lg:text-gray-500 dark:max-lg:text-th-fg-sub'
const LOGIN_LABEL = 'text-xs font-medium text-th-fg-sub max-lg:block max-lg:text-[13px] max-lg:font-semibold max-lg:text-th-fg'

// With an id the text is the field's announced error (role="alert" fires once, when it appears;
// the node stays the same while the text does, so typing does not repeat it); without one it is a plain hint.
function FieldError({ text, id }: { text: string | false; id?: string }) {
  return text ? <p id={id} role={id ? 'alert' : undefined} className="text-xs text-red-600 dark:text-red-400">{text}</p> : null
}

interface ThUser { id: number; username: string; jwt: string; name?: string; email?: string; phone?: string; firstName?: string; lastName?: string }

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
  onLogin: (user: ThUser) => void
  defaultTab?: 'login' | 'register'
  introRegistration?:boolean
  defaultEmail?: string
  /** How long "Giriş Başarılı!" stays up before the redirect; the app shows it 1200 ms (SignIn.tsx:404). */
  feedbackMs?: number
}

export default function LoginModal({
  isOpen,
  onClose,
  onLogin,
  defaultTab = 'login',
  introRegistration = false,
  defaultEmail,
  feedbackMs = 1200,
}: LoginModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab)

  const [choice, setChoice] = useState<{ account: Account; user: ThUser; previous: string } | null>(null)
  // Count of every close (abandonPending). An attempt remembers the count it started at: a business check that answers
  // after a close shows no picker for a window that is gone (reopen would offer the old account and its token).
  const closeGen = useRef(0)
  const loginAttempt = useRef({ version: 0 })
  // The last attempt that started. A sign-in the server has already granted (the password answer, a social answer) is
  // not cancelled by closing the window any more, neither during "Giriş Başarılı!" nor while the business check is in
  // flight: th_user is written and the redirect runs once, whenever the close comes (the app's own 1200 ms timer runs
  // on regardless, SignIn.tsx:401-404). Only a newer attempt or a session another tab wrote in the meantime stops it;
  // the close still bumps the version for everything that has no answer yet (abandonPending, invalidate).
  const newest = useRef(0)
  // Social SDK callback generation, owned here: every close path bumps it synchronously, so a credential
  // that arrives during the exit animation (AnimatePresence keeps the child mounted) or after a rapid
  // reopen is refused by SocialLogin before it can start socialLogin.
  // Synchronous invalidation of in-flight auth requests: any registration form edit, tab switch, going back
  // from the OTP step or closing abandons the pending attempt (its answer is dropped by the stale checks).
  const invalidate = () => { loginAttempt.current.version++ }
  const socialGen = useRef(0)
  // Same-tick duplicate guard: `loading` is state and not yet re-rendered when two SDK callbacks or two
  // submit clicks land in one tick; the ref is set synchronously and owned by the attempt that set it.
  const socialSubmitting = useRef<number | null>(null)
  // Session change while the modal stays open: the Google SDK callback is bound once per mount with its
  // generation, so the buttons remount (key) to re-bind; the ref bump above still rejects the old callback.
  const [socialEpoch,setSocialEpoch]=useState(0)
  // Every close path (X, overlay, Escape, prop-driven close, session change) runs abandonPending()
  // synchronously: an in-flight social/OTP request loses ownership of every flag and ref, so a request
  // that never settles cannot block the next login.
  // Synchronous invalidation shared by every close path (refs + state setters only, so it is stable): no
  // in-flight request keeps loading, the OTP owner or the same-tick social guard, and a half-finished social
  // registration is dropped with its ticket/token (never re-submitted against a newer session). The business
  // picker goes with it: X, backdrop and Escape close it like the rest of the window, without a sign-in.
  const abandonPending = useCallback(() => {
    closeGen.current++
    socialGen.current++
    loginAttempt.current.version++
    loadingAttempt.current = null; setLoading(false)
    socialSubmitting.current = null
    otpOwner.current = null; setOtpSending(false)
    socialPendingRef.current = null; setSocialPending(null)
    socialLinkRef.current = null; setSocialLink(null)
    setChoice(null)
  }, [])
  const requestClose = useCallback(() => { abandonPending(); onClose() }, [abandonPending, onClose])
  useEffect(() => {
    const attempt = loginAttempt.current
    function cancel() {
      if (loginAttempt.current === attempt) attempt.version++
      abandonPending()
      setSocialEpoch(e=>e+1)
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === 'th_user') cancel()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('th-auth', cancel)
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidate the exact request generation
      const cleanupAttempt = loginAttempt.current
      if (cleanupAttempt === attempt) cleanupAttempt.version++
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('th-auth', cancel)
    }
  }, [isOpen, abandonPending])

  // Keep the new token private until a business is chosen. Publishing earlier can
  // trigger a reload on the booking page or load appointments for the first service.
  function finishLogin(user: ThUser, previous: string, business?: { account: Account; id: number }) {
    if (previous !== token()) return
    if (business) selectBusiness(business.account, business.id)
    localStorage.setItem('th_user', JSON.stringify(user))
    window.dispatchEvent(new Event('th-auth'))
    onLogin(user)
    requestClose()
    const destination = loginDestination(location.pathname, location.search, location.hash, !!business)
    // Leaving the landing page replaces it: Back must not show it to a signed-in visitor.
    if (destination) location[location.pathname === '/' ? 'replace' : 'assign'](destination)
  }

  async function resolveLogin(user: ThUser, previous: string, attempt: number, opened: number) {
    const account: Account = await api('account', 'GET', undefined, user.jwt)
    // Granted already (see `newest`): a close while this check was in flight does not cancel the sign-in.
    if (newest.current !== attempt || previous !== token()) return
    if (account.id !== user.id) throw Error('Oturum doğrulanamadı.')
    const selected = loginBusiness(account)
    if (!selected && (account.services?.length ?? 0) > 1) {
      // A choice needs the window: closed since the attempt began (X, backdrop, Escape), so nothing is left to choose from.
      if (closeGen.current !== opened) return
      setChoice({ account, user, previous })
      return
    }
    finishLogin(user, previous, selected ? {account, id: selected.id} : undefined)
  }

  // Login
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  // The fields "Tekrar Dene" gives the focus to (retryLogin).
  const identifierRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  // Register
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form')
  // First name shown on the post-registration welcome step; null while it is hidden
  const [welcomeName, setWelcomeName] = useState<string | null>(null)
  // Words over the step: the app's "Kayıt tamamlandı!" (Onboarding.tsx:4006) or the social "Kayıt Başarılı!" (CompleteGoogleProfile.tsx:393)
  const [welcomeTitle, setWelcomeTitle] = useState<string>(WELCOME.register.title)
  const [welcomeMessage, setWelcomeMessage] = useState<string>(WELCOME.register.message)
  // A failed photo upload is noted on the step; the account itself is not touched.
  const [photoNote, setPhotoNote] = useState<string | null>(null)
  // Leaves the window: also 'Misafir olarak devam et', 'Şimdilik geç' and 'Daha sonra ekleyeceğim'. From the
  // landing page it goes on to the service hub, on any other page the visitor (and a draft there) stays.
  const closeWelcome = useCallback(() => {
    setWelcomeName(null)
    requestClose()
    const destination = loginDestination(location.pathname, location.search, location.hash, false)
    if (destination) location[welcomeName !== null ? 'replace' : 'assign'](destination)
  }, [requestClose, welcomeName])
  // The vehicle is saved: on to the service hub, as the garage's post-register form and the app's completeOnboarding.
  const vehicleSaved = useCallback(() => {
    setWelcomeName(null)
    requestClose()
    location[location.pathname === '/' ? 'replace' : 'assign']('/hizmet-sec')
  }, [requestClose])
  // X, backdrop and Escape: a finished sign-up leaves like 'Daha sonra ekleyeceğim'.
  const dismiss = useCallback(() => {
    if (welcomeName !== null) closeWelcome()
    else requestClose()
  }, [welcomeName, closeWelcome, requestClose])
  const [regFirst, setRegFirst] = useState('')
  const [regLast, setRegLast] = useState('')
  const [regUsername, setRegUsername] = useState('')
  const [regBirthDate, setRegBirthDate] = useState('')
  const [regEmail, setRegEmail] = useState('')
  // Optional section (e-mail, referral code); prefilled values open it so nothing is sent unseen.
  const [moreInfo, setMoreInfo] = useState(false)
  useEffect(() => {
    if (isOpen && defaultEmail) { setRegEmail(defaultEmail); setMoreInfo(true) }
  }, [isOpen, defaultEmail])
  const [referralCode, setReferralCode] = useState('')
  const [referral, setReferral] = useState<ReferralState>(REFERRAL_IDLE)
  const [referralChecking, setReferralChecking] = useState(false)
  const referralRequest = useRef(0)
  const referralTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [regPhone, setRegPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [birthTouched, setBirthTouched] = useState(false)
  // Live phone for the SMS round trip: the OTP step may only open for the number the code was sent to.
  const regPhoneRef = useRef('')
  const editPhone = (value: string) => { invalidate(); regPhoneRef.current = value; setRegPhone(value) }
  // Registered-number check while the number is typed (as the mobile hook: complete number, 500 ms), so the user
  // learns it before any SMS. The form submit asks again; a failed check shows nothing.
  const [phoneState, setPhoneState] = useState<Availability>({ status: 'idle' })
  const regPhoneDigits = regPhone.replace(/\D/g, '')
  useEffect(() => {
    setPhoneState({ status: 'idle' })
    if (!/^5\d{9}$/.test(regPhoneDigits)) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/auth/availability?type=phone&value=' + regPhoneDigits, { signal: controller.signal, cache: 'no-store' })
        if (res.ok) setPhoneState(availabilityState(await res.json()))
      } catch {}
    }, 500)
    return () => { clearTimeout(timer); controller.abort() }
  }, [regPhoneDigits])
  const [regPassword, setRegPassword] = useState('')
  const [regPasswordRepeat, setRegPasswordRepeat] = useState('')
  // Profile photo of the optional part (Onboarding.tsx:3271-3283); uploaded once the account exists.
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [showRegPass, setShowRegPass] = useState(false)
  const [showRegRepeat, setShowRegRepeat] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpSentAt, setOtpSentAt] = useState<number | null>(null)
  const [otpSending, setOtpSending] = useState(false)
  const [consentTerms, setConsentTerms] = useState(false)
  const [consentKvkk, setConsentKvkk] = useState(false)
  const [consentExplicit, setConsentExplicit] = useState(false)
  const [consentMarketing, setConsentMarketing] = useState(false)

  // Common
  const [socialPending,setSocialPending]=useState<SocialCredential|null>(null)
  // Mirror for guards inside handlers; cancel() and every setSocialPending keep it in sync.
  const socialPendingRef = useRef<SocialCredential|null>(null)
  // "Hesabınızı bağlayın" step (409 ACCOUNT_LINK_REQUIRED): the provider token waits in the ref only, for as long as the step
  // is open. The state holds what is drawn; the password lives in the step itself and goes with it.
  const socialLinkRef = useRef<SocialCredential|null>(null)
  const [socialLink, setSocialLink] = useState<{ provider: string; code?: string; error?: string } | null>(null)
  // Leaves the step from inside the open window (Vazgeç, a tab, a new attempt): token gone, a link request in flight disowned.
  const dropLink = () => {
    if (!socialLinkRef.current) return
    socialLinkRef.current = null
    setSocialLink(null)
    socialSubmitting.current = null
    invalidate()
    loadingAttempt.current = null
    setLoading(false)
  }
  const [loading, setLoading] = useState(false)
  // The request currently owning `loading`; a superseded request must not clear a newer one's flag.
  const loadingAttempt = useRef<number | null>(null)
  // Ownership-guarded cleanup: only the request that still owns `loading` may clear it (finally path).
  const release = (attempt: number) => { if (loadingAttempt.current === attempt) { loadingAttempt.current = null; setLoading(false) } }
  const otpOwner = useRef<symbol | null>(null)
  // Synchronous invalidation shared by every close path: no in-flight request keeps loading, the OTP
  // owner or the same-tick social guard, and a half-finished social registration is dropped with its
  // ticket/token (it must not be re-submitted against a newer session; the OTP form unmounts with it).
  const [error, setError] = useState<string | null>(null)
  // Title over `error` for the app's sign-in windows ("Giriş Başarısız", "Bağlantı Hatası"; SignIn.tsx:422-439; social: "Giriş Başarısız"
  // for every path, SignIn.tsx:163-169,212-217,231-233,286-292,336-341); plain messages have none.
  // Under a title the app's window has "Tekrar Dene" (SignIn.tsx:942-962); see retryLogin.
  const [errorTitle, setErrorTitle] = useState<string | null>(null)
  // "Giriş Başarılı!" (SignIn.tsx:389-394): up for feedbackMs before the business check and the redirect.
  const [feedback, setFeedback] = useState<{ title: string; message: string } | null>(null)

  // Tab change → reset error
  const switchTab = (t: 'login' | 'register') => {
    // A pending social registration owns the form area: the tabs are locked and, for a programmatic call,
    // nothing is invalidated before the guard (the pending attempt and its loading flag stay intact).
    if(socialPendingRef.current)return
    invalidate()
    loadingAttempt.current = null
    setTab(t)
    setError(null)
    setLoading(false)
    dropLink()
    setErrorTitle(null)
    setFeedback(null)
    if (t === 'register') setRegStep('form')
  }
  // "Hesap Oluştur" of the "Hesap Gerekli" window (Onboarding.tsx:3900-3911): back to the registration form.
  const createAccount = () => { setWelcomeName(null); switchTab('register') }

  // Referral code: checked 500 ms after typing stops, from 3 characters; the result never blocks sign-up
  const validateReferral = async (code: string) => {
    const id = ++referralRequest.current
    if (code.length < REFERRAL_MIN) {
      setReferral(REFERRAL_IDLE)
      setReferralChecking(false)
      return
    }
    setReferralChecking(true)
    let next: ReferralState
    try {
      const res = await fetch('/api/auth/referral?code=' + encodeURIComponent(code), { cache: 'no-store' })
      next = referralState(res.status, await res.json().catch(() => null))
    } catch {
      next = referralState(0, null)
    }
    if (id !== referralRequest.current) return
    setReferral(next)
    setReferralChecking(false)
  }

  const changeReferral = (value: string) => {
    const code = cleanReferralCode(value)
    setReferralCode(code)
    if (referralTimer.current) clearTimeout(referralTimer.current)
    // Drop the previous answer so an edited code is never sent as validated
    referralRequest.current++
    setReferral(REFERRAL_IDLE)
    setReferralChecking(false)
    if (code.length >= REFERRAL_MIN) referralTimer.current = setTimeout(() => validateReferral(code), REFERRAL_DEBOUNCE_MS)
  }

  // Reset on open
  useEffect(() => {
    // Closing the modal invalidates every in-flight attempt (social and password) like a storage change.
    if (!isOpen) { abandonPending(); return }
    socialPendingRef.current=null
    setSocialPending(null)
    setWelcomeName(null)
    setWelcomeTitle(WELCOME.register.title)
    setWelcomeMessage(WELCOME.register.message)
    setPhotoFile(null)
    setPhotoNote(null)
    setErrorTitle(null)
    setFeedback(null)
    setTab(defaultTab)
    // A code stored by /ref/[code] opens the sign-up form directly, prefilled and validated
    let pending = ''
    try { pending = cleanReferralCode(localStorage.getItem(REFERRAL_STORAGE_KEY) || '') } catch {}
    if (pending.length >= REFERRAL_MIN) {
      if (referralTimer.current) clearTimeout(referralTimer.current)
      setReferralCode(pending)
      setMoreInfo(true)
      void validateReferral(pending)
    }
    if (defaultTab === 'register') setRegStep('form')
    setError(null)
    setLoading(false)
    // The 'Beni Hatırla' box is gone: clean what it stored.
    try { localStorage.removeItem('th_remember_user') } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultTab, introRegistration])

  // Focus: into the window when it opens (the card, not a field: no phone keyboard by itself) and again when the
  // picker or the welcome step replaces the form; back to the opener on close unless something else took it.
  const card = useRef<HTMLDivElement>(null)
  const openedBy = useRef<HTMLElement | null>(null)
  const lastFocus = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!isOpen) return
    openedBy.current = document.activeElement as HTMLElement | null
    const node = card.current
    return () => {
      const active = document.activeElement, opener = openedBy.current
      if (opener?.isConnected && (!active || active === document.body || node?.contains(active))) opener.focus({ preventScroll: true })
    }
  }, [isOpen])
  const view = choice ? 'choice' : welcomeName !== null ? 'welcome' : socialLink ? 'link' : 'form'
  useEffect(() => {
    const node = card.current
    if (!isOpen || !node) return
    const enter = () => {
      node.focus({ preventScroll: true })
      return node.contains(document.activeElement)
    }
    if (enter()) return
    // A native dialog that is still closing (DiscountPanel) keeps the rest of the page inert: try again once it is
    // gone. It has given the focus back to its own opener by then, so that is where ours returns to.
    const timer = setInterval(() => {
      const before = document.activeElement as HTMLElement | null
      if (!enter()) return
      clearInterval(timer)
      if (before && before !== document.body && !node.contains(before)) openedBy.current = before
    }, 50)
    return () => clearInterval(timer)
  }, [isOpen, view])

  // Escape closes; Tab stays inside the window
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
      const node = card.current
      if (e.key !== 'Tab' || !node) return
      const stops = [...node.querySelectorAll<HTMLElement>('a[href], button:enabled, input:enabled, iframe')]
        .filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0)
      const active = document.activeElement
      const outside = !node.contains(active)
      // A button disabled while it sends drops the focus to the body: go on from where it was.
      const lost = outside && node.contains(lastFocus.current) ? lastFocus.current : null
      const beside = lost && (e.shiftKey
        ? stops.filter(el => el.compareDocumentPosition(lost) & Node.DOCUMENT_POSITION_FOLLOWING).pop()
        : stops.find(el => el.compareDocumentPosition(lost) & Node.DOCUMENT_POSITION_PRECEDING))
      const target = beside || (e.shiftKey
        ? (outside || active === node || active === stops[0]) && stops[stops.length - 1]
        : (outside || active === stops[stops.length - 1]) && stops[0])
      if (target) { e.preventDefault(); target.focus() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, dismiss])

  // Scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  // ── Giriş ──────────────────────────────────────
  const socialLogin = async (credential: SocialCredential) => {
    // Closed (also during the exit animation) or a request already in flight: nothing starts.
    if(loading||!isOpen||socialSubmitting.current!==null)return
    // A registration can only continue from the registration that is still pending (same provider,
    // same ticket/token); a stale OTP submit after cancel() finds nothing and stops here.
    if(credential.action==='register'){
      const pending=socialPendingRef.current
      if(!pending||credentialKey(pending)!==credentialKey(credential))return
    }
    // Linking likewise needs its step to be open still; any other attempt ends a waiting step.
    const linking=credential.action==='link'
    if(linking){if(!socialLinkRef.current||credentialKey(socialLinkRef.current)!==credentialKey(credential))return}
    else dropLink()
    // The window of an earlier error (also its title) goes with the attempt that starts here.
    setLoading(true);setError(null);setErrorTitle(null)
    if(linking)setSocialLink({provider:credential.provider})
    const previous = token(), attempt = ++loginAttempt.current.version
    const registering=credential.action==='register'
    const provider=SOCIAL_PROVIDER[credential.provider]
    // The sign-in window ("Giriş Başarısız" + "Tekrar Dene") belongs to the sign-in tab: the social sign-up shows a plain line on
    // the profile form (CompleteGoogleProfile.tsx:420-424) and so does a social button on the sign-up tab (SignUp.tsx:755,782,797,838).
    const titled=tab==='login'&&!registering
    loadingAttempt.current = attempt
    socialSubmitting.current = attempt
    newest.current = attempt
    const opened = closeGen.current
    // Another tab changed th_user, the modal closed (cancel bumps the version) or a newer attempt
    // started while this request was in flight: its answer, error and session write are dropped.
    const stale=()=>attempt!==loginAttempt.current.version||previous!==token()
    try{
      const r=await fetch('/api/auth/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credential)})
      const d=await r.json()
      if(stale())return
      if(!d)throw Error('Beklenmeyen bir hata oluştu.')
      // The e-mail already has a password account: ask for that password once instead of refusing. Without the code (older
      // backend) the refusal below stays as it was. The step belongs to the sign-in tab, where Vazgeç returns to.
      if(!d.success&&!registering&&!linking&&d.code==='ACCOUNT_LINK_REQUIRED'&&(credential.idToken||credential.accessToken)){
        socialLinkRef.current={provider:credential.provider,idToken:credential.idToken,accessToken:credential.accessToken}
        setSocialLink({provider:credential.provider});setTab('login');return
      }
      if(linking&&(!r.ok||!d.success)){
        const code=typeof d.code==='string'?d.code:'',text=LINK_ERRORS[code]?.(provider,d.message)??LINK_FAILED
        // Nothing more to do with this token: back to the sign-in form, with the reason in its own box (catch).
        if(LINK_BACK.includes(code)){socialLinkRef.current=null;setSocialLink(null);throw Error(text)}
        setSocialLink({provider:credential.provider,code,error:text});return
      }
      if(!r.ok||!d.success)throw Error(errorText(d.message,registering?'Kayıt yapılamadı.':provider?provider+' ile giriş yapılamadı.':'Giriş yapılamadı.'))
      if(d.isNewUser){
        if(credential.provider==='apple'){
          if(typeof d.kayitBileti!=='string'||!d.kayitBileti)throw Error('Apple kaydı başlatılamadı. Lütfen Apple ile yeniden giriş yapın.')
          socialPendingRef.current={provider:'apple',kayitBileti:d.kayitBileti};setSocialPending(socialPendingRef.current);return
        }
        socialPendingRef.current={provider:credential.provider,idToken:credential.idToken,accessToken:credential.accessToken,profile:d.profile};setSocialPending(socialPendingRef.current);return
      }
      socialPendingRef.current=null;setSocialPending(null)
      socialLinkRef.current=null;setSocialLink(null)
      const userObj:ThUser={...d.user,jwt:d.jwt}
      if (!registering) return await resolveLogin(userObj, previous, attempt, opened)
      localStorage.setItem('th_user',JSON.stringify(userObj));window.dispatchEvent(new Event('th-auth'));onLogin(userObj)
      // A new account sees the welcome step (add a vehicle / skip) instead of closing; its words are the app's (CompleteGoogleProfile.tsx:393-394)
      setWelcomeTitle(WELCOME.social.title)
      setWelcomeMessage(WELCOME.social.message)
      setWelcomeName(d.user.firstName || d.user.name || '')
    }catch(e){
      // fetch rejects with TypeError (no connection), an unreadable body with SyntaxError; both texts are English. The app's
      // window puts "Giriş Başarısız" over every sign-in text, the connection one included (never a separate "Bağlantı Hatası").
      // While the link step is still open (no connection, unreadable answer) its own box says so.
      if(linking&&socialLinkRef.current){if(!stale())setSocialLink({provider:credential.provider,error:socialErrorText(e,credential.provider,false)})}
      else if(!stale()){setError(socialErrorText(e,credential.provider,registering));if(titled)setErrorTitle(LOGIN_FAILED)}
    }finally{if(socialSubmitting.current===attempt)socialSubmitting.current=null;release(attempt)}
  }
  const linkAccount = (password: string) => {
    if (socialLinkRef.current) void socialLogin({ ...socialLinkRef.current, action: 'link', password })
  }
  // The SMS reset is a page of its own; the token and the password go before the window is left (also for the back button's cache).
  const forgotPassword = () => { dropLink(); location.assign('/sifremi-unuttum') }
  // An Apple popup that failed before any request (no identity token, popup failure) carries the app's own text
  // (useAppleAuth.ts:92,109; SocialLogin has already refused a closed, reopened, disabled or superseded attempt) into the
  // box of the open tab: the sign-in window with "Giriş Başarısız" + "Tekrar Dene" (SignIn.tsx:231-233,942-962), a plain
  // line on the sign-up tab (SignUp.tsx:797). An empty message is the app's reset when a new attempt starts (SignIn.tsx:226).
  const socialSdkError = (message: string) => {
    setError(message||null)
    setErrorTitle(message&&tab==='login'?LOGIN_FAILED:null)
  }
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setErrorTitle(null)
    setFeedback(null)
    dropLink()
    const previous = token(), attempt = ++loginAttempt.current.version
    const invalid = loginInputError(identifier, password)
    if (invalid) {
      setError(invalid)
      return
    }
    setLoading(true)
    loadingAttempt.current = attempt
    newest.current = attempt
    const opened = closeGen.current
    const stale = () => attempt !== loginAttempt.current.version || previous !== token()
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const data = await res.json()
      // A closed modal, a newer attempt or a session changed in another tab invalidates this answer.
      if (stale()) return
      if (data.success) {
        const userObj: ThUser = {
          id: data.user.id,
          username: data.user.username,
          jwt: data.jwt,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone,
          firstName: data.user.firstName,
          lastName: data.user.lastName,
        }
        // "Giriş Başarılı!" as on mobile (SignIn.tsx:389-404): up for feedbackMs, then the business check and the redirect.
        setFeedback(LOGIN_SUCCESS)
        if (feedbackMs > 0) await new Promise(resolve => setTimeout(resolve, feedbackMs))
        // Granted by now: a close during the wait does not cancel it (see `newest`).
        if (newest.current !== attempt || previous !== token()) return
        setFeedback(null)
        await resolveLogin(userObj, previous, attempt, opened)
      } else {
        setErrorTitle(LOGIN_FAILED)
        setError(errorText(data.error, 'Kullanıcı adı veya şifre hatalı.'))
      }
    } catch (e) {
      if (!stale()) setError(e instanceof TypeError ? LOGIN_NETWORK_ERROR : LOGIN_UNEXPECTED_ERROR)
      if (!stale()) setErrorTitle(e instanceof TypeError ? LOGIN_OFFLINE : LOGIN_FAILED)
    } finally {
      release(attempt)
    }
  }
  // "Tekrar Dene" (SignIn.tsx:942-962): the app's button only closes its window; the typed values stay and nothing is
  // sent again (the user presses the sign-in button). Here the button goes with the message, so the focus would drop
  // to the body: it goes to the first empty field, else to the password. The same under a social sign-in's window
  // (SignIn.tsx:945-947): nothing is re-sent, the user chooses a button again.
  const retryLogin = () => {
    setError(null)
    setErrorTitle(null)
    const field = !identifier.trim() ? identifierRef : passwordRef
    field.current?.focus()
  }

  // ── Kayıt: 1) form → SMS kodu gönder ───────────
  const sendOtp = async (phone: string = regPhone) => {
    const res = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    }).catch(() => null)
    const data = res ? await res.json().catch(() => null) : null
    if (!data) throw new Error('SMS servisi şu an kullanılamıyor')
    if (!data.success) throw new Error(errorText(data.error, 'SMS gönderilemedi'))
    setOtpSentAt(Date.now())
  }

  const handleRegisterForm = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    dropLink()
    const invalid = registrationError({
      firstName: regFirst,
      lastName: regLast,
      username: regUsername,
      password: regPassword,
      passwordRepeat: regPasswordRepeat,
      phone: regPhone,
      birthDate: regBirthDate,
      terms: consentTerms,
      kvkk: consentKvkk,
    })
    if (invalid) {
      setError(invalid)
      return
    }
    // The register route checks the same pattern, but only after the SMS code is spent.
    if (regEmail.trim() && !EMAIL_PATTERN.test(regEmail.trim())) {
      setMoreInfo(true)
      setError('Geçerli bir e-posta girin.')
      return
    }
    setLoading(true)
    const previous = token(), attempt = ++loginAttempt.current.version
    loadingAttempt.current = attempt
    newest.current = attempt
    const stale = () => attempt !== loginAttempt.current.version || previous !== token()
    try {
      // SMS gönderilmeden önce kullanıcı adını ve telefonu sor. Fail-closed: yanıt alınamayan kontrol kaydı durdurur,
      // böylece kod boşa tüketilmez (kayıt ucu aynı koşulda durur).
      const ask = (type: 'username' | 'phone', value: string) =>
        fetch('/api/auth/availability?type=' + type + '&value=' + encodeURIComponent(value), { cache: 'no-store' }).catch(() => null)
      const [nameCheck, phoneCheck] = await Promise.all([ask('username', regUsername), ask('phone', regPhoneRef.current.replace(/\D/g, ''))])
      // Checked whether or not the availability call succeeded: no SMS may go out for a stale session.
      if (stale()) return
      if (!nameCheck?.ok || !phoneCheck?.ok) {
        setError(CHECK_UNREACHABLE)
        return
      }
      if (nameCheck?.ok) {
        const name = availabilityState(await nameCheck.json())
        if (stale()) return
        if (name.status === 'unavailable' || name.status === 'invalid') {
          setError(name.status === 'invalid' ? `Kullanıcı adı: ${name.reason}` : name.reason)
          return
        }
      }
      // A registered number never gets an SMS: the code would be spent on a registration that is refused.
      if (phoneCheck?.ok) {
        const number = availabilityState(await phoneCheck.json())
        if (stale()) return
        if (number.status === 'unavailable' || number.status === 'invalid') {
          setPhoneState(number)
          setError(number.reason)
          return
        }
      }
      const phone = regPhoneRef.current
      await sendOtp(phone)
      if (stale() || phone !== regPhoneRef.current) return
      setOtpCode('')
      setRegStep('otp')
    } catch (err) {
      if (!stale()) setError(err instanceof Error ? err.message : 'SMS servisi şu an kullanılamıyor')
    } finally {
      release(attempt)
    }
  }

  // ── Kayıt: 2) SMS kodu doğrula + hesabı oluştur ─
  const handleRegisterVerify = async () => {
    if (loading || otpSending) return
    if (otpCode.trim().length < 6) {
      setError(OTP_LENGTH_ERROR)
      return
    }
    setError(null)
    setLoading(true)
    const previous = token(), attempt = ++loginAttempt.current.version
    loadingAttempt.current = attempt
    newest.current = attempt
    const stale = () => attempt !== loginAttempt.current.version || previous !== token()
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Only a code the live check accepted is sent; otherwise null, as on mobile
          referralCode: referralToSend(referralCode, referral),
          firstName: regFirst,
          lastName: regLast,
          username: regUsername,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
          passwordRepeat: regPasswordRepeat,
          birthDate: regBirthDate,
          code: otpCode,
          consents: {
            terms: consentTerms,
            kvkk: consentKvkk,
            explicit: consentExplicit,
            marketing: consentMarketing,
          },
        }),
      })
      const data = await res.json().catch(() => null)
      // The session may have changed (other tab, th-auth) or the modal closed while the code was verified.
      if (stale()) return
      if (data?.success) {
        const userObj: ThUser = {
          id: data.user.id,
          username: data.user.username,
          jwt: data.jwt,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone,
          firstName: data.user.firstName,
          lastName: data.user.lastName,
        }
        localStorage.setItem('th_user', JSON.stringify(userObj)); window.dispatchEvent(new Event('th-auth'))
        try { localStorage.removeItem(REFERRAL_STORAGE_KEY) } catch {}
        setReferralCode('')
        setReferral(REFERRAL_IDLE)
        setRegPassword('')
        setRegPasswordRepeat('')
        setOtpCode('')
        setWelcomeTitle(WELCOME.register.title)
        setWelcomeMessage(WELCOME.register.message)
        onLogin(userObj)
        setWelcomeName(regFirst.trim())
        // The photo of the optional part goes up once the account exists, as on mobile (Onboarding.tsx:1794-1834); a failure is only noted.
        const photo = photoFile
        // (th-auth above already bumped the attempt; the note belongs to the session that was just created)
        if (photo) void uploadRegisterPhoto(data.jwt, photo).then(ok => { if (!ok && token() === data.jwt) setPhotoNote(PHOTO_FAILED) })
      } else {
        setError(errorText(data?.error, 'Kayıt başarısız oldu'))
      }
    } catch {
      if (!stale()) setError('Bağlantı hatası. İnternet bağlantınızı kontrol edin.')
    } finally {
      release(attempt)
    }
  }

  const resendOtp = async () => {
    if (otpSending || loading) return
    setOtpCode('')
    setError(null)
    setOtpSending(true)
    // Same session/attempt guards as the registration itself: a stale resend neither reports nor touches the form.
    const previous = token(), attempt = loginAttempt.current.version, owner = Symbol()
    otpOwner.current = owner
    const stale = () => attempt !== loginAttempt.current.version || previous !== token()
    try {
      await sendOtp(regPhoneRef.current)
    } catch (err) {
      if (!stale()) setError(err instanceof Error ? err.message : 'SMS servisi şu an kullanılamıyor')
    } finally {
      if (otpOwner.current === owner) { otpOwner.current = null; setOtpSending(false) }
    }
  }

  const age = ageOn(regBirthDate)
  const phoneError = phoneState.status === 'unavailable' ? phoneState.reason
    : !phoneTouched ? false
    : !regPhone ? 'Telefon numarası gerekli'
    : !/^5\d{9}$/.test(regPhone.replace(/\D/g, '')) && 'Geçerli bir telefon numarası girin'
  const usernameError = !!regUsername && regUsername.length < 5 && 'En az 5 karakter'
  const birthError = regBirthDate ? age !== null && age < 18 && '18 yaşından küçükler kayıt olamaz'
    : birthTouched && 'Doğum tarihi zorunlu'
  const pickerName = [choice?.user.firstName, choice?.user.lastName].filter(Boolean).join(' ')

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 max-md:items-stretch max-md:p-0">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={dismiss}
          />

          {/* Kart */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            ref={card}
            tabIndex={-1}
            onFocus={e => { lastFocus.current = e.target }}
            data-modal-card
            role="dialog"
            aria-modal="true"
            aria-labelledby={TITLE_ID}
            className="relative w-full max-w-md outline-none max-h-[92vh] overflow-y-auto bg-th-bg border border-th-border/10 rounded-2xl shadow-2xl max-md:h-full max-md:max-h-none max-md:max-w-none max-md:rounded-none max-md:border-0 max-lg:bg-[#F8FAFC] dark:max-lg:bg-th-bg"
          >
            <button
              type="button"
              onClick={dismiss}
              className="absolute top-3 right-3 z-10 w-11 h-11 rounded-lg flex items-center justify-center text-th-fg-muted hover:text-th-fg hover:bg-th-overlay/8 transition-colors max-lg:sticky max-lg:right-auto max-lg:top-[22px] max-lg:z-20 max-lg:-mb-[66px] max-lg:ml-5 max-lg:mt-[22px] max-lg:rounded-full max-lg:border max-lg:border-white/30 max-lg:bg-white/25 max-lg:text-[#5A5A5A] max-lg:hover:bg-white/40 max-lg:hover:text-[#5A5A5A]"
              aria-label="Kapat"
            >
              <MciArrowLeft className="lg:hidden" />
              <IonClose className="hidden w-5 h-5 lg:block" />
            </button>

            {choice ? (
              <div className="p-6 space-y-4 max-lg:space-y-3 max-lg:px-5 max-lg:pb-8 max-lg:pt-0">
                <div className="space-y-4 max-lg:-mx-5 max-lg:flex max-lg:min-h-[88px] max-lg:flex-col max-lg:items-center max-lg:justify-center max-lg:space-y-1 max-lg:border-b-2 max-lg:border-[#FBC300] max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FBC300] max-lg:px-[74px] max-lg:py-3 max-lg:text-center max-lg:text-[#5A5A5A]">
                <p className="max-lg:text-sm max-lg:font-medium">{pickerName ? `Hoş Geldiniz, ${pickerName}!` : 'Hoş Geldiniz!'}</p>
                <h2 id={TITLE_ID} className="text-xl font-bold">Servisinizi Seçin</h2>
                </div>
                {choice.account.services?.map(service => (
                  <button type="button" key={service.id}
                    className="flex w-full items-center gap-3 rounded-xl border border-th-border/20 p-3 text-left hover:border-brand-500 max-lg:rounded-2xl max-lg:border-[1.5px] max-lg:bg-white max-lg:p-4 dark:max-lg:bg-th-overlay/5"
                    onClick={() => finishLogin(choice.user, choice.previous, {account: choice.account, id: service.id})}>
                    <span aria-hidden className="lg:hidden h-14 w-1 shrink-0 rounded-sm bg-[#FBC300]" />
                    {service.picture
                      // eslint-disable-next-line @next/next/no-img-element -- small Strapi photo, as in the other lists
                      ? <img src={service.picture} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover max-lg:size-14 max-lg:rounded-2xl max-lg:border-2 max-lg:border-[#FBC300]/20" />
                      : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-500 max-lg:size-14 max-lg:rounded-2xl"><IonBusiness className="h-6 w-6" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold max-lg:font-bold">{service.name}</span>
                      <span className="mt-1 flex items-center gap-2 text-xs text-th-fg-sub">
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-500/15 px-2 py-0.5 font-medium max-lg:rounded-md max-lg:py-1 max-lg:text-[11px] max-lg:font-semibold max-lg:text-amber-800 dark:max-lg:text-brand-500">{(() => { const Icon = SERVICE_ICONS[service.service_type ?? ''] ?? IonBusiness; return <Icon aria-hidden size={12} className="lg:hidden" /> })()}{SERVICE_TYPES[service.service_type ?? ''] ?? 'Servis'}</span>
                        {service.location && <span className="flex min-w-0 items-center gap-1"><IonLocationOutline className="h-3 w-3 shrink-0" /><span className="truncate">{service.location}</span></span>}
                      </span>
                    </span>
                    <span className="grid shrink-0 place-items-center text-brand-500 max-lg:size-9 max-lg:rounded-xl max-lg:bg-[#FBC300]/10"><IonChevronForward className="h-5 w-5" /></span>
                  </button>
                ))}
              </div>
            ) : welcomeName !== null ? (
              !token() ? (
              /* The vehicle step without a session (Onboarding.tsx:2379-2383, 3879-3915): the app's "Hesap Gerekli" window. */
              <div className="px-6 py-8 space-y-4 text-center" data-account-required>
                <div className="mx-auto w-16 h-16 rounded-full bg-brand-500/15 flex items-center justify-center">
                  <MciCarKey className="w-8 h-8 text-amber-800 dark:text-brand-500" />
                </div>
                <h2 id={TITLE_ID} className="text-xl font-bold text-th-fg">Hesap Gerekli</h2>
                <p className="text-sm text-th-fg-sub">Aracınızı kaydedebilmek ve TamirHanem&apos;in tüm özelliklerinden faydalanabilmek için hesap oluşturmanız gerekmektedir.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={closeWelcome} className="flex-1 py-2.5 px-3 text-sm rounded-xl border border-th-border/20 text-th-fg-sub hover:text-th-fg transition-colors">
                    Şimdilik Geç
                  </button>
                  <button type="button" onClick={createAccount} className="flex-1 btn-gold py-2.5 text-sm rounded-xl max-lg:!text-[#5A5A5A]">
                    Hesap Oluştur
                  </button>
                </div>
              </div>
              ) : (
              /* The app's vehicle step inside the window (Onboarding.tsx:3560-3807): the garage's post-register form. */
              <div className="px-6 py-8 space-y-4 text-center">
                <IonCheckmarkCircle aria-hidden className="mx-auto size-16 text-green-600 dark:text-green-500" />
                <h2 id={TITLE_ID} className="text-xl font-bold text-th-fg max-lg:text-lg max-lg:font-extrabold">{welcomeTitle}</h2>
                <p className="text-sm font-medium text-th-fg">{welcomeName ? `Hoş Geldin, ${welcomeName}! 🎉` : 'Hoş Geldin! 🎉'}</p>
                <p className="text-sm text-th-fg-sub">{welcomeMessage}</p>
                {photoNote && <p role="status" className="text-xs text-amber-800 dark:text-brand-500">{photoNote}</p>}
                <div className="rounded-xl border border-th-border/10 p-3 max-lg:rounded-[20px] max-lg:bg-white max-lg:p-4 dark:max-lg:bg-th-overlay/5">
                  <PostRegisterVehicle jwt={token()} onSaved={vehicleSaved} />
                </div>
                <button type="button" onClick={closeWelcome} className="w-full text-sm text-th-fg-muted hover:text-th-fg transition-colors max-lg:min-h-11 max-lg:text-[13px] max-lg:font-semibold max-lg:text-th-fg-sub max-lg:underline">
                  Daha sonra ekleyeceğim
                </button>
              </div>
              )
            ) : (<>
            {/* Üst - Logo + Sekmeler */}
            {/* Phone: the app's yellow header, then the logo (SignIn.tsx:576-619, SignUp.tsx:1130-1153). No tabs there: the grey button under each form changes the side. */}
            <div className="px-6 pt-6 pb-4 max-lg:contents">
              {/* Logo */}
              <div id={TITLE_ID} className="mb-5 max-lg:contents">
              <div className={PHONE_HEAD}>
                <p className="text-xl font-bold leading-6 tracking-[-0.5px]">{socialPending ? 'Profili Tamamla' : tab === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}</p>
                <p className="mt-0.5 text-[13px] font-medium leading-[18px]">{socialPending ? SOCIAL_PROVIDER[socialPending.provider] + ' hesabınızla devam edin' : tab === 'login' ? 'Hesabınıza güvenle erişin' : 'Bilgilerinizi girerek hızlıca kayıt olun'}</p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element -- one small local file, drawn on the phone only */}
              {!socialPending && <img src="/brand-logo.png" alt="" className={cn('mx-auto mt-6 lg:hidden', tab === 'login' ? 'mb-6 size-[72px]' : 'mb-2.5 size-16')} />}
              <div className="flex items-center gap-2 max-lg:hidden">
                <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center shadow-md shadow-brand-500/30">
                  <span className="text-mobile-text font-display font-black text-sm leading-none">t</span>
                </div>
                <span className="font-display font-bold text-th-fg">TamirHanem</span>
              </div>
              {socialLink && (
                <div className="mt-2 max-lg:mx-5 max-lg:-mt-2 max-lg:mb-4 max-lg:text-center">
                  <h2 className="text-lg font-bold text-th-fg">Bu e-postayla bir hesabınız var</h2>
                  <p id={LINK_TEXT_ID} className="text-sm text-th-fg-sub">{SOCIAL_PROVIDER[socialLink.provider]} ile girebilmek için şifrenizi bir kez girin, hesaplarınızı bağlayalım.</p>
                </div>
              )}
              {tab === 'login' && !socialPending && !socialLink && <p className="mt-2 text-sm text-th-fg-sub max-lg:hidden">Hesabınıza güvenle erişin</p>}
              {tab === 'register' && !socialPending && regStep === 'form' && (
                <div className="mt-2 max-lg:mb-3 max-lg:mt-0 max-lg:text-center">
                  <h2 className="text-lg font-bold text-th-fg">Yeni Hesap Oluşturun</h2>
                  <p className="text-sm text-th-fg-sub max-lg:hidden">Bilgilerinizi girerek hızlıca kayıt olun</p>
                </div>
              )}
              </div>

              {/* Sekmeler */}
              <div className="flex bg-th-overlay/[0.04] border border-th-border/10 rounded-xl p-1 gap-1 max-lg:hidden">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  disabled={!!socialPending}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed',
                    tab === 'login'
                      ? 'bg-brand-500 text-mobile-text shadow-sm'
                      : 'text-th-fg-sub hover:text-th-fg'
                  )}
                >
                  <IonLogIn className="w-3.5 h-3.5" />
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  disabled={!!socialPending}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed',
                    tab === 'register'
                      ? 'bg-brand-500 text-mobile-text shadow-sm'
                      : 'text-th-fg-sub hover:text-th-fg'
                  )}
                >
                  <IonPersonAdd className="w-3.5 h-3.5" />
                  Kayıt Ol
                </button>
              </div>
            </div>

            {/* Form alanı */}
            <div className={cn('px-6 pb-6 max-lg:mx-5 max-lg:mb-10 max-lg:border max-lg:border-[#E5E7EB] max-lg:bg-white dark:max-lg:border-th-border/15 dark:max-lg:bg-th-overlay/5', tab === 'login' ? 'max-lg:rounded-[20px] max-lg:p-5' : 'max-lg:rounded-2xl max-lg:p-4', socialPending && 'max-lg:mt-5')}>
              <AnimatePresence mode="wait">
                {/* ── Sosyal hesap: profil tamamlama ── */}
                {socialPending && (
                  <motion.div
                    key="social"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <SocialRegistration busy={loading} error={error} provider={socialPending.provider} profile={socialPending.profile}
                      onCancel={() => { socialPendingRef.current=null; setSocialPending(null); setError(null) }}
                      onSubmit={v => socialLogin({ ...socialPending, ...v, profile: undefined })} />
                  </motion.div>
                )}

                {/* ── Sosyal hesap: mevcut hesaba bağlama ── */}
                {socialLink && (
                  <motion.div
                    key="link"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <SocialLink busy={loading} code={socialLink.code} error={socialLink.error}
                      onSubmit={linkAccount} onForgot={forgotPassword} onCancel={dropLink} />
                  </motion.div>
                )}

                {/* ── Giriş Formu ── */}
                {tab === 'login' && !socialPending && !socialLink && (
                  <motion.form
                    key="login"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleLogin}
                    noValidate
                    className="space-y-4"
                  >
                    {/* Identifier */}
                    <div className="space-y-1.5">
                      <label className={LOGIN_LABEL}>Kullanıcı Adı</label>
                      <div className="relative">
                        <IonPersonOutline className={LOGIN_ICON} />
                        <input
                          ref={identifierRef}
                          type="text"
                          value={identifier}
                          onChange={e => setIdentifier(e.target.value)}
                          placeholder="Kullanıcı adınızı girin"
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          className={cn('w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all', PHONE_LOGIN)}
                        />
                      </div>
                    </div>

                    {/* Şifre */}
                    <div className="space-y-1.5">
                      <label className={LOGIN_LABEL}>Şifre</label>
                      <div className="relative">
                        <IonLockClosedOutline className={LOGIN_ICON} />
                        <input
                          ref={passwordRef}
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          className={cn('w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all max-lg:pr-11', PHONE_LOGIN)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(p => !p)}
                          aria-label={showPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          className={EYE}
                          tabIndex={-1}
                        >
                          {showPass ? <IonEyeOffOutline className="w-4 h-4 max-lg:size-5" /> : <IonEyeOutline className="w-4 h-4 max-lg:size-5" />}
                        </button>
                      </div>
                    </div>

                    {/* "Giriş Başarılı!" (SignIn.tsx:389-394) */}
                    {feedback && (
                      <div role="status" className="flex items-start gap-2 p-3 rounded-xl bg-green-500/10 border border-green-500/20">
                        <IonCheckmarkCircle className="w-4 h-4 text-green-600 dark:text-green-500 shrink-0 mt-0.5" />
                        <span className="text-xs text-th-fg"><strong className="block text-sm">{feedback.title}</strong>{feedback.message}</span>
                      </div>
                    )}

                    {/* Hata: the app's window title over the message when there is one (SignIn.tsx:422-439), and under it the app's
                        "Tekrar Dene" (942-962): it only closes the window, so here it clears the box and sends nothing. */}
                    {error && (
                      <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 max-lg:rounded-[10px]">
                        <div className="flex items-start gap-2">
                          <IonAlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                          <span className="text-xs text-red-700 dark:text-red-400 max-lg:text-[13px] max-lg:font-medium">{errorTitle && <strong className="block text-sm">{errorTitle}</strong>}{error}</span>
                        </div>
                        {errorTitle && (
                          <button
                            type="button"
                            onClick={retryLogin}
                            className="mt-2 flex min-h-11 w-full items-center justify-center rounded-lg border border-red-500/40 bg-red-500/10 text-sm font-medium text-red-700 hover:bg-red-500/20 hover:text-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/70 transition-colors dark:text-red-300 dark:hover:text-red-200"
                          >
                            Tekrar Dene
                          </button>
                        )}
                      </div>
                    )}

                    <div className="space-y-3">
                      <button type="submit" disabled={loading} className={SUBMIT}>
                        {loading ? (
                          <>
                            <Loader2 className="auth-button-icon animate-spin" />
                            {feedback ? 'Yönlendiriliyorsun...' : 'Giriş yapılıyor...'}
                          </>
                        ) : (
                          <>
                            <IonLogIn className="auth-button-icon" />
                            Giriş Yap
                          </>
                        )}
                      </button>
                      <SocialLogin onCredential={socialLogin} onError={socialSdkError} disabled={loading} active={isOpen} generation={socialGen} key={'social/'+socialEpoch}/>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="text-xs text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400 font-medium transition-colors max-lg:min-h-11 max-lg:text-[13px]"
                          onClick={()=>window.location.assign("/sifremi-unuttum")}
                        >
                          Şifremi Unuttum
                        </button>
                      </div>
                      <button type="button" onClick={() => switchTab('register')} className={SWITCH}>
                        <IonPersonAdd className="auth-button-icon" />
                        Kayıt Ol
                      </button>
                    </div>
                    <button type="button" onClick={() => closeWelcome()}
                      className="flex min-h-11 w-full items-center justify-center gap-2 text-sm text-th-fg-sub hover:text-th-fg transition-colors max-lg:font-medium">
                      <IonEyeOutline className="w-4 h-4 max-lg:size-[18px]" />
                      Misafir olarak devam et
                    </button>
                  </motion.form>
                )}

                {/* ── Kayıt ── */}
                {tab === 'register' && !socialPending && (
                  <motion.div
                    key="register"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {regStep === 'form' && (
                      <form onSubmit={handleRegisterForm} noValidate className="space-y-3 max-lg:space-y-2.5 max-lg:[&_label+div]:!mt-0 max-lg:[&_label+input]:!mt-0">
                        <div className="grid grid-cols-2 gap-2 max-lg:gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Ad</label>
                            <div className="relative">
                            <IonPersonOutline className={cn(REGISTER_ICON, 'lg:hidden')} />
                            <input type="text" aria-label="Ad" placeholder="Ad" value={regFirst} onChange={e => { invalidate(); setRegFirst(e.target.value) }} maxLength={NAME_MAX} autoComplete="given-name"
                              className={cn('w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all lg:placeholder:text-transparent max-lg:pl-10', PHONE_REGISTER)} />
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Soyad</label>
                            <input type="text" aria-label="Soyad" placeholder="Soyad" value={regLast} onChange={e => { invalidate(); setRegLast(e.target.value) }} maxLength={NAME_MAX} autoComplete="family-name"
                              className={cn('w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all lg:placeholder:text-transparent', PHONE_REGISTER)} />
                          </div>
                        </div>
                        <FieldError text={!!regFirst && regFirst.trim().length < 2 && 'Ad en az 2 karakter olmalı'} />

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Kullanıcı Adı</label>
                          <div className="relative">
                            <IonAtOutline className={REGISTER_ICON} />
                            <input type="text" value={regUsername} onChange={e => { invalidate(); setRegUsername(cleanUsername(e.target.value)) }}
                              placeholder="En az 5 karakter" maxLength={USERNAME_MAX} autoComplete="username" autoCapitalize="none" spellCheck={false}
                              aria-invalid={usernameError ? true : undefined} aria-describedby={usernameError ? USERNAME_ERROR_ID : undefined}
                              className={cn('w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none transition-all',
                                usernameError ? 'border-red-500/60 focus:border-red-500/60' : 'border-th-border/15 focus:border-brand-500/40', PHONE_REGISTER)} />
                          </div>
                          <FieldError id={USERNAME_ERROR_ID} text={usernameError} />
                        </div>

                        <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-2 max-lg:gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Şifre</label>
                            <div className="relative">
                              <IonLockClosedOutline className={REGISTER_ICON} />
                              <input type={showRegPass ? 'text' : 'password'} value={regPassword} onChange={e => { invalidate(); setRegPassword(cleanPassword(e.target.value)) }}
                                placeholder="Şifre" maxLength={PASSWORD_MAX} autoComplete="new-password"
                                className={cn('w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all', PHONE_REGISTER)} />
                              <button type="button" onClick={() => setShowRegPass(p => !p)} tabIndex={-1} aria-label={showRegPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                                className={EYE}>
                                {showRegPass ? <IonEyeOffOutline className="w-4 h-4 max-lg:size-[18px]" /> : <IonEyeOutline className="w-4 h-4 max-lg:size-[18px]" />}
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Şifre Tekrar</label>
                            <div className="relative">
                              <input type={showRegRepeat ? 'text' : 'password'} value={regPasswordRepeat} onChange={e => { invalidate(); setRegPasswordRepeat(cleanPassword(e.target.value)) }}
                                placeholder="Şifre tekrar" maxLength={PASSWORD_MAX} autoComplete="new-password"
                                className={cn('w-full pl-3 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all', PHONE_REGISTER)} />
                              <button type="button" onClick={() => setShowRegRepeat(p => !p)} tabIndex={-1} aria-label={showRegRepeat ? 'Şifre tekrarını gizle' : 'Şifre tekrarını göster'}
                                className={EYE}>
                                {showRegRepeat ? <IonEyeOffOutline className="w-4 h-4 max-lg:size-[18px]" /> : <IonEyeOutline className="w-4 h-4 max-lg:size-[18px]" />}
                              </button>
                            </div>
                          </div>
                        </div>
                        <FieldError text={!!regPassword && regPassword.length < 6 && 'Şifre en az 6 karakter olmalı'} />
                        <FieldError text={!!regPasswordRepeat && regPassword !== regPasswordRepeat && 'Şifreler eşleşmiyor'} />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Cep Telefonu</label>
                          <div className="relative">
                            <IonCallOutline className={REGISTER_ICON} />
                            <input type="tel" inputMode="numeric" value={regPhone} onChange={e => editPhone(formatPhone(e.target.value))} onBlur={() => setPhoneTouched(true)}
                              placeholder="5XX XXX XX XX" autoComplete="tel-national"
                            aria-invalid={phoneError ? true : undefined} aria-describedby={phoneError ? PHONE_ERROR_ID : undefined}
                            className={cn('w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none transition-all',
                              phoneError ? 'border-red-500/60 focus:border-red-500/60' : 'border-th-border/15 focus:border-brand-500/40', PHONE_REGISTER)} />
                          </div>
                          <FieldError id={PHONE_ERROR_ID} text={phoneError} />
                        </div>

                        <button type="button" aria-expanded={moreInfo} onClick={() => setMoreInfo(v => !v)}
                          className="flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-medium text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400 transition-colors max-lg:text-[13px] max-lg:font-semibold">
                          {moreInfo ? 'Opsiyonel bilgileri gizle' : 'Opsiyonel bilgiler ekle'}
                          <IonChevronDown className={cn('w-4 h-4 transition-transform', moreInfo && 'rotate-180')} />
                        </button>
                        {moreInfo && (
                          <>
                            <RegisterPhoto file={photoFile} onPick={file => { invalidate(); setPhotoFile(file) }} />
                            <div className="space-y-1.5">
                              <label className="text-xs font-medium text-th-fg-sub max-lg:sr-only">E-posta (opsiyonel)</label>
                              <div className="relative">
                                <IonMailOutline className={REGISTER_ICON} />
                                <input type="email" value={regEmail} onChange={e => { invalidate(); setRegEmail(e.target.value) }} placeholder="ornek@email.com" autoComplete="email"
                                  className={cn('w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all', PHONE_REGISTER)} />
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              <label htmlFor="reg-referral" className="text-xs font-medium text-th-fg-sub max-lg:sr-only">Referans kodu (opsiyonel)</label>
                              <div className="relative">
                                <IonGiftOutline className={REGISTER_ICON} />
                                <input id="reg-referral" type="text" value={referralCode} disabled={loading} maxLength={REFERRAL_MAX}
                                  autoComplete="off" autoCapitalize="characters" spellCheck={false}
                                  placeholder="Referans kodu (opsiyonel)"
                                  onChange={e => changeReferral(e.target.value)}
                                  className={cn(
                                    'w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none transition-all',
                                    referral.valid === true ? 'border-green-500/60' : referral.valid === false ? 'border-red-500/60' : 'border-th-border/15 focus:border-brand-500/40', PHONE_REGISTER
                                  )} />
                                {referralChecking && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-brand-500" />}
                                {!referralChecking && referral.valid === true && <IonCheckmarkCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500 max-lg:size-5" />}
                                {!referralChecking && referral.valid === false && <IonCloseCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-500 max-lg:size-5" />}
                              </div>
                              {referral.valid === true && referral.referrerName && (
                                <p className="text-xs text-green-700 dark:text-green-500">🎉 {referral.referrerName} sizi davet etti!</p>
                              )}
                              {referral.valid === false && referral.error && (
                                <p className="text-xs text-red-600 dark:text-red-400" role="status">{referral.error}</p>
                              )}
                            </div>
                          </>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-th-fg-sub max-lg:text-[13px] max-lg:font-semibold">Doğum Tarihi <span className="text-red-600 dark:text-red-400">*</span></label>
                            {age !== null && age >= 0 && (
                              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', age < 18 ? 'bg-red-500/10 text-red-700 dark:text-red-400' : 'bg-brand-500/15 text-th-fg max-lg:bg-green-500/[0.12] max-lg:font-bold max-lg:text-emerald-800 dark:max-lg:text-emerald-300')}>{age} yaş</span>
                            )}
                          </div>
                          <div className="relative">
                          <IonCalendarOutline className={cn(REGISTER_ICON, 'lg:hidden')} />
                          <input type="date" value={regBirthDate} onChange={e => { invalidate(); setRegBirthDate(e.target.value) }} onBlur={() => setBirthTouched(true)}
                            max={new Date().toISOString().slice(0, 10)} autoComplete="bday"
                            className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all max-lg:h-12 max-lg:bg-white max-lg:pl-10 max-lg:font-medium dark:max-lg:bg-th-overlay/5" />
                          </div>
                          <FieldError text={birthError} />
                          <p className="text-[11px] text-th-fg-muted max-lg:italic max-lg:text-th-fg-sub">TamirHanem 18+ yaş kullanıcılar için hizmet vermektedir.</p>
                        </div>

                        {/* Onaylar */}
                        <div className="space-y-2 pt-1">
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer max-lg:gap-2.5 max-lg:leading-[18px]">
                            <input type="checkbox" checked={consentTerms} onChange={e => { invalidate(); setConsentTerms(e.target.checked) }} className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" />
                            <span>
                              <LegalLink href="/kullanim-sartlari" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">Kullanıcı Sözleşmesi</LegalLink>,{' '}
                              <LegalLink href="/gizlilik" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">Gizlilik Politikası</LegalLink>,{' '}
                              <LegalLink href="/mesafeli-satis-sozlesmesi" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">Mesafeli Hizmet Sözleşmesi</LegalLink> ve{' '}
                              <LegalLink href="/iptal-iade" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">İptal ve İade Politikası</LegalLink>&apos;nı okudum, kabul ediyorum. <span className="text-red-600 dark:text-red-400">*</span>
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer max-lg:gap-2.5 max-lg:leading-[18px]">
                            <input type="checkbox" checked={consentKvkk} onChange={e => { invalidate(); setConsentKvkk(e.target.checked) }} className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" />
                            <span>
                              <LegalLink href="/kvkk" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">KVKK Aydınlatma Metni</LegalLink>&apos;ni okudum. Kişisel verilerimin burada belirtilen amaçlarla işleneceğini anladım. <span className="text-red-600 dark:text-red-400">*</span>
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer max-lg:gap-2.5 max-lg:leading-[18px]">
                            <input type="checkbox" checked={consentExplicit} onChange={e => { invalidate(); setConsentExplicit(e.target.checked) }} className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" />
                            <span>
                              <LegalLink href="/acik-riza" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">Açık Rıza Metni</LegalLink> kapsamında kişiselleştirilmiş kampanya önerileri için randevu geçmişim ve tercihlerimin pazarlama amaçlı profillemeye tabi tutulmasına rıza veriyorum (opsiyonel).
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer max-lg:gap-2.5 max-lg:leading-[18px]">
                            <input type="checkbox" checked={consentMarketing} onChange={e => { invalidate(); setConsentMarketing(e.target.checked) }} className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" />
                            <span>
                              <LegalLink href="/etk" className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold">Kampanya ve bilgilendirme</LegalLink> mesajları (SMS, e-posta, bildirim) almayı kabul ediyorum.
                            </span>
                          </label>
                          <p className="text-[11px] text-th-fg-muted max-lg:text-th-fg-sub"><span className="text-red-600 dark:text-red-400">*</span> zorunlu alanlar. Açık rıza ve ticari ileti isteğe bağlıdır; üyeliğinizi etkilemez.</p>
                        </div>

                        {error && (
                          <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 max-lg:rounded-[10px]">
                            <IonAlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                            <span className="text-xs text-red-700 dark:text-red-400 max-lg:text-[13px] max-lg:font-medium">{error}</span>
                          </div>
                        )}

                        <button type="submit" disabled={loading} className={SUBMIT}>
                          {loading ? (
                            <><Loader2 className="auth-button-icon animate-spin" />Kod gönderiliyor...</>
                          ) : (
                            <><IonCheckmarkCircle className="auth-button-icon" />Kayıt Ol</>
                          )}
                        </button>
                        <SocialLogin onCredential={socialLogin} onError={socialSdkError} disabled={loading} active={isOpen} generation={socialGen} key={'social/'+socialEpoch}/>
                      </form>
                    )}

                    {/* OTP */}
                    {regStep === 'otp' && (
                      <div className="space-y-4">
                        <button type="button" disabled={loading} onClick={() => { invalidate(); setRegStep('form'); setError(null) }} className="text-xs text-th-fg-muted hover:text-th-fg transition-colors max-lg:min-h-11 max-lg:text-th-fg-sub">
                          ← Bilgileri düzenle
                        </button>
                        <OtpStep phone={regPhone} code={otpCode} error={error} sentAt={otpSentAt} sending={otpSending} verifying={loading}
                          onCode={code => { setOtpCode(code); if (error) setError(null) }}
                          onConfirm={handleRegisterVerify} onResend={resendOtp} />
                      </div>
                    )}

                    <button type="button" onClick={() => switchTab('login')} className={cn(SWITCH, '!mt-3')}>
                      <IonLogIn className="auth-button-icon" />
                      Giriş Yap
                    </button>
                    {regStep === 'form' && introRegistration && (
                      <button type="button" onClick={() => closeWelcome()} className="min-h-11 w-full text-sm text-th-fg-muted hover:text-th-fg transition-colors">
                        Şimdilik geç
                      </button>
                    )}
                    {regStep === 'form' && (
                      <p className="text-center text-xs text-th-fg-muted max-lg:text-th-fg-sub">
                        İşletme sahibi misiniz?{' '}
                        <a href="https://app.tamirhanem.com/register.html" target="_blank" rel="noopener noreferrer" className="text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400 font-medium transition-colors">
                          Servis Başvurusu Yap
                        </a>
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            </>)}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
