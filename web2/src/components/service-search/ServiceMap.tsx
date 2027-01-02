'use client'

import { useEffect, useRef, useState } from 'react'
import { MapPinned } from '@/components/icons'
import { MciArrowExpand, MciClose, MciCrosshairsGps } from '@/components/icons/mobil'
import type { LatLng } from '@/lib/discovery'
import { drivingLink, validPoint, type ServicePoint } from '@/lib/roadDistance'
import { distanceText } from '@/lib/homeRules'
import 'leaflet/dist/leaflet.css'
import styles from './ServiceMap.module.css'

type Place = ServicePoint & { name:string; distance?:number; byRoad?:boolean }
type Pin = Place & LatLng
const tiles = process.env.NEXT_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

type Drawn = { setZIndexOffset(offset:number):unknown; getElement():{ classList:{ toggle(name:string,on?:boolean):unknown } } | null | undefined }
/** Marks the selected pin among the drawn ones and takes the mark off every other pin. Returns the selected marker. */
export function markSelected<M extends Drawn>(drawn:Map<number,M>, selectedId:number|undefined, mark:string): M | undefined {
  let found: M | undefined
  for (const [id,marker] of drawn) {
    marker.setZIndexOffset(id===selectedId ? 1000 : 0)
    marker.getElement()?.classList.toggle(mark,id===selectedId)
    if (id===selectedId) found=marker
  }
  return found
}

