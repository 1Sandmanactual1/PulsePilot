import {createElement,useEffect,useRef,useState} from "react";
import {Platform,Pressable,View} from "react-native";
import {GuestText as Text} from "@/components/GuestFrame";
import {getStrengthGrid,previewMappedStrength,MAPPED_CSV_LIMIT,type Grid,type Mapping,type Field} from "@/lib/mapped-strength-csv";
import type {Batch} from "@/lib/fitnotes-guest-core.mjs";
const fields:readonly [Field,string][]=[["date","Date column"],["exercise","Exercise column"],["reps","Reps column"],["weight","Weight column"],["unit","Weight unit column"],["note","Notes column"],["category","Category column"],["status","Completion status column"]];
const empty:Mapping={fields:{},dateFormat:"",weightMode:"",actual:false};
const options=(values:readonly [string,string][])=>values.map(([value,label])=>createElement("option",{key:value,value},label));
const select=(label:string,value:string,values:readonly [string,string][],change:(value:string)=>void,disabled:boolean)=>createElement("label",{style:{display:"flex",flexDirection:"column",gap:4}},createElement("span",null,label),createElement("select",{"aria-label":label,value,disabled,style:{width:"100%",minWidth:0,maxWidth:"100%"},onChange:(e:{currentTarget:HTMLSelectElement})=>change(e.currentTarget.value)},options(values)));
export function GuestStrengthCsvMap({disabled,today,onPreview,onReset,sourceFile}:{disabled:boolean;today:string;onPreview:(b:Batch)=>void;onReset:()=>void;sourceFile?:File}){
 const [grid,setGrid]=useState<Grid|null>(null);
 const [mapping,setMapping]=useState<Mapping>(empty);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const generation=useRef(0);
 const alive=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;};},[]);
 const set=(next:Mapping)=>{generation.current++;onReset();setMapping(next);setMessage("");};
 async function choose(file:File){
  const version=++generation.current;
  onReset();setGrid(null);setMapping(empty);setBusy(true);setMessage("");
  try{
   if(!/\.csv$/i.test(file.name)||file.size>MAPPED_CSV_LIMIT)throw Error("Choose a strength CSV up to 3 MB.");
   const next=getStrengthGrid(await file.text());if(alive.current&&generation.current===version){setGrid(next);setMapping({...empty,fields:next.suggestions});}
  }catch(e){if(alive.current&&generation.current===version)setMessage(e instanceof Error?e.message:"Could not read CSV.");}
  finally{if(alive.current&&generation.current===version)setBusy(false);}
 }
 useEffect(()=>{if(sourceFile)void choose(sourceFile);},[sourceFile]);
 async function preview(){
  if(!grid||busy)return;
  const version=++generation.current;
  setBusy(true);setMessage("");onReset();
  try{
   const result=await previewMappedStrength(grid,mapping,today);
   if(alive.current&&generation.current===version)onPreview(result);
  }
  catch(e){if(alive.current&&generation.current===version)setMessage(e instanceof Error?e.message:"Could not preview strength sets.");}
  finally{if(alive.current&&generation.current===version)setBusy(false);}
 }
 if(Platform.OS!=="web")return null;
 const columns:[string,string][]=[["","Select a column"],...(grid?.headers??[]).map((h,i):[string,string]=>[String(i),h])];
 return <View style={{gap:8}}>
  <Text accessibilityRole="header">Map another strength CSV</Text>
  <Text>Choose a CSV with completed sets and an explicit recorded weight and unit. Use 0 only if your export actually recorded 0. The file stays in this browser and imports into the same dated Training log as FitNotes CSV.</Text>
  {createElement("input",{type:"file",style:{maxWidth:"100%"},accept:".csv,text/csv","aria-label":"Generic strength CSV file",disabled:disabled||busy,onChange:(e:{currentTarget:HTMLInputElement})=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void choose(file);}})}
  {grid?<>
   <Text>{grid.body.length} CSV data rows. Review any suggested columns below.</Text>
   {select("Source date format",mapping.dateFormat,[["","Choose the source format"],["iso","YYYY-MM-DD (date only)"],["offset","ISO datetime with UTC or explicit offset"],["mdy","Month/day/year (M/D/YYYY)"],["dmy","Day/month/year (D/M/YYYY)"]],v=>set({...mapping,dateFormat:v as Mapping["dateFormat"]}),disabled||busy)}
   {select("Weight handling",mapping.weightMode,[["","Choose what the weight values mean"],["kg","All weights are kilograms (kg)"],["lb","All weights are pounds (lb)"],["column","Read each row’s kg or lb unit column"]],v=>set({...mapping,weightMode:v as Mapping["weightMode"]}),disabled||busy)}
   {fields.filter(([f])=>f==="unit"?mapping.weightMode==="column":true).map(([f,l])=>
    <View key={f}>{select(l,mapping.fields[f]===undefined?"":String(mapping.fields[f]),columns,v=>set({...mapping,fields:{...mapping.fields,[f]:v===""?undefined:Number(v)}}),disabled||busy)}</View>)}
   <Pressable accessibilityRole="checkbox" accessibilityState={{checked:mapping.actual,disabled}} disabled={disabled||busy} onPress={()=>set({...mapping,actual:!mapping.actual})} style={{padding:10}}>
    <Text>{mapping.actual?"☑":"☐"} This file contains completed sets, not planned or scheduled sets</Text>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Preview mapped sets" disabled={disabled||busy} onPress={()=>void preview()} style={{padding:10}}>
    <Text>Preview mapped sets</Text>
   </Pressable>
  </>:null}
  {message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
 </View>;
}
