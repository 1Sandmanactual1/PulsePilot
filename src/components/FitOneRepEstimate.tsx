import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useGuestAppearance } from "@/components/GuestAppearance";

// Calculator only: Brzycki's 1RM estimate; retain precision until display.
const estimateOneRepMax=(weight:number,reps:number)=>reps===1?weight:weight*36/(37-reps);
const REP_MAX_COUNTS=Array.from({length:14},(_,i)=>i+2);

export function FitOneRepEstimate() {
  const {colors} = useGuestAppearance();
  const [open,setOpen] = useState(false);
  const [unit,setUnit] = useState<"lb"|"kg"|null>(null);
  const [weight,setWeight] = useState("");
  const [reps,setReps] = useState("");
  const reset = () => { setWeight(""); setReps(""); };
  const close = () => { reset();setUnit(null);setOpen(false); };
  const w = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(weight.trim()) ? Number(weight) : NaN;
  const r = /^\d+$/.test(reps.trim()) ? Number(reps) : NaN;
  const valid = w >= 0.1 && w <= 100000 && Number.isInteger(r) && r >= 1 && r <= 15;
  const oneRep = valid?estimateOneRepMax(w,r):null;
  const button = (label: string, action: () => void, selected?: boolean) =>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={selected===undefined?undefined:{selected}} onPress={action}
      style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,borderWidth:1,borderColor:colors.border,borderRadius:6}}>
      <Text style={{color:colors.text}}>{label}</Text>
    </Pressable>;
  const field = (label:string,value:string,onChangeText:(value:string)=>void,decimal=false) =>
    <View><Text style={{color:colors.text}}>{label}</Text><TextInput accessibilityLabel={label}
      value={value} onChangeText={onChangeText} keyboardType={decimal?"decimal-pad":"number-pad"} maxLength={12}
      style={{minHeight:44,borderWidth:1,borderColor:colors.border,paddingHorizontal:10,color:colors.text}}/></View>;
  return <>
    {button("1RM Calculator",()=>{reset();setUnit(null);setOpen(true);})}
    <Modal visible={open} transparent animationType="none" onRequestClose={close}>
      <View style={{flex:1,backgroundColor:"rgba(0,0,0,.55)",alignItems:"center",justifyContent:"center",padding:12}}>
        <View accessibilityViewIsModal style={{width:"100%",maxWidth:420,maxHeight:"90%",backgroundColor:colors.card,borderRadius:12}}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:10}}>
            <Text accessibilityRole="header" style={{color:colors.text,fontSize:20}}>1RM Calculator</Text>
            <Text style={{color:colors.text}}>Rough Brzycki estimates from one set. They become less reliable above 10 reps. These are not weight recommendations and nothing is saved.</Text>
            <View style={{flexDirection:"row",gap:8}}>
              {(["lb","kg"] as const).map(u=><View key={u}>{button(u,()=>{if(u!==unit){reset();setUnit(u);}},u===unit)}</View>)}
            </View>
            {unit && <>
              {field("Set weight ("+unit+")",weight,setWeight,true)}
              {field("Reps in set",reps,setReps)}
              <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {oneRep!==null ? "Estimated 1RM: "+oneRep.toFixed(1)+" "+unit
                  : "Enter a weight from 0.1 to 100,000 "+unit+" and 1–15 whole reps."}
              </Text>
              {oneRep!==null?<View style={{gap:6}}>
                <Text accessibilityRole="header" style={{color:colors.text}}>Estimated rep maxes</Text>
                {REP_MAX_COUNTS.map(count=><Text key={count} style={{color:colors.text}}>
                  {count+"RM: "+(oneRep*(37-count)/36).toFixed(1)+" "+unit}
                </Text>)}
              </View>:null}
            </>}
            {button("Close 1RM calculator",close)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
