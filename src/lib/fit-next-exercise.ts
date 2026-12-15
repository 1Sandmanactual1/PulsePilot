type Slot={id:string;plan?:{durationSeconds?:number};complete:boolean};
type Exercise={id:string;slots:readonly Slot[]};
export function nextPlannedExercise(
 currentId:string, tappedSlotId:string, before:readonly Slot[], after:readonly Slot[], ordered:readonly Exercise[],
){
 const current=ordered.findIndex(e=>e.id===currentId);
 const prior=before.filter(s=>s.plan);
 const next=after.filter(s=>s.plan);
 if(current<0||!prior.length||prior.length!==next.length||prior.some((s,i)=>s.id!==next[i].id||s.plan?.durationSeconds!==undefined)||
   !prior.some(s=>s.id===tappedSlotId&&!s.complete)||prior.some(s=>s.id!==tappedSlotId&&!s.complete)||
   after.some(s=>!s.complete))return null;
 return ordered.slice(current+1).find(e=>e.slots.some(s=>s.plan&&s.plan.durationSeconds===undefined&&!s.complete))?.id??null;
}
