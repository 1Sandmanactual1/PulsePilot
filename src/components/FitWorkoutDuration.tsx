import {useEffect,useMemo,useState} from "react";
import {Text,View} from "react-native";
import {FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {appStorage} from "@/lib/storage";
import {summarizeWorkoutDurations,type DurationPeriod} from "@/lib/fit-workout-duration";
import {formatWorkoutTime,readWorkoutClock,workoutClockKey,type WorkoutClock} from "@/lib/fit-workout-timer";

const options={day:"Individual Workouts",week:"Weekly Totals",month:"Monthly Totals"} as const;
export function FitWorkoutDuration({scope,openDay}:{scope:string;openDay:(day:string)=>void}){
 const {colors}=useGuestAppearance();
 const [period,setPeriod]=useState<DurationPeriod>("day");
 const [book,setBook]=useState<WorkoutClock|null>(null),[failed,setFailed]=useState(false);
 const [limit,setLimit]=useState(40);
 useEffect(()=>{
   let current=true;
   void Promise.resolve().then(()=>appStorage.getItem(workoutClockKey(scope))).then(readWorkoutClock).then(clock=>{
     if(current)setBook(clock);
   }).catch(()=>{if(current)setFailed(true);});
   return ()=>{current=false;};
 },[scope]);
 const dates=useMemo(()=>book?summarizeWorkoutDurations(book,period):[],[book,period]);
 const max=Math.max(1,...dates.map(row=>row.seconds));
 const formatter=new Intl.DateTimeFormat(undefined,{timeZone:"UTC",month:period==="month"?"long":"short",day:period==="month"?undefined:"numeric",year:"numeric"});
 return <View style={{gap:10}}>
   <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{(Object.keys(options) as DurationPeriod[]).map(p=>
     <FitListRow key={p} name={options[p]} selected={p===period} onPress={()=>{setPeriod(p);setLimit(40);}}/>)}</View>
   <Text style={{color:colors.muted}}>Uses saved workout start and end times, not exercise or imported activity times. Weeks start Monday.</Text>
   {failed?<Text accessibilityRole="alert" style={{color:colors.text}}>Saved workout durations could not be read.</Text>:
    !book?<Text style={{color:colors.muted}}>Loading saved workout durations…</Text>:
    !dates.length?<Text style={{color:colors.muted}}>No saved workout durations yet. Use Time Workout to record one.</Text>:null}
   {dates.slice(0,limit).map(row=>{
     const label=(period==="week"?"Week of ":"")+formatter.format(new Date(row.date+"T12:00:00Z"));
     const sub=formatWorkoutTime(row.seconds)+(period==="day"?"":` · ${row.workouts} timed workout${row.workouts===1?"":"s"}`);
     return <View key={row.date} style={{gap:3}}>
       {period==="day"?<FitListRow name={label} sub={sub} onPress={()=>openDay(row.date)}/>:
         <Text style={{color:colors.text}}>{label}: {sub}</Text>}
       <View accessible={false} style={{height:8,borderRadius:4,backgroundColor:colors.border,overflow:"hidden"}}>
         <View style={{height:8,width:`${100*row.seconds/max}%`,backgroundColor:colors.action}}/>
       </View>
     </View>;
   })}
   {dates.length>limit?<FitListRow name="Show more workout durations" onPress={()=>setLimit(n=>n+40)}/>:null}
 </View>;
}
