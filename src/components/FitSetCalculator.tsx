import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useGuestAppearance } from "@/components/GuestAppearance";

import type { FitSelectableMax } from "@/lib/fit-select-max";

type Unit = "lb"|"kg";
type Rounding = "none"|"2.5"|"5"|"10"|"custom";
const SCALE = 100000000;
function milli(raw: string, max: number) {
  const value = /^(\d{1,6})(?:\.(\d{1,3}))?$/.exec(raw.trim());
  if(!value)return null;
  const n = Number(value[1])*1000+Number((value[2]??"").padEnd(3,"0"));
  return n>0&&n<=max*1000?n:null;
}
function formatScaled(n:number) {
  const fraction=String(n%SCALE).padStart(8,"0").replace(/0+$/,"");
  return String(Math.floor(n/SCALE))+(fraction?"."+fraction:"");
}

export function FitSetCalculator({records=[]}:{records?:readonly FitSelectableMax[]}) {
  const {colors}=useGuestAppearance();
  const [open,setOpen]=useState(false);
  const [selecting,setSelecting]=useState(false);
  const [unit,setUnit]=useState<Unit|null>(null);
  const [base,setBase]=useState("");
  const [percent,setPercent]=useState("");
  const [round,setRound]=useState<Rounding>("none");
  const [custom,setCustom]=useState("");
  const reset=()=>{setBase("");setPercent("");setRound("none");setCustom("");};
  const close=()=>{setSelecting(false);reset();setUnit(null);setOpen(false);};
  const chooseMax=(record:FitSelectableMax)=>{
    if (unit!==record.unit) {setRound("none");setCustom("");}
    setUnit(record.unit);setBase(String(record.weight));setSelecting(false);
  };
  const b=milli(base,100000),p=milli(percent,1000);
  const exact=b!==null&&p!==null?b*p:null;
  const step=round==="none"?null:milli(round==="custom"?custom:round,100000);
  const increment=step===null?null:step*100000;
  // Exact integer remainder; half an increment rounds upward.
  const rounded=exact===null||increment===null?null:
    exact-exact%increment+(2*(exact%increment)>=increment?increment:0);
  const button=(label:string,action:()=>void,selected?:boolean)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={selected===undefined?undefined:{selected}} onPress={action}
      style={{minHeight:44,justifyContent:"center",paddingHorizontal:9,borderWidth:1,borderColor:colors.border,borderRadius:6}}>
      <Text style={{color:colors.text}}>{label}</Text>
    </Pressable>;
  const field=(label:string,value:string,onChangeText:(v:string)=>void)=>
    <View><Text style={{color:colors.text}}>{label}</Text><TextInput accessibilityLabel={label}
      value={value} onChangeText={onChangeText} keyboardType="decimal-pad" maxLength={12}
      style={{minHeight:44,borderWidth:1,borderColor:colors.border,paddingHorizontal:10,color:colors.text}}/></View>;
  return <>
    {button("Set Calculator",()=>{reset();setUnit(null);setOpen(true);})}
    <Modal visible={open} transparent animationType="none" onRequestClose={selecting?()=>setSelecting(false):close}>
      <View style={{flex:1,backgroundColor:"rgba(0,0,0,.55)",alignItems:"center",justifyContent:"center",padding:12}}>
        <View accessibilityViewIsModal style={{width:"100%",maxWidth:420,maxHeight:"90%",backgroundColor:colors.card,borderRadius:12}}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:10}}>
            <Text accessibilityRole="header" style={{color:colors.text,fontSize:20}}>Set Calculator</Text>
            {selecting?<View style={{gap:8}}>
              {button("Back to Set Calculator",()=>setSelecting(false))}
              <Text accessibilityRole="header" style={{color:colors.text}}>Select Max</Text>
              <Text style={{color:colors.text}}>Completed records for this exercise through the workout date.</Text>
              {!records.length?<Text style={{color:colors.text}}>No completed rep maxes available. Enter a base weight manually.</Text>:null}
              {records.map(record=><View key={record.unit+":"+record.reps}>{button(
                `${record.reps}RM: ${record.weight} ${record.unit} · ${record.date}`,()=>chooseMax(record))}</View>)}
              {button("Cancel Select Max",()=>setSelecting(false))}
            </View>:<>
            {button("Select Max",()=>setSelecting(true))}
            <Text style={{color:colors.text}}>Calculate a percentage of a base weight. Nothing is added to your workout.</Text>
            <View style={{flexDirection:"row",gap:8}}>
              {(["lb","kg"] as const).map(u=><View key={u}>{button(u,()=>{if(u!==unit){reset();setUnit(u);}},u===unit)}</View>)}
            </View>
            {unit&&<>
              {field("Base weight ("+unit+")",base,setBase)}
              {field("Percentage",percent,setPercent)}
              <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
                {["50","60","65","70","75","80","85","90","95","100"].map(v=><View key={v}>{button(v+"%",()=>setPercent(v),percent===v)}</View>)}
              </View>
              <Text style={{color:colors.text}}>Round to closest ({unit}). Exactly halfway rounds up.</Text>
              <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
                {(["none","2.5","5","10","custom"] as const).map(v=><View key={v}>{button(v==="none"?"No rounding":v==="custom"?"Custom increment":v+" "+unit,()=>{setRound(v);setCustom("");},round===v)}</View>)}
              </View>
              {round==="custom"?field("Rounding increment ("+unit+")",custom,setCustom):null}
              <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {exact===null?"Enter a positive base weight (up to 100,000) and percentage (up to 1,000%), using up to three decimal places."
                  :"Calculated weight: "+formatScaled(exact)+" "+unit}
              </Text>
              {exact!==null&&round!=="none"?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {rounded===null?"Enter a positive rounding increment (up to 100,000), using up to three decimal places."
                  :"Rounded weight: "+formatScaled(rounded)+" "+unit}
              </Text>:null}
            </>}
            {button("Close Set Calculator",close)}
            </>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
