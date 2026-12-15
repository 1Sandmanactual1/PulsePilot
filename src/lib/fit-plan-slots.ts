export type FitPlanSet={weightLb?:number;reps?:number;durationSeconds?:number;note?:string;weight?:number;unit?:"lb"|"kg"};
export const fitSlotId=(index:number)=>`pulsepilot-plan-slot-${index}`;
/** Keep explicitly edited slots in their position; older logs fill remaining slots in order. */
export function fitPlanSlots<T extends {id:string}>(plans:readonly FitPlanSet[],sets:readonly T[],slotId=fitSlotId,strict=false){
 const bySlot=new Map(plans.map((_,index)=>[slotId(index),index]));
 const direct=new Map<number,T>();
 const rest:T[]=[];
 for(const set of sets){
  const index=bySlot.get(set.id);
  if(index===undefined||direct.has(index))rest.push(set);
  else direct.set(index,set);
 }
 let cursor=0;
 const result=plans.map((plan,index)=>({id:slotId(index),plan,set:direct.get(index)??(strict?undefined:rest[cursor++])}));
 return [...result,...rest.slice(cursor).map(set=>({id:set.id,plan:undefined,set}))];
}
