import { hizmetleriAra, trSade } from './discovery'
import { SERVICE_LABELS } from './washCatalog'
import { serviceLabels, serviceModes, type ServiceMode } from './serviceMode'
import type { SearchService } from './homeRules'
import type { PlatformCampaign } from './campaignRules'

type Visit = {id:number; mine:number; serviceName:string; categoryName:string; carWash:boolean; hiddenByUser?:boolean; archivedByUser?:boolean}
type Vehicle = {id:number; brand:string; model:string; plate:string}
type WashOffer = {id:number; title:string; description:string; serviceName:string; applicableServices:string[]}
export type SelectionData={
  directory:SearchService[]
  wash:SearchService[]
  visits:Visit[]
  vehicles:Vehicle[]
  campaigns:PlatformCampaign[]
  rounds:{campaigns:WashOffer[]}[]
}

export const serviceNames={...serviceLabels,insurance:'Sigorta'}
export const generalEnabled=(enabled:ServiceMode[])=>enabled.includes('industrial') || enabled.includes('all')
/** "Servisleri Keşfet" for the customer's open mode: the unfiltered list for "all" or no mode, else the mode's list. */
export const searchHref=(mode:ServiceMode|undefined)=>mode && mode!=='all' ? '/servis-ara?tip='+mode : '/servis-ara'
export function localChoices(query:string){
  const q=trSade(query)
  return {
    types:q?serviceModes.filter(k=>trSade(serviceLabels[k]).includes(q)||trSade(k).includes(q)):[],
    washes:q?hizmetleriAra(Object.entries(SERVICE_LABELS),query):[],
  }
}
export type SelectionRow={id:string; title:string;subtitle:string; href:string; image?:string|null}
export function personalResults(query:string,userId:number,enabled:ServiceMode[],data:Partial<SelectionData>){
  const q=trSade(query)
  const hit=(text?:string|null)=>!!q && trSade(text).includes(q)
  const general=generalEnabled(enabled)
  const matches=localChoices(query).washes
  // Expo searches the wash catalogue by keyword independently of mode selection.
  const wash=matches.length>0
  const services:SelectionRow[]=[], appointments:SelectionRow[]=[], vehicles:SelectionRow[]=[], offers:SelectionRow[]=[]
  const result={services,appointments,vehicles,offers}
  if(!userId || !q)return result
  const valid=(v:{id:number})=>Number.isSafeInteger(v?.id) && v.id>0
  const seen=new Set<number>()
  function add(s:SearchService,subtitle:string) {
    if(!valid(s)||seen.has(s.id)||services.length>=8)return
    seen.add(s.id)
    services.push({id:String(s.id),title:s.name||'Servis',subtitle,image:s.image,href:'/servis-ara/'+s.id})
  }
  if(general) for(const s of data.directory || []){
    if(services.length===5)break
    if(hit(s.name)||hit(s.address))add(s,s.address)
  }
  if(wash){
    const available=(s:SearchService)=>matches.find(([key])=>s.keys?.includes(key))
    for(const s of (data.wash || []).filter(available).slice(0,5))add(s,available(s)![1]+' hizmeti sunar')
  }
  for(const a of data.visits||[]){
    if(!valid(a)||a.mine!==userId||a.hiddenByUser||a.archivedByUser||(!general && !a.carWash))continue
    if(hit(a.serviceName)||hit(a.categoryName)) appointments.push({id:String(a.id),title:a.categoryName||'Randevu',subtitle:a.serviceName,href:'/profilim/randevular?appointmentId='+a.id})
    if(appointments.length===5)break
  }
  for(const v of data.vehicles||[]){
    if(valid(v) && (hit(v.brand)||hit(v.model)||hit(v.plate)))
      vehicles.push({id:String(v.id),title:[v.brand,v.model].filter(Boolean).join(' '),subtitle:v.plate,href:'/profilim/araclar'})
    if(vehicles.length===5)break
  }
  const href='/oto-yikama'
  for(const c of data.campaigns||[]){
    if(!valid(c)||(!general && !['car_wash','all'].includes(c.service_type_filter||'')))continue
    const service=c.service?.name || c.services?.[0]?.name
    if(hit(c.title)||hit(c.description)||hit(service))offers.push({id:'general-'+c.id,title:c.title||'Kampanya',subtitle:service||'',href})
    if(offers.length===5)break
  }
  if(wash){
    const rows=(data.rounds||[]).flatMap(group=>group.campaigns)
    let added=0
    for(const c of rows){
      if(!valid(c))continue
      const match=matches.find(([key])=>!c.applicableServices?.length || c.applicableServices.includes(key))
      if(!match&&!hit(c.title)&&!hit(c.description))continue
      offers.push({id:'wash-'+c.id,title:c.title||'Kampanya',subtitle:[c.serviceName,match?.[1]].filter(Boolean).join(' · '),href})
      if(++added===5||offers.length===8)break
    }
  }
  return result
}
