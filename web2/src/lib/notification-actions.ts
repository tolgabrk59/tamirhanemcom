const NOTIFICATION_TYPE_TO_CATEGORY: Record<string, string> = {
  'appointment': 'appointments',
  'message': 'service_updates',
  'chat': 'service_updates',
  'rating': 'service_updates',
  'question': 'service_updates',
  'promotion': 'promotions',
  'campaign': 'promotions',
  'spare_part': 'spare_parts',
  'vehicle_reminder': 'vehicle_reminders',
  'mtv': 'vehicle_reminders',
  'inspection': 'vehicle_reminders',
  'insurance': 'vehicle_reminders',
  'maintenance': 'vehicle_reminders',
};
const TITLE_SETTING: Record<string, string> = {
  'Yaklaşan Randevu Hatırlatması': 'appointment_reminder_1h',
  'Oto Yıkama Hatırlatması': 'appointment_reminder_1h',
  'Yarın Randevunuz Var': 'appointment_reminder_1d',
  'Yarın Oto Yıkama Randevunuz Var': 'appointment_reminder_1d',
  'Randevu Onaylandı': 'appointment_confirmed',
  'Randevunuz Onaylandı': 'appointment_confirmed',
  'Randevu İptal Edildi': 'appointment_cancelled',
  'Randevunuz İptal Edildi': 'appointment_cancelled',
  'İşleminiz Başladı': 'service_started',
  'Aracınız Hazır': 'service_ready',
  '✨ Aracınız Hazır!': 'service_ready',
  'Randevunuz Tamamlandı': 'service_completed',
  'Randevu Tamamlandı': 'service_completed',
  'Randevu Otomatik Tamamlandı': 'service_completed',
  'Müdavim İndirimi Kazandınız': 'loyalty_rewards',
  'Ücretsiz Yıkama Hakkı Kazandınız': 'loyalty_rewards',
};
const SETTING_CATEGORY: Record<string, string> = {
  appointment_reminder_1h: 'appointments', appointment_reminder_1d: 'appointments',
  appointment_confirmed: 'appointments', appointment_cancelled: 'appointments',
  mtv_reminder: 'vehicle_reminders', inspection_reminder: 'vehicle_reminders',
  insurance_reminder: 'vehicle_reminders', maintenance_reminder: 'vehicle_reminders',
  service_started: 'service_updates', service_completed: 'service_updates',
  service_ready: 'service_updates', additional_work: 'service_updates',
  loyalty_rewards: 'promotions',
}

type Preferences = {
  masterEnabled?: boolean
  categorySettings?: Record<string, boolean>
  subSettings?: Record<string, boolean>
}
type Notice = {type:string;title:string;message:string;relatedId?:string}

export function visibleNotification(n: Pick<Notice, 'type' | 'title'>, prefs?: Preferences | null) {
  if (!prefs) return true
  if (prefs.masterEnabled === false) return false
  const setting = TITLE_SETTING[n.title.trim()]
  const category = SETTING_CATEGORY[setting] || NOTIFICATION_TYPE_TO_CATEGORY[n.type.toLowerCase()]
  if (category && prefs.categorySettings?.[category] === false) return false
  return !setting || prefs.subSettings?.[setting] !== false
}

export function destination(n: Notice, owner = false) {
  const text = (n.title + ' ' + n.message).toLocaleLowerCase('tr-TR')
  if (n.type === 'transaction' || /güvence|bloke|depozito/.test(text)) return '/profilim/cuzdanim'
  if (n.type === 'question') return owner ? '/isletmem/sorular' : '/profilim/sorular'
  if (n.type === 'rating') return owner ? '/isletmem?bolum=ayarlar#yorumlar' : '/profilim/degerlendirmeler'
  if (n.title === 'Hakedişiniz Oluştu' || n.title === 'Ödemeniz gönderildi') return '/isletmem?bolum=kazanc'
  const related = /^[1-9]\d{0,14}$/.test(n.relatedId || '')
  const appointment = ['appointment', 'offer', 'message', 'chat'].includes(n.type)
  if ((appointment && related) || /tarih|öneri|onay|iptal/.test(text))
    return '/profilim/randevular' + (related ? '?appointmentId=' + n.relatedId : '')
  return owner ? '/isletmem' : '/oto-yikama'
}
export async function changeNotifications(ids:number[],update:(id:number)=>Promise<boolean>){
  const unique=Array.from(new Set(ids))
  const done=new Set<number>()
  for(let i=0;i<unique.length;i+=4){
    await Promise.all(unique.slice(i,i+4).map(async id=>{
      try{if(await update(id))done.add(id)}catch{ /* Keep failed items available for retry. */ }
    }))
  }
  return done
}
