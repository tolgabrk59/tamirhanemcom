'use client'
import {useEffect,useState} from 'react'
import { MciBellRing, MciCheckCircle } from '@/components/icons/mobil'
import {api,mobileButton,panel,token} from '@/lib/mobil'

const ownerKey='th-browser-push-owner'
function supported(){
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}
async function current(){
  const registration=await navigator.serviceWorker.getRegistration('/')
  if(!registration?.active?.scriptURL.endsWith('/th-push.js'))return null
  return registration.pushManager.getSubscription()
}
export function PushSession(){
  useEffect(()=>{
    const receive = (event: MessageEvent) => {
      if (event.data?.type !== 'th-inbox-push' || !token()) return
      window.dispatchEvent(new Event('th-inbox-push'))
    }
    navigator.serviceWorker?.addEventListener('message', receive)
    let previous=token()
    async function check(){
      const old=previous
      previous=token()
      const owner=localStorage.getItem(ownerKey)
      if(!owner||!supported())return
      const user=JSON.parse(localStorage.getItem('th_user')||'{}')
      if(previous && owner===String(user?.id))return
      localStorage.removeItem(ownerKey)
      const sub=await current()
      if(!sub)return
      const body=sub.toJSON()
      await sub.unsubscribe()
      if(old&&old!==previous)await api('browser-push/remove','POST',body,old)
    }
    const sync=()=>{void check().catch(()=>{})}
    sync()
    window.addEventListener('th-auth',sync)
    window.addEventListener('storage',sync)
    return ()=>{
      navigator.serviceWorker?.removeEventListener('message', receive)
      window.removeEventListener('th-auth',sync)
      window.removeEventListener('storage',sync)
    }
  },[])
  return null
}
/** onSubscription: a row of the panel suggestions (mobile OneriKarti); tag is its small label during the setup. */
export function BrowserPush({id,onSubscription,tag}:{id:number;onSubscription?:(enabled:boolean)=>void;tag?:string}){
  const [enabled,setEnabled]=useState(false)
  const [key,setKey]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
    if(ios&&!window.matchMedia('(display-mode: standalone)').matches){
      setMessage('Safari’de Paylaş → Ana Ekrana Ekle seçeneğini kullanın. Ardından Tamirhanem’i ana ekrandan açın.')
      return
    }
    if(!supported()){setMessage('Bu tarayıcıda web bildirimi kullanılamıyor.');return}
    async function init(){
      const sub=await current()
      if(!active)return
      const subscribed=!!sub&&localStorage.getItem(ownerKey)===String(id)&&Notification.permission==='granted'
      setEnabled(subscribed)
      onSubscription?.(subscribed)
      const result=await api('browser-push/key')
      if(active)setKey(result.publicKey)
    }
    init().catch(()=>{if(active)setMessage('Bildirim servisine ulaşılamadı.')})
    return ()=>{active=false}
  },[id,retry,onSubscription])
  async function toggle(){
    if(busy)return
    const jwt=token()
    setBusy(true)
    setMessage('')
    try {
      if(enabled){
        const sub=await current()
        if(sub){
          const data=sub.toJSON()
          if(!await sub.unsubscribe()&&await current())throw Error('Abonelik kapatılamadı.')
          await api('browser-push/remove','POST',data,jwt).catch(()=>{})
        }
        localStorage.removeItem(ownerKey)
        setEnabled(false)
        onSubscription?.(false)
        return
      }
      if(await Notification.requestPermission()!=='granted'){
        setMessage('Bildirim izni verilmedi. Tarayıcının site ayarlarından izin verebilirsiniz.')
        return
      }
      await navigator.serviceWorker.register('/th-push.js',{scope:'/'})
      const reg=await navigator.serviceWorker.ready
      const old=await reg.pushManager.getSubscription()
      if(old&&localStorage.getItem(ownerKey)!==String(id))await old.unsubscribe()
      const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0))})
      try {
        if(!jwt||jwt!==token())throw Error('Oturum değişti.')
        const result=await api('browser-push/subscribe','POST',sub.toJSON(),jwt)
        if(!result.ok||jwt!==token())throw Error('Abonelik doğrulanamadı.')
        localStorage.setItem(ownerKey,String(id))
        setEnabled(true)
        onSubscription?.(true)
      } catch(e){await sub.unsubscribe();throw e}
    } catch {setMessage('Bildirim ayarı değiştirilemedi. Tekrar deneyin.')}
    finally {setBusy(false)}
  }
  const retryButton=message==='Bildirim servisine ulaşılamadı.'&&<button type="button" className="min-h-11 underline" onClick={()=>{setMessage('');setRetry(v=>v+1)}}>Tekrar dene</button>
  if(onSubscription)return <div data-suggestion="bildirim" className="flex flex-wrap items-center gap-3 border-t border-th-border/10 pt-3">
    <span aria-hidden className={'grid size-10 shrink-0 place-items-center '+(enabled?'text-emerald-600 dark:text-emerald-400':'text-th-fg')}>{enabled?<MciCheckCircle size={28}/>:<MciBellRing size={28}/>}</span>
    <div className="min-w-40 flex-1">
      {tag&&<span className="block text-xs font-bold tracking-wide text-th-fg-sub">{enabled?'TAMAMLANDI':tag}</span>}
      <strong>Bildirimleri açın</strong>
      {!enabled&&<p>Yeni randevu taleplerini kaçırmamak için tarayıcı bildirimlerine izin verin.</p>}
      {message&&<p role="status">{message}</p>}
      {retryButton}
    </div>
    {key&&!enabled&&<button type="button" disabled={busy} className={mobileButton} onClick={toggle}>İzin ver</button>}
  </div>
  return <section className={panel}><h2 className="font-bold max-lg:!text-base">Bu tarayıcıdaki bildirimler</h2>
    <p className="text-sm">Bildirim içeriği kilit ekranında gizli kalır. Ayrıntılar için bildirime dokunun.</p>
    {(key||enabled)&&<button type="button" disabled={busy} className={mobileButton} onClick={toggle}>{enabled?'Bu cihazda kapat':'Tarayıcı bildirimlerini aç'}</button>}
    {message&&<p role="status">{message}</p>}
    {retryButton}
  </section>
}
