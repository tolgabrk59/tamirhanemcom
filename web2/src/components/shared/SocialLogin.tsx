"use client"
import {useEffect,useRef,useState} from 'react'
type Credential={provider:'google'|'facebook';idToken?:string;accessToken?:string}
type Google={accounts:{id:{initialize:(o:{client_id:string;callback:(r:{credential:string})=>void})=>void;renderButton:(el:HTMLElement,o:object)=>void}}}
type Facebook={init:(o:object)=>void;login:(cb:(r:{authResponse?:{accessToken:string}})=>void,o:object)=>void}
type SDKWindow=Window&{google?:Google;FB?:Facebook}
const w=()=>window as SDKWindow
const loads=new Map<string,Promise<void>>()
function load(url:string){if(loads.has(url))return loads.get(url)!;const p=new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.async=true;s.onload=()=>resolve();s.onerror=()=>{s.remove();loads.delete(url);reject(Error('SDK unavailable'))};document.head.appendChild(s)});loads.set(url,p);return p}
export default function SocialLogin({onCredential,disabled}:{onCredential:(c:Credential)=>void;disabled:boolean}){
const host=useRef<HTMLDivElement>(null),callback=useRef(onCredential),[fb,F]=useState(false),[error,E]=useState('')
useEffect(()=>{callback.current=onCredential},[onCredential])
useEffect(()=>{let active=true;load('https://accounts.google.com/gsi/client').then(()=>{if(!active||!host.current||!w().google)return;w().google!.accounts.id.initialize({client_id:'1067138315323-aqmaf490t1eugn611hbiubqtapp8jb64.apps.googleusercontent.com',callback:r=>{if(active&&r.credential)callback.current({provider:'google',idToken:r.credential})}});w().google!.accounts.id.renderButton(host.current,{theme:'outline',size:'large',text:'continue_with',locale:'tr',width:280})}).catch(()=>{if(active)E('Google giri\u015fi y\u00fcklenemedi.')});load('https://connect.facebook.net/tr_TR/sdk.js').then(()=>{if(!active||!w().FB)return;w().FB!.init({appId:'1256336763137488',version:'v23.0',cookie:false,xfbml:false});F(true)}).catch(()=>{if(active)E('Facebook giri\u015fi y\u00fcklenemedi.')});return()=>{active=false}},[])
return <div className="space-y-2 border-t pt-3"><p className="text-center text-xs">veya</p><div ref={host} className={'flex justify-center '+(disabled?'pointer-events-none opacity-50':'')}/><button type="button" disabled={!fb||disabled} className="w-full rounded-xl border py-2 text-sm disabled:opacity-50" onClick={()=>{try{w().FB?.login(r=>{if(r.authResponse?.accessToken)callback.current({provider:'facebook',accessToken:r.authResponse.accessToken})},{scope:'public_profile,email'})}catch{E('Facebook giri\u015fi ba\u015flat\u0131lamad\u0131.')}}}>Facebook ile devam et</button>{error&&<p role="status" className="text-xs">{error}</p>}</div>}
