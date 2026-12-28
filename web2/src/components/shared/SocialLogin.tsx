"use client"
import {useCallback,useEffect,useRef,useState} from 'react'
export type AppleCredential={provider:'apple';identityToken:string;nonce:string;authorizationCode?:string;givenName?:string;familyName?:string}
export type Credential={provider:'google'|'facebook';idToken?:string;accessToken?:string}|AppleCredential
type Google={accounts:{id:{initialize:(o:{client_id:string;callback:(r:{credential:string})=>void})=>void;renderButton:(el:HTMLElement,o:object)=>void}}}
type Facebook={init:(o:object)=>void;login:(cb:(r:{authResponse?:{accessToken:string}})=>void,o:object)=>void}
type AppleAuth={init:(o:{clientId:string;scope:string;redirectURI:string;nonce:string;state:string;usePopup:boolean})=>void;signIn:()=>Promise<{authorization:{code?:string;id_token:string;state?:string};user?:{name?:{firstName?:string;lastName?:string}}}>}
// Official Apple JS SDK (appleid.auth.js).
type SDKWindow=Window&{google?:Google;FB?:Facebook;AppleID?:{auth:AppleAuth}}
const w=()=>window as SDKWindow
const APPLE_SDK='https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js'
// Build-time public config; nothing client-side is a trust boundary (the proxy verifies the token itself).
// No window access here, so the component renders the same on the server.
function appleConfig(){
  const clientId=(process.env.NEXT_PUBLIC_APPLE_CLIENT_ID||'').trim()
  const redirectURI=(process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI||'').trim()
  let valid=false
  // Same gate as the proxy (api/auth/social/route.ts appleConfigured): https + host name with a TLD.
  try{const u=new URL(redirectURI);valid=u.protocol==='https:'&&/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)}catch{valid=false}
  return {clientId,redirectURI,ok:clientId.length>0&&valid}
}
const randomHex=(bytes:number)=>{const b=new Uint8Array(bytes);crypto.getRandomValues(b);return Array.from(b,v=>v.toString(16).padStart(2,'0')).join('')}
async function sha256Hex(text:string){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(d),v=>v.toString(16).padStart(2,'0')).join('')}
// Google draws its own button in an iframe (40px high, 200-400px wide); ours take the same box and look.
const SIZE='mx-auto h-10 w-full max-w-[400px]'
const BUTTON=SIZE+' flex items-center justify-center gap-2 rounded-full border border-[#dadce0] bg-[#fff] px-3 text-sm font-medium text-[#3c4043] transition-colors hover:bg-[#f8faff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0866FF] disabled:opacity-50'
const googleWidth=(px:number)=>Math.min(400,Math.max(200,Math.floor(px)))
const loads=new Map<string,Promise<void>>()
function load(url:string){if(loads.has(url))return loads.get(url)!;const p=new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.async=true;s.onload=()=>resolve();s.onerror=()=>{s.remove();loads.delete(url);reject(Error('SDK unavailable'))};document.head.appendChild(s)});loads.set(url,p);return p}
// `active` is the modal's open state as last rendered; AnimatePresence keeps this component mounted with
// stale props during the exit animation, so the close generation is a ref owned by the parent (bumped
// synchronously on every close path, storage/th-auth cancel and prop-driven close) and read at callback
// time. `live` only guards unmount and is restored on (StrictMode) effect re-setup.
export default function SocialLogin({onCredential,onError,disabled,active=true,generation}:{onCredential:(c:Credential)=>void;onError?:(message:string)=>void;disabled:boolean;active?:boolean;generation:{current:number}}){
const live=useRef(true),activeRef=useRef(active),disabledRef=useRef(disabled)
activeRef.current=active;disabledRef.current=disabled
// Stable per generation prop (refs never change identity), so the SDK effect below re-runs only on purpose.
const fresh=useCallback((g:number)=>live.current&&activeRef.current&&!disabledRef.current&&generation.current===g,[generation])
useEffect(()=>{
  live.current=true
  return()=>{live.current=false}
},[])
const host=useRef<HTMLDivElement>(null),callback=useRef(onCredential),[fb,F]=useState(false),[error,E]=useState('')
const [appleCfg]=useState(appleConfig),[appleReady,setAppleReady]=useState(false),[appleBusy,setAppleBusy]=useState(false)
// One in-flight Apple attempt: its random state must come back from the popup and its raw nonce is
// sent only to our proxy (Apple receives the SHA-256 hex, the backend hashes the raw value).
const attempt=useRef<{state:string;nonce:string}|null>(null)
// One place for a failed Apple attempt: the parent's box when there is one (LoginModal), else this component's status line; never both.
const fail=(text:string)=>{if(onError)onError(text);else E(text)}
useEffect(()=>{callback.current=onCredential},[onCredential])
useEffect(()=>{let active=true
  const g=generation.current
  load('https://accounts.google.com/gsi/client').then(()=>{if(!active||!host.current||!w().google)return;w().google!.accounts.id.initialize({client_id:'1067138315323-aqmaf490t1eugn611hbiubqtapp8jb64.apps.googleusercontent.com',callback:r=>{if(active&&fresh(g)&&r.credential)callback.current({provider:'google',idToken:r.credential})}});w().google!.accounts.id.renderButton(host.current,{theme:'outline',size:'large',shape:'pill',logo_alignment:'center',text:'continue_with',locale:'tr',width:googleWidth(host.current.offsetWidth)})}).catch(()=>{if(active)E('Google giri\u015fi y\u00fcklenemedi.')})
  load('https://connect.facebook.net/tr_TR/sdk.js').then(()=>{if(!active||!w().FB)return;w().FB!.init({appId:'1256336763137488',version:'v23.0',cookie:false,xfbml:false});F(true)}).catch(()=>{if(active)E('Facebook giri\u015fi y\u00fcklenemedi.')})
  // Without both public values (https return URL included) the SDK is never loaded and no button renders.
  if(appleCfg.ok)load(APPLE_SDK).then(()=>{if(active&&w().AppleID?.auth)setAppleReady(true)}).catch(()=>{if(active)E('Apple giri\u015fi y\u00fcklenemedi.')})
  return()=>{active=false}},[appleCfg.ok,fresh,generation])
async function apple(){
  if(appleBusy||disabled)return
  if(!appleCfg.ok){E('Apple giri\u015fi yap\u0131land\u0131r\u0131lmam\u0131\u015f.');return}
  if(!w().AppleID?.auth){E('Apple giri\u015fi y\u00fcklenemedi.');return}
  if(!crypto.subtle){E('Apple giri\u015fi i\u00e7in g\u00fcvenli ba\u011flant\u0131 (HTTPS) gerekli.');return}
  const state=randomHex(16),nonce=randomHex(32),g=generation.current
  attempt.current={state,nonce}
  // A new attempt clears both lines first, as the app clears its message (SignIn.tsx:226).
  setAppleBusy(true);E('');onError?.('')
  try{
    w().AppleID!.auth.init({clientId:appleCfg.clientId,scope:'name email',redirectURI:appleCfg.redirectURI,nonce:await sha256Hex(nonce),state,usePopup:true})
    const r=await w().AppleID!.auth.signIn()
    // A newer click, a closed modal, an unmount or a changed session superseded this popup: drop it.
    if(!fresh(g))return
    if(attempt.current?.state!==state)return
    attempt.current=null
    if(r.authorization?.state!==state)throw {code:'state'}
    if(!r.authorization?.id_token)throw {code:'missing'}
    callback.current({provider:'apple',identityToken:r.authorization.id_token,nonce,authorizationCode:r.authorization.code,givenName:r.user?.name?.firstName,familyName:r.user?.name?.lastName})
  }catch(e){
    if(!fresh(g))return
    const code=String((e as {errorCode?:unknown})?.errorCode??(e as {code?:unknown})?.code??'')
    // The web SDK's own verdict (the echoed state) stays on this component's status line.
    if(code==='state')E('Apple oturumu do\u011frulanamad\u0131. L\u00fctfen yeniden deneyin.')
    // A cancel is silent, as in the app (SignIn.tsx:230, SignUp.tsx:795).
    else if(/cancel|dismiss/i.test(code))return
    // Any other failure is the app's own text (useAppleAuth.ts:92,109) in the parent's box: the sign-in window on the
    // sign-in tab, a plain line on the sign-up tab (SignIn.tsx:231-233, SignUp.tsx:797); without a parent, here.
    else fail(code==='missing'?'Apple kimli\u011fi al\u0131namad\u0131.':'Apple ile giri\u015f yap\u0131lamad\u0131. L\u00fctfen tekrar deneyin.')
  }finally{
    if(attempt.current?.state===state)attempt.current=null
    setAppleBusy(false)
  }
}
return <div className="space-y-3 border-t pt-3"><p className="text-center text-xs">veya</p><div ref={host} className={SIZE+' flex justify-center [color-scheme:light] '+(disabled?'pointer-events-none opacity-50':'')}/><button type="button" disabled={!fb||disabled} className={BUTTON} onClick={()=>{const g=generation.current;try{w().FB?.login(r=>{if(fresh(g)&&r.authResponse?.accessToken)callback.current({provider:'facebook',accessToken:r.authResponse.accessToken})},{scope:'public_profile,email'})}catch{if(fresh(g))E('Facebook giri\u015fi ba\u015flat\u0131lamad\u0131.')}}}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="#0866FF"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>Facebook ile devam et</button>{appleCfg.ok&&<button type="button" disabled={disabled||appleBusy||!appleReady} aria-busy={appleBusy} className={BUTTON} onClick={apple}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="currentColor"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>{appleBusy?'Apple bekleniyor...':'Apple ile devam et'}</button>}{error&&<p role="status" className="text-xs">{error}</p>}</div>}
