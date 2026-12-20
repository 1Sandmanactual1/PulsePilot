import { useRef, useState } from "react";
import { Modal, Pressable, SafeAreaView, ScrollView, TextInput, View } from "react-native";
import { useGuestAppearance } from "./GuestAppearance";
import { GuestText as Text } from "./GuestFrame";
import { diaryMeals, isDiaryDay, mealLabel } from "../lib/diary-meals";
import { isCopyMealError, reviewMealCopy, type CopyMealReview, type CopyMealRow, type CopyMealSlot } from "../lib/copy-diary-meal";
import { labelGuestDay } from "../lib/guest-workout";

export function CopyDiaryMeal({target,today,rows,busy,error,onReview,onClose,onConfirm}:{
  target:CopyMealSlot;today:string;rows:CopyMealRow[];busy:boolean;error:string;
  onReview:()=>void;onClose:()=>void;onConfirm:(review:CopyMealReview,operation:string)=>Promise<boolean>;
}) {
  const {colors}=useGuestAppearance();
  const [sourceDate,setSourceDate]=useState("");
  const [sourceMeal,setSourceMeal]=useState(target.meal);
  const [review,setReview]=useState<CopyMealReview>();
  const [notice,setNotice]=useState("");
  const committing=useRef(false);
  const ready=isDiaryDay(sourceDate,today)&&sourceDate!==target.date;
  const dates=[...new Set(rows.flatMap(row=>row.date!==target.date&&isDiaryDay(row.date,today)&&
    !row.id.startsWith("meal-total:")&&row.meal?[row.date]:[]))].sort().reverse().slice(0,5);
  function close(){if(!busy&&!committing.current)onClose();}
  function preview() {
    onReview();setNotice("");setReview(undefined);
    try {setReview(reviewMealCopy(rows,{date:sourceDate,meal:sourceMeal},target,today));}
    catch(error) {setNotice(isCopyMealError(error)?error.message:"Could not preview this meal.");}
  }
  async function confirm() {
    if(!review||busy||committing.current)return;
    committing.current=true;
    try {
      const operation=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;
      if(!await onConfirm(review,operation))setReview(undefined);
    } finally {committing.current=false;}
  }
  const button=(label:string,action:()=>void,disabled=busy,selected?:boolean)=>
    <Pressable key={label} accessibilityRole="button" accessibilityState={{disabled,selected}} aria-pressed={selected}
      disabled={disabled} onPress={action} style={{minHeight:44,padding:9,justifyContent:"center",borderWidth:1,
        borderColor:colors.border,borderRadius:8,backgroundColor:selected?colors.text:colors.surfaceMuted,opacity:disabled ? .5 : 1}}>
      <Text style={{color:selected?colors.surface:colors.text,fontWeight:"700"}}>{label}</Text>
    </Pressable>;
  return <Modal visible animationType="none" onRequestClose={close}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.surface}}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12,padding:16,width:"100%",maxWidth:600,alignSelf:"center"}}>
        {button("Cancel meal copy",close)}
        <Text accessibilityRole="header" style={{fontSize:25,fontWeight:"800"}}>Copy meal from</Text>
        <Text>Copy into {mealLabel(target.meal)} on {labelGuestDay(target.date)}. Existing entries stay in place.</Text>
        <Text>Source date (YYYY-MM-DD)</Text>
        <TextInput accessibilityLabel="Source date" value={sourceDate} onChangeText={value=>{setSourceDate(value);setReview(undefined);setNotice("");}}
          editable={!busy} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted}
          style={{minHeight:44,borderWidth:1,borderColor:colors.border,borderRadius:8,paddingHorizontal:10,color:colors.text}}/>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          {dates.map(date=>button(date,()=>{setSourceDate(date);setReview(undefined);setNotice("");},busy,sourceDate===date))}
        </View>
        <Text>Source meal</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          {diaryMeals.map(({value,label})=>button("From "+label,()=>{setSourceMeal(value);setReview(undefined);setNotice("");},busy,sourceMeal===value))}
        </View>
        {button("Preview meal",preview,busy||!ready)}
        {notice||error?<Text accessibilityRole="alert" accessibilityLiveRegion="polite">{notice||error}</Text>:null}
        {review?<View style={{gap:8}}>
          <Text accessibilityRole="header" style={{fontSize:19,fontWeight:"800"}}>{review.entries.length} {review.entries.length===1?"food":"foods"} to copy</Text>
          {review.entries.map(row=><Text key={row.id}>{row.name} · {row.amounts.calories} kcal
            {row.portion?` · ${row.portion.amount} × ${row.portion.label}`:" · Serving size not recorded"}</Text>)}
          {button(busy?"Copying meal…":"Copy this meal",()=>void confirm())}
        </View>:null}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
