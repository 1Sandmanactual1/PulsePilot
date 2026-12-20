import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { GuestText as Text } from "./GuestFrame";
import { useGuestAppearance } from "./GuestAppearance";
import { nutrientFields, parseFoodFields, type FoodNumbers, type FoodStrings } from "../lib/guest-food";

export function DiaryTotalsEditor({name,destination,amounts,busy,onCancel,onSave}:{
  name:string;destination:string;amounts:FoodNumbers;busy:boolean;onCancel:()=>void;onSave:(values:FoodStrings)=>void;
}) {
  const {colors}=useGuestAppearance();
  const [values,setValues]=useState<FoodStrings>(()=>Object.fromEntries(nutrientFields.map(({key})=>[
    key,typeof amounts[key]==="number"&&Number.isFinite(amounts[key])?String(amounts[key]):""
  ])) as FoodStrings);
  const valid=Boolean(parseFoodFields(values));
  const control={minHeight:44,padding:10,borderRadius:8,borderColor:colors.border,borderWidth:1};
  return <View style={{gap:8,borderColor:colors.border,borderWidth:1,borderRadius:8,padding:10}}>
    <Text accessibilityRole="header" style={{fontWeight:"700"}}>Edit food totals</Text>
    <Text>{name} · {destination}</Text>
    <Text>Serving size wasn’t recorded. Only the logged amounts will change.</Text>
    {nutrientFields.map(({key,label,unit})=><View key={key} style={{gap:3}}>
      <Text>{label} ({unit})</Text>
      <TextInput accessibilityLabel={`Edited ${label.toLowerCase()} (${unit})`}
        value={values[key]} onChangeText={value=>setValues(current=>({...current,[key]:value}))}
        editable={!busy} keyboardType="decimal-pad" maxLength={12}
        style={{...control,color:colors.text,backgroundColor:colors.surfaceMuted}}/>
    </View>)}
    {!valid?<Text accessibilityLiveRegion="polite">Enter all four amounts, with up to three decimal places. Blank is not zero.</Text>:null}
    <View style={{gap:8,flexDirection:"row",flexWrap:"wrap"}}>
      <Pressable accessibilityRole="button" disabled={busy||!valid} accessibilityState={{disabled:busy||!valid}}
        onPress={()=>onSave(values)} style={[control,{opacity:busy || !valid ? .45 : 1}]}>
        <Text>{busy?"Saving…":"Save food totals"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={control}>
        <Text>Cancel totals edit</Text>
      </Pressable>
    </View>
  </View>;
}
