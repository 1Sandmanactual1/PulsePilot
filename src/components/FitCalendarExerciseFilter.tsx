import {labelGuestDay} from "@/lib/guest-workout";
import {useMemo,useState} from "react";
import {KeyboardAvoidingView,Modal,Platform,ScrollView,Text,TextInput,View} from "react-native";
import {FitCommand,FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {exactCalendarChoiceSearch,parseCalendarExerciseFilter,type CalendarExerciseChoice,type CalendarExerciseFilter} from "@/lib/fit-calendar-exercise-filter";

export const exactExerciseFilterCoverage="Exact filtering uses only exercises with a verified identity. Some older or imported sets aren’t included; use name search for those.";

export function FitCalendarExerciseFilter({choices,applied,onApply,onClose}:{
 choices:readonly CalendarExerciseChoice[];applied:CalendarExerciseFilter|null;onApply:(filter:CalendarExerciseFilter|null)=>void;onClose:()=>void;
}){
 const {colors}=useGuestAppearance();
 const [identity,setIdentity]=useState(applied?.identity??"");
 const [weight,setWeight]=useState(applied?.minWeight!==undefined?String(applied.minWeight.amount):"");
 const [unit,setUnit]=useState<"lb"|"kg">(applied?.minWeight?.unit??"lb");
 const [reps,setReps]=useState(applied?.minReps!==undefined?String(applied.minReps):"");
 const [picking,setPicking]=useState(!applied);
 const [query,setQuery]=useState("");
 const labels=useMemo(()=>{
  const labels=new Map<string,string>(),groups=new Map<string,CalendarExerciseChoice[]>();
  for(const choice of choices){
   const base=choice.name+" · "+choice.category;
   groups.set(base,[...(groups.get(base)??[]),choice]);
  }
  for(const [base,group] of groups){
   if(group.length===1){labels.set(group[0].identity,base);continue;}
   const sameDateCounts=new Map<string,number>(),seen=new Map<string,number>();
   for(const choice of group)sameDateCounts.set(choice.lastDate,(sameDateCounts.get(choice.lastDate)??0)+1);
   for(const choice of group){
    const ordinal=(seen.get(choice.lastDate)??0)+1;
    seen.set(choice.lastDate,ordinal);
    const suffix=(sameDateCounts.get(choice.lastDate)??0)>1?` · Record ${ordinal}`:"";
    labels.set(choice.identity,`${base} · Last seen ${labelGuestDay(choice.lastDate)}${suffix}`);
   }
  }
  return labels;
 },[choices]);
 const selected=choices.find(option=>option.identity===identity);
 const found=choices.filter(option=>exactCalendarChoiceSearch(option,query));
 const filter=parseCalendarExerciseFilter(selected,weight,unit,reps);
 const border={padding:10,minHeight:44,color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6};
 return <Modal visible transparent animationType="none" onRequestClose={onClose}>
  <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"#0009"}}>
   <View accessibilityViewIsModal style={{padding:12,gap:8,borderRadius:10,width:"100%",maxWidth:480,maxHeight:"85%",backgroundColor:colors.card}}>
    <Text accessibilityRole="header" style={{fontWeight:"800",fontSize:20,color:colors.text}}>Exercise Filter</Text>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8,paddingBottom:6}}>
     <Text style={{color:colors.muted}}>{exactExerciseFilterCoverage}</Text>
     <FitListRow name={selected?labels.get(selected.identity)??selected.name:"Choose an exercise"} onPress={()=>setPicking(value=>!value)}
       sub={selected?"Change selected exercise":undefined}/>
     {picking?<><TextInput accessibilityLabel="Find a verified exercise" value={query} onChangeText={setQuery}
       placeholder="Exercise name or category" placeholderTextColor={colors.muted} style={border}/>
       {!found.length?<Text style={{color:colors.muted}}>{choices.length?"No verified exercise matches that search.":"No verified completed exercises are available."}</Text>:null}
       {found.slice(0,(!query.trim()?25:50)).map(choice=><FitListRow key={choice.identity} name={labels.get(choice.identity)??choice.name}
        selected={choice.identity===identity} onPress={()=>{
         if(choice.identity!==identity){setWeight("");setReps("");}
         setIdentity(choice.identity);setPicking(false);
        }}/>)}
       {found.length>(!query.trim()?25:50)?<Text style={{color:colors.muted}}>Refine your search to see more exercises.</Text>:null}
     </>:null}
     {selected?.strength&&!picking?<><Text style={{color:colors.text,fontWeight:"700"}}>Minimum weight (optional)</Text>
       <TextInput accessibilityLabel="Minimum weight" keyboardType="decimal-pad" value={weight} onChangeText={setWeight}
        placeholder="Any weight" placeholderTextColor={colors.muted} maxLength={20} style={border}/>
       <View style={{flexDirection:"row",gap:8}}>
        <FitListRow name="Pounds (lb)" selected={unit==="lb"} onPress={()=>setUnit("lb")}/>
        <FitListRow name="Kilograms (kg)" selected={unit==="kg"} onPress={()=>setUnit("kg")}/>
       </View>
       <Text style={{color:colors.text,fontWeight:"700"}}>Minimum reps (optional)</Text>
       <TextInput accessibilityLabel="Minimum reps" keyboardType="number-pad" value={reps} onChangeText={setReps}
        placeholder="Any reps" placeholderTextColor={colors.muted} maxLength={6} style={border}/>
       {weight.trim()&&reps.trim()?<Text style={{color:colors.muted}}>One completed set must meet both minimums.</Text>:null}
       {!filter?<Text accessibilityRole="alert" style={{color:colors.text}}>Enter a weight from 0 to 100,000 and whole reps from 1 to 100,000, or leave a field blank.</Text>:null}
     </>:null}
    </ScrollView>
    <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"flex-end",gap:8}}>
      <FitCommand command={{label:"Reset",action:()=>onApply(null)}}/>
      <FitCommand command={{label:"Cancel",action:onClose}}/>
      <FitCommand command={{label:"Save",disabled:!filter||picking,action:()=>{if(filter&&!picking)onApply(filter);}}}/>
    </View>
   </View>
  </KeyboardAvoidingView>
 </Modal>;
}
