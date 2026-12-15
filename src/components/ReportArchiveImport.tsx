import { createElement, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { GuestText as Text } from "./GuestFrame";
import { MealHistoryImport } from "./MealHistoryImport";
import { WeightHistoryImport } from "./WeightHistoryImport";
import { readReportArchive, type ReportMember } from "@/lib/report-archive";
import { commitReportActivities, parseExerciseReport, previewReportActivities, type ReportActivity } from "@/lib/exercise-report-import";
import { localDay } from "@/lib/guest-workout";
import type { DateFormat } from "@/lib/mapped-strength-csv";
import type { NutritionFoodEntry } from "@/types/domain";
const labels={meals:"Meal totals",weight:"Weigh-ins",exercise:"Exercise summaries"};
function Action({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" onPress={run} disabled={disabled} accessibilityState={{disabled}}
  style={{minHeight:44,padding:10,opacity:disabled?0.55:1}}><Text>{label}</Text></Pressable>;
}
export function ReportArchiveImport({ file,owner,onSaving,onOwnerFoods }: {
 file:File;owner?:string;onSaving:(saving:boolean)=>void;onOwnerFoods?:(rows:NutritionFoodEntry[])=>void
}){
 const [rows,setRows]=useState<ReportMember[]>([]);
 const [status,setStatus]=useState("Reading archive on this browser…");
 const [selected,setSelected]=useState<number>();
 const [busy,setBusy]=useState(false);
 const changeBusy=(value:boolean)=>{setBusy(value);onSaving(value);};
 useEffect(()=>{
  let mounted=true;
  void readReportArchive(file).then((result)=>{
   if(mounted){setRows(result);setStatus(result.some(x=>x.kind)?"Choose a recognized report to preview. No records have been added.":"No recognized reports in this archive. Nothing was added.");}
  }).catch((e)=>{if(mounted)setStatus(e instanceof Error?e.message:"Couldn’t read this archive. Nothing was added.");});
  return()=>{mounted=false;};
 },[file]);
 const report=selected===undefined?undefined:rows[selected];
 return <View style={{gap:10}}>
  <Text accessibilityRole="header" style={{fontWeight:"800"}}>MyFitnessPal ZIP / CSV report archive</Text>
  <Text>Reads recognized report layouts, not every file an app may export. Each report is reviewed and saved separately. Individual foods, saved meals, recipes, steps and extra measurements aren’t reconstructed.</Text>
  <Text accessibilityLiveRegion="polite">{status}</Text>
  {rows.map((r,index)=><View key={r.name} style={{gap:3}}>
   <Text>{r.name} · {r.kind?labels[r.kind]:"Unrecognized, won’t be imported"}</Text>
   {r.omitted.length?<Text>Columns not imported: {r.omitted.join(", ")}</Text>:null}
   {r.kind?<Action label={`Review ${labels[r.kind].toLowerCase()}: ${r.name}`} disabled={busy} run={()=>setSelected(index)}/>:null}
  </View>)}
  {report?.kind==="meals"?<MealHistoryImport key={report.name} file={report.file} owner={owner} onSaving={changeBusy} onOwnerFoods={onOwnerFoods}/>:null}
  {report?.kind==="weight"?<WeightHistoryImport key={report.name} file={report.file} owner={owner} onSaving={changeBusy}/>:null}
  {report?.kind==="exercise"?<ExerciseReport key={report.name} file={report.file} owner={owner} onSaving={changeBusy}/>:null}
 </View>;
}
function ExerciseReport({file,owner,onSaving}:{file:File;owner?:string;onSaving:(busy:boolean)=>void}){
 const [format,setFormat]=useState<DateFormat>("");
 const [message,setMessage]=useState("");
 const [review,setReview]=useState<{all:ReportActivity[];ready:ReportActivity[];skipped:number}>();
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function action(run:()=>Promise<void>){
  if(lock.current)return;
  lock.current=true;setBusy(true);onSaving(true);setMessage("");
  try{await run();}
  catch(e){setMessage(e instanceof Error?e.message:"Couldn’t read this report.");}
  finally{lock.current=false;setBusy(false);onSaving(false);}
 }
 return <View style={{gap:8}}>
  <Text accessibilityRole="header">Exercise summary CSV</Text>
  <Text>Only named activities with an explicit duration are saved. Reports stay separately labeled so they aren’t treated as lifting sets, device totals or tracked steps.</Text>
  {createElement("select",{"aria-label":"Exercise CSV date format",value:format,disabled:busy,style:{minHeight:44,maxWidth:"100%"},
   onChange:(e:{currentTarget:HTMLSelectElement})=>{setFormat(e.currentTarget.value as DateFormat);setReview(undefined);setMessage("");}},
   [["","Choose date format"],["iso","YYYY-MM-DD"],["mdy","Month/day/year (M/D/YYYY)"],["dmy","Day/month/year (D/M/YYYY)"],["offset","ISO time with explicit offset"]].map(([value,label])=>createElement("option",{key:value,value},label)))}
  <Action label="Preview exercise summaries" disabled={!format||busy} run={()=>void action(async()=>{
   setReview(undefined);
   const {rows,skipped}=parseExerciseReport(await file.text(),format,localDay());
   setReview({all:rows,ready:await previewReportActivities(owner,rows),skipped});
  })}/>
  {review?<>
   <Text>{review.ready.length} exercises ready; {review.all.length-review.ready.length} already imported; {review.skipped} invalid or missing a dated activity and duration.</Text>
   {review.ready.slice(0,5).map((r)=><Text key={r.key}>{r.date} · {r.sport} · {Number((r.seconds/60).toFixed(3))} min</Text>)}
   <Action label={`Import ${review.ready.length} exercise summaries`} disabled={busy||!review.ready.length} run={()=>void action(async()=>{
    const count=await commitReportActivities(owner,review.all,review.ready);
    setReview(undefined);setMessage(`Imported ${count} exercise summaries on their original dates.`);
   })}/>
  </>:null}
  {message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
 </View>;
}
