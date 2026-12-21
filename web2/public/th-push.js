self.addEventListener('push',event=>{
  let target
  try { target=event.data.json().target } catch {}
  const appointment=target==='appointments'
  const url=appointment?'/profilim/randevular':'/profilim/bildirimler'
  const shown = self.registration.showNotification('Tamirhanem',{
    body:appointment?'Randevunuzla ilgili yeni bir bildirim var.':'Yeni bir bildiriminiz var.',
    icon:'/favicon.ico',data:{url}
  })
  const refresh = self.clients.matchAll({type:'window',includeUncontrolled:true}).then(tabs=>{
    for (const tab of tabs) tab.postMessage({type:'th-inbox-push'})
  })
  event.waitUntil(Promise.all([shown,refresh]))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const path=event.notification.data?.url==='/profilim/randevular'?'/profilim/randevular':'/profilim/bildirimler'
  const url=new URL(path,self.location.origin).href
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    const tab=list.find(client=>client.url===url)
    return tab?tab.focus():self.clients.openWindow(url)
  }))
})
