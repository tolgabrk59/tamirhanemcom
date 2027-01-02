// A campaign push carries its own words: {target, title?, body?, url?}. The title and text are shortened to be
// read at a glance; a link is opened only when it is a path of this site ("/...", never "//...").
const MAX_TITLE=60, MAX_BODY=180
const shorten=(text,max)=>{
  const value=typeof text==='string'?text.trim():''
  if(!value||value.length<=max)return value
  const cut=value.slice(0,max-1)
  return cut.slice(0,cut.lastIndexOf(' ')>max*0.6?cut.lastIndexOf(' '):max-1).replace(/[.,;:!?…]+$/,'')+'…'
}
const localUrl=(url)=>{
  if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return ''
  try { const parsed=new URL(url,self.location.origin); return parsed.origin===self.location.origin?parsed.pathname+parsed.search+parsed.hash:'' } catch { return '' }
}
self.addEventListener('push',event=>{
  let payload={}
  try { payload=event.data?.json()||{} } catch {}
  const title=shorten(payload.title,MAX_TITLE)
  const body=shorten(payload.body,MAX_BODY)
  const appointment=payload.target==='appointments'
  const url=localUrl(payload.url)||(appointment?'/profilim/randevular':'/profilim/bildirimler')
  const shown = self.registration.showNotification(title||'Tamirhanem',{
    body:body||(appointment?'Randevunuzla ilgili yeni bir bildirim var.':'Yeni bir bildiriminiz var.'),
    icon:'/favicon.ico',data:{url}
  })
  const refresh = self.clients.matchAll({type:'window',includeUncontrolled:true}).then(tabs=>{
    for (const tab of tabs) tab.postMessage({type:'th-inbox-push'})
  })
  event.waitUntil(Promise.all([shown,refresh]))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const path=localUrl(event.notification.data?.url)||'/profilim/bildirimler'
  const url=new URL(path,self.location.origin).href
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    // The tab already on that page (the path, with whatever query it carries) comes forward; otherwise one opens.
    const target=new URL(url)
    const tab=list.find(client=>{try{const opened=new URL(client.url);return opened.origin===target.origin&&opened.pathname===target.pathname&&(!target.search||opened.search===target.search)}catch{return false}})
    return tab?tab.focus():self.clients.openWindow(url)
  }))
})
self.addEventListener('install',()=>{ self.skipWaiting() })
