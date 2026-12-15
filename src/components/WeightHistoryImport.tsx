import { createElement, useCallback, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { GuestText as Text } from "./GuestFrame";
import { commitWeightImport, loadImportedWeights, parseWeightsCsv, previewWeightImport, type ImportedWeight, type WeightUnit } from "@/lib/weight-history-import";
import type { DateFormat } from "@/lib/mapped-strength-csv";
import { labelGuestDay, localDay } from "@/lib/guest-workout";

export function ImportedWeightHistory({ owner }: {owner?: string}) {
  const [rows,setRows] = useState<ImportedWeight[]>([]);
  const [failed,setFailed] = useState(false);
  const [limit,setLimit] = useState(10);
  useFocusEffect(useCallback(() => {
    let active = true;
    void loadImportedWeights(owner).then((next) => {if(active){setRows(next);setFailed(false);}})
      .catch(() => {if(active){setRows([]);setFailed(true);}});
    return () => {active = false;};
  },[owner]));
  if (failed) return <Text>Your imported weight history couldn’t be read.</Text>;
  if (!rows.length) return null;
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={{fontWeight:"800",fontSize:18}}>Imported weight history</Text>
    {rows.slice(0,limit).map((row) => <Text key={row.date+":"+row.pounds}>{labelGuestDay(row.date)} · {row.value} {row.unit}</Text>)}
    {limit<rows.length ? <Pressable accessibilityRole="button" onPress={() => setLimit(limit+10)} style={{minHeight:44,padding:10}}><Text>Show more weigh-ins</Text></Pressable> : null}
  </View>;
}

export function WeightHistoryImport({ file, owner, onSaving }: {file:File;owner?:string;onSaving:(busy:boolean)=>void}) {
  const [format,setFormat] = useState<DateFormat>("");
  const [unit,setUnit] = useState<""|WeightUnit>("");
  const [rows,setRows] = useState<{all:ImportedWeight[];add:ImportedWeight[]}>();
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const pending = useRef(false);
  async function run(work:()=>Promise<void>) {
    if(pending.current)return;
    pending.current=true;setBusy(true);onSaving(true);setNotice("");
    try{await work();}
    catch(error){setNotice(error instanceof Error?error.message:"Could not import weight history.");}
    finally{pending.current=false;setBusy(false);onSaving(false);}
  }
  function choices(label:string,value:string,options:string[][],choose:(raw:string)=>void) {
    return createElement("select",{"aria-label":label,disabled:busy,value,style:{minHeight:44,maxWidth:"100%"},
      onChange:(event:{currentTarget:HTMLSelectElement})=>{choose(event.currentTarget.value);setRows(undefined);setNotice("");}},
      options.map(([value,title])=>createElement("option",{key:value,value},title)));
  }
  function button(name:string,action:()=>void,disabled=false){
    return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
      onPress={action} style={{minHeight:44,padding:10,opacity:disabled?0.55:1}}><Text>{name}</Text></Pressable>;
  }
  return <View style={{gap:8}}>
    <Text accessibilityRole="header">Weight history CSV</Text>
    <Text>Choose a file with Date and Weight columns. Weigh-ins retain their dates and units in Progress. This doesn’t change your current profile weight, nutrition goals, or any other measurements.</Text>
    {choices("Weight CSV date format",format,[["","Choose date format"],["iso","YYYY-MM-DD"],["mdy","Month/day/year (M/D/YYYY)"],["dmy","Day/month/year (D/M/YYYY)"],["offset","ISO time with UTC or explicit offset"]],(v)=>setFormat(v as DateFormat))}
    {choices("Weight CSV unit",unit,[["","Choose weight unit"],["lb","Pounds (lb)"],["kg","Kilograms (kg)"]],(v)=>setUnit(v as ""|WeightUnit))}
    {button("Preview weight history",()=>void run(async ()=>{
      if(!unit || !format)return;
      setRows(undefined);
      const input=parseWeightsCsv(await file.text(),format,unit,localDay());
      setRows({all:input,add:await previewWeightImport(owner,input)});
    }),busy||!unit||!format)}
    {rows ? <>
      <Text>{rows.add.length} weigh-ins ready to add; {rows.all.length-rows.add.length} duplicates skipped.</Text>
      {rows.add.slice(0,5).map((row)=><Text key={row.date+":"+row.pounds}>{row.date} · {row.value} {row.unit}</Text>)}
      {button(`Import ${rows.add.length} weigh-ins`,()=>void run(async ()=>{
        setNotice(`Imported ${await commitWeightImport(owner,rows.all,rows.add)} weigh-ins on their original dates.`);setRows(undefined);
      }),busy||!rows.add.length)}
    </>:null}
    {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
  </View>;
}
