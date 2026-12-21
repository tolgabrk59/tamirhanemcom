const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/prefsRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const customer=r.visibleCategories(false),business=r.visibleCategories(true)
test('car-wash mode hides spare_parts, business sees its own list',()=>{assert.deepEqual(customer.map(c=>c.id),['appointments','vehicle_reminders','service_updates','promotions']);assert.deepEqual(r.visibleCategories(false,false).map(c=>c.id),['appointments','vehicle_reminders','service_updates','promotions','spare_parts']);assert.deepEqual(business.map(c=>c.id),['appointments','system']);assert.deepEqual(business.flatMap(c=>c.subcategories.map(s=>s.id)),['isletme_yeni_talep','isletme_yanit_hatirlatma','isletme_iptal_degisiklik','isletme_musteri_durumu','isletme_gun_hatirlatma','isletme_kazanc','isletme_yorum','isletme_soru','isletme_favori'])})
test('mobile labels keep Turkish characters',()=>{assert.equal(customer[0].title,'Randevu Hat\u0131rlatmalar\u0131');assert.equal(customer[0].subcategories[0].title,'1 Saat \u00d6nce');assert.equal(customer[3].subcategories.length,1);assert.equal(business[1].title,'Kazan\u00e7 ve Geri Bildirim')})
test('defaults are all on for both lists',()=>{const d=r.defaultPrefs();assert.equal(d.masterEnabled,true);assert.equal(Object.keys(d.categorySettings).length,6);assert.equal(Object.keys(d.subSettings).length,25);assert.ok(Object.values(d.categorySettings).every(Boolean));assert.ok(Object.values(d.subSettings).every(Boolean))})
test('server values merge over defaults only with a boolean master',()=>{assert.deepEqual(r.mergeServerPrefs(null),r.defaultPrefs());assert.deepEqual(r.mergeServerPrefs({categorySettings:{appointments:false}}),r.defaultPrefs());const m=r.mergeServerPrefs({masterEnabled:false,categorySettings:{appointments:false},subSettings:{}});assert.equal(m.masterEnabled,false);assert.equal(m.categorySettings.appointments,false);assert.equal(m.categorySettings.promotions,true);assert.equal(m.subSettings.mtv_reminder,true)})
test('master sets every visible category and sub, hidden ones stay',()=>{const off=r.toggleMaster(r.defaultPrefs(),false,customer);assert.equal(off.masterEnabled,false);for(const c of customer){assert.equal(off.categorySettings[c.id],false);for(const s of c.subcategories)assert.equal(off.subSettings[s.id],false)}assert.equal(off.categorySettings.spare_parts,true);assert.equal(off.subSettings.stock_available,true);assert.equal(off.subSettings.isletme_kazanc,true);const on=r.toggleMaster(off,true,customer);assert.deepEqual(on,r.defaultPrefs())})
test('category sets all its subs',()=>{const p=r.toggleCategory(r.defaultPrefs(),'vehicle_reminders',customer);assert.equal(p.masterEnabled,true);assert.equal(p.categorySettings.vehicle_reminders,false);for(const id of ['mtv_reminder','inspection_reminder','insurance_reminder','maintenance_reminder'])assert.equal(p.subSettings[id],false);assert.equal(p.subSettings.service_started,true);const back=r.toggleCategory(p,'vehicle_reminders',customer);assert.deepEqual(back,r.defaultPrefs())})
test('turning a category on while master is off turns master on',()=>{const off=r.toggleMaster(r.defaultPrefs(),false,customer);const p=r.toggleCategory(off,'promotions',customer);assert.equal(p.masterEnabled,true);assert.equal(p.categorySettings.promotions,true);assert.equal(p.subSettings.loyalty_rewards,true);assert.equal(p.categorySettings.appointments,false);const stale={...r.defaultPrefs(),masterEnabled:false};assert.equal(r.categoryOn(stale,'appointments'),false);const q=r.toggleCategory(stale,'appointments',customer);assert.equal(q.masterEnabled,true);assert.equal(q.categorySettings.appointments,true)})
test('sub toggle flips one value and shows off under a closed parent',()=>{const p=r.toggleSub(r.defaultPrefs(),'mtv_reminder');assert.equal(p.subSettings.mtv_reminder,false);assert.equal(p.subSettings.inspection_reminder,true);assert.equal(r.subOn(p,'vehicle_reminders','mtv_reminder'),false);assert.equal(r.subOn(p,'vehicle_reminders','inspection_reminder'),true);const closed=r.toggleCategory(r.defaultPrefs(),'appointments',customer);assert.equal(r.subOn(closed,'appointments','appointment_confirmed'),false)})
test('payload has exactly the mobile keys',()=>{assert.deepEqual(Object.keys(r.toggleSub(r.defaultPrefs(),'x')),['masterEnabled','categorySettings','subSettings'])})

test('preference fallback is scoped, ignores corrupt data and stores no session fields',()=>{
 const storage=new Map(), local={}
 new Function('exports','localStorage',code)(local,{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)})
 local.cachePrefs(14,{...r.defaultPrefs(),masterEnabled:false,jwt:'never-store'})
 assert.equal(local.cachedPrefs(14).masterEnabled,false)
 assert.equal(local.cachedPrefs(19).masterEnabled,true)
 assert.ok(![...storage.values()][0].includes('never-store'))
 storage.set([...storage.keys()][0],'{bad')
 assert.deepEqual(local.cachedPrefs(14),r.defaultPrefs())
 local.cachePrefs(0,r.defaultPrefs())
 assert.equal(storage.size,1)
})
test('unavailable browser storage does not block preference updates',()=>{
 const local={}
 new Function('exports','localStorage',code)(local,{getItem(){throw Error()},setItem(){throw Error()}})
 local.cachePrefs(14,r.defaultPrefs())
 assert.deepEqual(local.cachedPrefs(14),r.defaultPrefs())
})

test('preference saves serialize across navigation without delaying another account', async()=>{
  const events=[]
  let release
  const gate=new Promise(done=>release=done)
  const first=r.queuePreferenceSave(14,async()=>{events.push('first');await gate})
  const second=r.queuePreferenceSave(14,async()=>{events.push('second')})
  const read=r.pendingPreferenceSave(14).then(()=>events.push('read'))
  await r.queuePreferenceSave(19,async()=>{events.push('other')})
  assert.deepEqual(events,['first','other'])
  release()
  await Promise.all([first,second,read])
  assert.deepEqual(events,['first','other','second','read'])
})
test('a rejected preference save does not block the following selection',async()=>{
  const first=r.queuePreferenceSave(14,async()=>{throw Error('offline')})
  let saved=false
  const second=r.queuePreferenceSave(14,async()=>{saved=true})
  await assert.rejects(first,/offline/)
  await second
  assert.equal(saved,true)
})
