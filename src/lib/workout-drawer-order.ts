import {Platform} from "react-native";

/** New drag writes require the existing cross-tab lock; other writers are unchanged. */
export const drawerOrderLockAvailable=()=>Platform.OS==="web"&&typeof navigator!=="undefined"&&
 typeof navigator.locks?.request==="function";

export function sameWorkoutOrder(a:readonly string[],b:readonly string[]){
 return a.length===b.length&&a.every((id,i)=>id===b[i]);
}

export function permuteWorkoutRows<T>(rows:readonly T[],idFor:(row:T)=>string,expected:readonly string[],next:readonly string[]):T[]|null{
 const current=rows.map(idFor);
 if(current.length<2||!sameWorkoutOrder(current,expected)||sameWorkoutOrder(current,next)||
   new Set(current).size!==current.length||new Set(next).size!==current.length||next.length!==current.length)return null;
 const byId=new Map(rows.map(row=>[idFor(row),row]));
 if(next.some(id=>!byId.has(id)))return null;
 return next.map(id=>byId.get(id)!);
}
