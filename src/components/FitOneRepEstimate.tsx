import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useGuestAppearance } from "@/components/GuestAppearance";

// Preserve the existing Workout Tools equation and rounding for valid inputs.
export function estimateWorkoutOneRepMax(weight: number, reps: number) {
  if (!weight || !reps) return 0;
  return Number((weight * (1 + reps / 30)).toFixed(1));
}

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
            <Text style={{color:colors.text}}>Estimate your one-rep maximum from one set. This is an estimate, not a weight recommendation. Nothing is saved.</Text>
            <View style={{flexDirection:"row",gap:8}}>
              {(["lb","kg"] as const).map(u=><View key={u}>{button(u,()=>{if(u!==unit){reset();setUnit(u);}},u===unit)}</View>)}
            </View>
            {unit && <>
              {field("Set weight ("+unit+")",weight,setWeight,true)}
              {field("Reps in set",reps,setReps)}
              <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>
                {valid ? "Estimated 1RM: "+estimateWorkoutOneRepMax(w,r).toFixed(1)+" "+unit
                  : "Enter a weight from 0.1 to 100,000 "+unit+" and 1–15 whole reps."}
              </Text>
            </>}
            {button("Close 1RM calculator",close)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