function Canvas({ items, origin, interactive, select, selected }: {
  items:Pin[]; origin:LatLng | null; interactive:boolean; select?:(item:Pin)=>void; selected?:Pin
}) {
  const container = useRef<HTMLDivElement>(null)
  const [unavailable, fail] = useState(false)
  const canvasRef = useRef<import('leaflet').Map | null>(null)
  const markers = useRef(new Map<number,import('leaflet').Marker>())
  const [visible, show] = useState(interactive)
  useEffect(() => {
    if (visible) return
    const observer = new IntersectionObserver(entries => { if (entries.some(e=>e.isIntersecting)) show(true) })
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [visible])
  // Keep the map stable while unrelated form fields or the selected pin change.
  const key = JSON.stringify(items.map(s => [s.id,s.name,s.latitude,s.longitude,s.distance]))
  const handler = useRef(select)
  useEffect(() => { handler.current=select }, [select])
  const selectedId = selected?.id
  const chosen = useRef(selectedId)
  useEffect(()=>{
    chosen.current=selectedId
    const marker=markSelected(markers.current,selectedId,styles.selected)
    if(marker)canvasRef.current?.panTo(marker.getLatLng())
  },[selectedId])
  useEffect(() => {
    if (!visible) return
    const el = container.current!
    let live = true
    let map: import('leaflet').Map | undefined
    let observer: ResizeObserver | undefined
    const pins=markers.current
    fail(false)
    import('leaflet').then(L => {
      if (!live) return
      const canvas = map = L.map(el,{
        dragging:interactive,scrollWheelZoom:interactive,zoomControl:interactive,keyboard:interactive,
        touchZoom:interactive,doubleClickZoom:interactive,boxZoom:interactive,zoomAnimation:false,
      })
      canvasRef.current=canvas
      observer=new ResizeObserver(()=>canvas.invalidateSize({pan:false}))
      observer.observe(el)
      const layer = L.tileLayer(tiles,{
        maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      })
      let loaded = false
      layer.on('tileload',()=>{ loaded=true; if (live) fail(false) })
      layer.on('load',()=>{ if (live && !loaded) fail(true) })
      layer.addTo(canvas)
      const nearby = items.filter(item => item.distance == null || item.distance <= 30)
      const bounds = L.latLngBounds((nearby.length ? nearby : items.slice(0,1)).map(item => [item.latitude,item.longitude]))
      if (origin) {
        bounds.extend([origin.latitude,origin.longitude])
        L.circleMarker([origin.latitude,origin.longitude],{radius:7,weight:3,color:'white',fillOpacity:1,fillColor:'#059669'}).addTo(canvas)
      }
      canvas.fitBounds(bounds,{padding:[30,30], maxZoom:15, animate:false})
      for (const [index,item] of items.entries()) {
        const marker = L.marker([item.latitude,item.longitude],{
          title:item.name,keyboard:interactive,interactive,
          icon:L.divIcon({className:styles.pin,iconSize:interactive?[29,29]:[14,14],iconAnchor:interactive?[14,29]:[7,7],html:interactive?String(index+1):''}),
        }).addTo(canvas)
        if (interactive) {
          pins.set(item.id,marker)
          marker.getElement()?.setAttribute('aria-label',item.name)
          marker.on('click',()=>handler.current?.(item))
        }
      }
      // A rebuilt map (new road distances, a moved origin) draws new markers: the chosen pin keeps its mark.
      markSelected(pins,chosen.current,styles.selected)
    }).catch(()=>{ if (live) fail(true) })
    return () => { live=false; observer?.disconnect(); pins.clear(); canvasRef.current=null; map?.remove() }
  // The key contains every field used by the map.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key,origin,interactive,visible])
  return <div className="relative isolate h-full">
    <div ref={container} className="h-full w-full" aria-label="Servis konumları"/>
    {unavailable && <p role="status" className="absolute left-2 top-2 z-[1100] rounded-lg bg-white px-2 py-1 text-xs text-slate-800">Harita yüklenemedi.</p>}
    {interactive && origin && <button className="absolute right-3 top-3 z-[1100] rounded-xl bg-white p-3 text-slate-800 shadow" aria-label="Konumuma dön" onClick={()=>canvasRef.current?.setView([origin.latitude,origin.longitude],14)}><MciCrosshairsGps size={18}/></button>}
  </div>
}

function FullMap({ pins, origin, close, tipOf, washKey }: {pins:Pin[]; origin:LatLng|null; close:()=>void; tipOf?:(id:number)=>string; washKey?:string}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [id, pick] = useState<number>()
  const selected = pins.find(p=>p.id===id)
  // Same link as the list cards: the service's booking tip, then the wash key.
  const bookingTip = selected ? (tipOf?.(selected.id) ?? '') : ''
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    const previous=document.documentElement.style.overflow
    document.documentElement.style.overflow='hidden'
    return ()=>{ node.close(); document.documentElement.style.overflow=previous }
  },[])
  return <dialog ref={dialog} aria-label="Servis haritası" className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-5xl overflow-hidden bg-th-bg text-th-fg backdrop:bg-black/50 sm:h-[86dvh] sm:rounded-2xl"
    onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between bg-[#FBC300] px-4 py-2 text-mobile-text max-lg:border-b max-lg:border-[#E8E8E8] max-lg:bg-white max-lg:text-[#5A5A5A] dark:max-lg:border-th-border/20 dark:max-lg:bg-th-bg dark:max-lg:text-th-fg">
        <h2 className="text-lg font-bold">Harita · {pins.length}</h2>
        <button autoFocus className="grid size-11 place-items-center max-lg:rounded-full max-lg:bg-[#F0F2F5] dark:max-lg:bg-th-overlay/10" onClick={close} aria-label="Haritayı kapat"><MciClose size={24} aria-hidden/></button>
      </div>
      <div className="min-h-0 flex-1">
        <Canvas items={pins} origin={origin} interactive selected={selected} select={s=>pick(s.id)}/>
      </div>
      <div className="space-y-3 p-3">
        <select className="input-dark w-full" aria-label="Haritadaki servis" value={selected?.id ?? ''} onChange={e=>pick(Number(e.target.value))}>
          <option value="">Bir servis seçin</option>
          {pins.map((p,i)=><option key={p.id} value={p.id}>{i+1}. {p.name} {distanceText(p.distance,p.byRoad)}</option>)}
        </select>
        {selected && <div className="flex flex-wrap items-center justify-between gap-3">
          <a className="btn-gold rounded-lg px-3 py-2" href={'/servis-ara/'+selected.id+(bookingTip ? '?tip='+encodeURIComponent(bookingTip) : '')+(washKey ? (bookingTip ? '&' : '?')+'hizmet='+encodeURIComponent(washKey) : '')}>Detayları Gör</a>
          <a className="underline" href={drivingLink(selected)!} target="_blank" rel="noreferrer">Yol tarifi</a>
        </div>}
      </div>
    </div>
  </dialog>
}

// `tipOf`: the booking tip the list computes for a service (its selected enabled type); the detail
// link keeps it so the booking does not fall back to the provider's first type.
// `washKey`: the list's wash service filter, carried to the detail link exactly like the cards do.
// `summary` replaces the pin count under the preview; `expanded`/`onExpand` let the page open the full map itself.
export default function ServiceMap({services, origin=null, single=false, tipOf, washKey, summary, expanded, onExpand, className=''}: {services:Place[]; origin?:LatLng|null; single?:boolean; tipOf?:(id:number)=>string; washKey?:string; summary?:string; expanded?:boolean; onExpand?:(open:boolean)=>void; className?:string}) {
  const [own, setOwn] = useState(false)
  const open = expanded ?? own
  const show = onExpand ?? setOwn
  const pins = services.filter((s):s is Pin=>validPoint(s)).slice(0,20)
  if (!pins.length) return null
  // Below lg the list map is the card of nearbyservices.tsx (vs.haritaKart): 150px, the button lies over the map's lower edge.
  return <div className={'relative mb-5 overflow-hidden rounded-2xl border border-th-border/20 bg-th-bg '+(single?'max-lg:!m-0 max-lg:rounded-none max-lg:border-0':'max-lg:mb-3 max-lg:rounded-[20px] max-lg:border-[#5A5A5A]/10')}>
    <div className={'relative h-44 '+(single?'max-lg:h-[130px] ':'max-lg:h-[150px] '+styles.preview+' ')+className}>
      <Canvas items={pins.slice(0,15)} origin={origin} interactive={false}/>
      {single ? <a className="absolute inset-0 bottom-6" aria-label="Haritadan yol tarifi al" href={drivingLink(pins[0])!} target="_blank" rel="noreferrer"/> :
        <button className="absolute inset-0 bottom-6 max-lg:bottom-0 max-lg:top-6" aria-label="Harita önizlemesini büyüt" onClick={()=>show(true)}/>}
    </div>
    {!single && <button type="button" onClick={()=>show(true)} className="flex w-full items-center gap-2 p-4 text-left text-sm font-bold max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:bg-gradient-to-b max-lg:from-white/0 max-lg:via-white/80 max-lg:to-white max-lg:px-3.5 max-lg:pb-3 max-lg:pt-[26px] max-lg:text-[15px] max-lg:font-extrabold max-lg:leading-5 dark:max-lg:from-th-bg/70 dark:max-lg:via-th-bg/90 dark:max-lg:to-th-bg">
      <MapPinned size={19} className="shrink-0 max-lg:hidden"/>
      {/* Both texts stay whole; when they do not fit side by side the summary takes its own line. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 max-lg:flex-col max-lg:items-start">
        <span className="whitespace-nowrap">Haritada görüntüle</span>
        <span className="whitespace-nowrap text-xs font-normal">{summary ?? pins.length+' servis'}</span>
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FBC300] text-[#5A5A5A] lg:hidden" aria-hidden><MciArrowExpand size={16}/></span>
    </button>}
    {open && <FullMap pins={pins} origin={origin} close={()=>show(false)} tipOf={tipOf} washKey={washKey}/>}
  </div>
}
