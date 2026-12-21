export type Trust = {
  userId:number; score:number; completed:number; cancelled:number; attendance:number
  average:number; count:number; badges:string[]
}

export async function loadTrust(ids:number[],service:number,get:(path:string)=>Promise<{data:Trust[]}>,active:()=>boolean){
  const unique=Array.from(new Set(ids.filter(id=>Number.isSafeInteger(id)&&id>0)))
  const profiles:Record<number,Trust>={}
  let partial=false
  for(let i=0;i<unique.length&&active();i+=50){
    const group=unique.slice(i,i+50)
    try{
      const result=await get('customer-profile/batch/'+service+'/'+group.join(','))
      if(!active())break
      for(const entry of result.data)if(group.includes(entry.userId))profiles[entry.userId]=entry
    }catch{partial=true}
  }
  return {profiles,partial}
}

export const labels:Record<string,string>={bronze:'Bronz',silver:'Gümüş',gold:'Altın',reliable:'Güvenilir',vip:'VIP'}
export function trustLevel(score:number){
  if(score>=80)return ['Çok Güvenilir','#10B981']
  if(score>=60)return ['Güvenilir','#3B82F6']
  if(score>=40)return ['Orta','#F59E0B']
  return ['Düşük','#EF4444']
}
