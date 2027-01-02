type Result = { reviewable?: number[]; data?: { canReview?: boolean } | {appointment:{id:number};rating:number}[] }

export async function ownerReviewChecks(ids: number[], get: (path: string) => Promise<Result>, active: () => boolean, given: Record<number,number> = {}) {
  const result: Record<number, boolean> = {}
  let fallback = false
  for (let start = 0; start < ids.length && active(); start += 100) {
    const group = ids.slice(start, start + 100)
    if (!fallback) {
      try {
        const response = await get('customer-reviews/batch/' + group.join(','))
        if (Array.isArray(response.reviewable)) {
          if(Array.isArray(response.data))for(const row of response.data){
            const id=Number(row.appointment?.id), value=Number(row.rating)
            if(group.includes(id)&&Number.isInteger(value)&&value>=1&&value<=5)given[id]=value
          }
          const allowed = new Set(response.reviewable)
          for (const id of group) result[id] = !given[id] && allowed.has(id)
          continue
        }
      } catch {
        // Servers running the previous Strapi version only support per-appointment checks.
      }
      fallback = true
    }
    for (let i = 0; i < group.length && active(); i += 4) {
      await Promise.all(group.slice(i, i + 4).map(async id => {
        try {
          const data=(await get('customer-reviews/can-review/' + id)).data
          result[id]=!Array.isArray(data)&&data?.canReview===true
        } catch {
          result[id] = false
        }
      }))
    }
  }
  return result
}

export async function receivedRatings(service:number,ids:number[],get:(path:string)=>Promise<{data:{id:number;value:number}[]}>,active:()=>boolean){
  const result:Record<number,number>={}
  for(let start=0;start<ids.length&&active();start+=20){
    const group=ids.slice(start,start+20)
    const response=await get('appointment-ratings/'+service+'/'+group.join(','))
    for(const {id,value} of response.data)if(group.includes(id)&&!result[id])result[id]=value
  }
  return result
}

export function ratingBody(owner:boolean,id:number,service:number,user:number,value:number,comment:string,off:boolean,note:string){
  if(!Number.isInteger(value)||value<1||value>5)throw Error('Geçersiz puan')
  const fields={appointment:id,comment:comment.trim()||null}
  return {data:owner?{...fields,rating:value,tags:[]}:{...fields,value,service,user,
    off_platform_payment_suggested:off,off_platform_payment_note:off?(note.trim()||null):null}}
}
