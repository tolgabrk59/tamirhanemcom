'use client'
import {useRef,useState} from 'react'
import {flushSync} from 'react-dom'
import {IonSend,IonStar,IonStarOutline} from '@/components/icons/mobil'
import {api,field} from '@/lib/mobil'
import {ratingBody} from '@/lib/review-checks'

// kutu: the width of the block in the row of the card (default: the whole row).
// plain: the PastOffers screen — stars, optional comment, "Değerlendir"; no quick tags, no off-platform report.
type Props={owner:boolean;id:number;service:number;user:number;name:string;given?:number;received?:number;allowed:boolean;disabled:boolean;saved:(n:number)=>void;plain?:boolean;kutu?:string}
const stars=[1,2,3,4,5]
// Mobile PastAppointments quick tags: sent in front of the comment as "tags. comment".
export const QUICK_TAGS=['Zamanında','Özenli iş','Güler yüzlü','Temiz alan','Fiyat uygun']
export const taggedComment=(tags:string[],comment:string)=>[tags.join(', '),comment.trim()].filter(Boolean).join('. ')
function Score({value,blue=false}:{value:number;blue?:boolean}){
  return <span className="inline-flex" role="img" aria-label={value+' / 5'} style={{color:blue?'#3B82F6':'#E5B000'}}>
    {stars.map(n=>n<=value?<IonStar key={n} size={16}/>:<IonStarOutline key={n} size={16}/>)}
  </span>
}
export default function RatingDialog({owner,id,service,user,name,given,received,allowed,disabled,saved,plain=false,kutu='w-full max-lg:-order-2 max-lg:w-auto max-lg:min-w-[calc(50%-4px)] max-lg:flex-1'}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const sending=useRef(false)
  const [busy,setBusy]=useState(false)
  const [value,rate]=useState(0)
  const [comment,write]=useState('')
  const [tags,setTags]=useState<string[]>([])
  const [off,toggle]=useState(false)
  const [note,edit]=useState('')
  const [error,fail]=useState('')
  const [open,setOpen]=useState(false)
  const title=owner?'Müşteriyi Değerlendir':'Servisi Değerlendir'
  const offer=!owner&&plain
  // Mobile ServiceRatingModal.tsx 47 and RatingModal.tsx 49: the heading of the window and its subtitle. The PastOffers
  // window (plain) keeps its own pair (PastOffers.tsx 1600-1603, passed as `name`).
  const heading=plain?title:owner?'Müşteriyi Değerlendirin':'Değerlendirin'
  const subtitle=plain?name:owner?`${name||'Müşteri'} hakkında değerlendirmenizi yapın`:`${name||'Servis'} hizmetini değerlendirin`
  const labels=owner?['Sorunlu Müşteri','Zor Müşteri','Normal','İyi Müşteri','Mükemmel Müşteri!']:['Çok Kötü','Kötü','Orta','İyi','Mükemmel!']
  if(!given&&!received&&!allowed)return null
  return <div className={kutu+' space-y-2 text-sm'}>
    {owner&&!!received&&<div className="flex items-center gap-2">Aldığınız Puan: <Score value={received}/></div>}
    {given?<div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 font-semibold text-slate-700">
      <Score value={given} blue={owner}/>{owner?'Müşteri Değerlendirildi':'Değerlendirildi'}
    </div>:allowed&&<>
      <button type="button" disabled={disabled} aria-haspopup="dialog" className={'flex min-h-11 w-full items-center justify-center gap-2 rounded-xl font-semibold bg-[#FFC507] text-[#353535]'+(plain?'':' max-lg:gap-[5px] max-lg:border max-lg:border-[#F8E7A5] max-lg:bg-[#FFF8DB] max-lg:px-2.5 max-lg:text-[11px] max-lg:font-extrabold max-lg:text-[#7A5A00] dark:max-lg:border-amber-500/30 dark:max-lg:bg-amber-500/10 dark:max-lg:text-amber-200')} onClick={()=>{if(plain)flushSync(()=>setOpen(true));dialog.current?.showModal()}}>
        <IonStar size={16} className={plain?undefined:'max-lg:text-[#E5B000]'}/>{owner?title:'Değerlendir'}
      </button>
      <dialog ref={dialog} aria-label={heading} className="fixed inset-0 m-auto max-h-[90dvh] w-[92vw] max-w-sm rounded-3xl bg-th-bg p-0 text-th-fg backdrop:bg-slate-900/50"
        onCancel={e=>{if(busy)e.preventDefault()}} onClick={e=>{if(!busy&&e.target===e.currentTarget)dialog.current?.close()}}
        // The browser fires `close` as a later task: one left over from an Escape can arrive after the window was reopened.
        onClose={()=>{if(dialog.current?.open)return;setOpen(false);rate(0);write('');setTags([]);toggle(false);edit('');fail('')}}>
        {(!plain||open)&&<form className="space-y-4 p-5" onSubmit={async e=>{
          e.preventDefault()
          if(sending.current||!value||disabled)return
          sending.current=true;setBusy(true);fail('')
          try{
            await api(owner?'customer-reviews':'ratings','POST',ratingBody(owner,id,service,user,value,owner?comment:taggedComment(tags,comment),off,note))
            dialog.current?.close()
            saved(value)
          }catch(e){fail(e instanceof Error?e.message:'Değerlendirme gönderilemedi.')}
          finally{sending.current=false;setBusy(false)}
        }}>
          <header className="text-center"><h2 className="text-lg font-bold">{heading}</h2><p>{subtitle}</p></header>
          <fieldset disabled={busy}>
            <legend className="sr-only">Puan</legend>
            <div className="flex justify-center">{stars.map(n=><button type="button" key={n} aria-label={n+' yıldız'} aria-pressed={n===value}
              onClick={()=>rate(n)} className="grid size-11 place-items-center">{n<=value?<IonStar size={36} color="#FFC507"/>:<IonStarOutline size={36} color="#94A3B8"/>}</button>)}</div>
            <p className="text-center font-medium" aria-live="polite">{labels[value-1]||'Puan vermek için yıldızlara dokunun'}</p>
          </fieldset>
          {!owner&&!offer&&<div className="flex flex-wrap justify-center gap-2">{QUICK_TAGS.map(t=><button type="button" key={t} disabled={busy} aria-pressed={tags.includes(t)}
            onClick={()=>setTags(v=>v.includes(t)?v.filter(x=>x!==t):[...v,t])}
            className={'rounded-full border px-3 py-1 text-xs '+(tags.includes(t)?'border-[#FFD95A] bg-[#FFF4C7] text-[#353535]':'border-th-border/40')}>{t}</button>)}</div>}
          <div>{offer&&<p className="mb-1 text-sm font-medium">Yorumunuz (Opsiyonel)</p>}<textarea className={field} aria-label="Yorum" maxLength={500} disabled={busy} value={comment} onChange={e=>write(e.target.value)}
            placeholder={offer?'Deneyiminizi paylaşın...':owner?'Notunuzu yazın (isteğe bağlı)':'Yorumunuzu yazın (isteğe bağlı)'}/><small className="block text-right">{comment.length}/500</small></div>
          {!owner&&!offer&&<div className="space-y-2">
            <label className="flex items-start gap-2"><input type="checkbox" checked={off} disabled={busy} onChange={e=>{toggle(e.target.checked);if(!e.target.checked)edit('')}}/>
              Servis hizmet sırasında uygulama dışı / nakit ödeme önerdi</label>
            {off&&<><p className="text-xs">Bu bildiriminiz risk inceleme ekibimize iletilir, kimliğiniz gizli tutulur.</p>
              <textarea aria-label="Ödeme bildirimi ayrıntıları" className={field} maxLength={500} disabled={busy} value={note} onChange={e=>edit(e.target.value)} placeholder="Detayları yazabilirsiniz (isteğe bağlı)"/>
              <small className="block text-right">{note.length}/500</small></>}
          </div>}
          {error&&<p role="alert" className="text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>{offer?'İptal':'Vazgeç'}</button>
            <button type="submit" disabled={!value||busy||disabled} className="min-h-11 rounded-xl bg-[#FFC507] font-bold text-[#353535] disabled:opacity-50">{!busy&&<IonSend size={16} className="mr-1.5 inline lg:hidden" aria-hidden/>}{busy?'Gönderiliyor…':offer?'Değerlendir':'Gönder'}</button>
          </div>
        </form>}
      </dialog>
    </>}
  </div>
}
