import {useEffect,useState} from "react";
import {exerciseRestPreferenceKey} from "./fit-graph-default";
import {appStorage} from "./storage";

type WeightUnit="lb"|"kg";
export function readWeightIncrement(value:string|null):string|null{
 if(value===null||! /^(?:\d{1,4}(?:\.\d{1,4})?|\.\d{1,4})$/.test(value))return null;
 const number=Number(value);
 return number>0&&number<=1000?String(number):null;
}

export function stepWeightDraft(raw:string,increment:string,direction:-1|1):string|null{
 const draft=raw.trim()||"0";
 const step=readWeightIncrement(increment);
 if(!step||! /^(?:\d{1,6}(?:\.\d{1,16})?|\.\d{1,16})$/.test(draft)||Number(draft)>100000)return null;
 const decimals=(value:string)=>value.split(".")[1]?.length??0;
 const places=Math.max(decimals(draft),decimals(step));
 const scaled=(value:string)=>{
   const [whole,fraction=""]=value.split(".");
   return BigInt((whole||"0")+fraction.padEnd(places,"0"));
 };
 const next=scaled(draft)+BigInt(direction)*scaled(step);
 if(next<0n||next>scaled("100000"))return null;
 const digits=next.toString().padStart(places+1,"0");
 const result=places?digits.slice(0,-places)+(digits.slice(-places).replace(/0+$/,"")?("."+digits.slice(-places).replace(/0+$/,"")):""):digits;
 return result.length<=18?result:null;
}

export function useExerciseWeightIncrement(scope:string,noteKey:string|null,unit:WeightUnit|undefined){
 const proven=unit?exerciseRestPreferenceKey(scope,noteKey):null;
 const key=proven?proven.replace("pulsepilot.exercise-rest-seconds.v1.",`pulsepilot.exercise-weight-step.v1.${unit}:`):null;
 const [loaded,setLoaded]=useState<{key:string;value:string|null;bad?:boolean}|null>(null);
 useEffect(()=>{
   if(!key)return;
   let active=true;
   void appStorage.getItem(key).then(raw=>{
     if(!active)return;
     const value=readWeightIncrement(raw);
     setLoaded({key,value,bad:raw!==null&&value===null});
   }).catch(()=>{if(active)setLoaded({key,value:null,bad:true});});
   return()=>{active=false;};
 },[key]);
 if(!key||!unit)return undefined;
 const setting=loaded?.key===key?loaded:null;
 return {key,unit,value:setting?.value??null,loading:setting===null,bad:!!setting?.bad,
   update:(value:string|null)=>setLoaded({key,value})};
}
export type WeightIncrementSetting=ReturnType<typeof useExerciseWeightIncrement>;
