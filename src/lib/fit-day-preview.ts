export type FitDayPreview={limit:number;order:"first"|"last";skipEmptyDates?:true};
export const defaultFitDayPreview:FitDayPreview={limit:5,order:"first"};

export function fitDayPreviewKey(scope:string){
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))return null;
 return "pulsepilot.training-home-preview.v1."+scope;
}
export function parseFitDayPreview(limit:string,order:FitDayPreview["order"],skipEmptyDates=false):FitDayPreview|null{
 const input=limit.trim();
 if(!/^(?:[1-9]|10)$/.test(input)||(order!=="first"&&order!=="last"))return null;
 return {limit:Number(input),order,...(skipEmptyDates?{skipEmptyDates:true as const}:{})};
}
export function readFitDayPreview(raw:string|null):FitDayPreview{
 if(raw!==null&&raw.length<=128)try{
  const v=JSON.parse(raw);
  if(v&&typeof v.limit==="number"&&Number.isInteger(v.limit)&&
    (v.order==="first"||v.order==="last"))return parseFitDayPreview(String(v.limit),v.order,v.skipEmptyDates===true)??defaultFitDayPreview;
 }catch{/* Invalid preferences stay untouched until the user saves a valid setting. */}
 return defaultFitDayPreview;
}
export function visibleDaySets<T>(items:readonly T[],preview:FitDayPreview){
 const offset=preview.order==="last"?Math.max(0,items.length-preview.limit):0;
 return items.slice(offset,offset+preview.limit).map((item,i)=>({item,index:offset+i}));
}
