import {workoutTimeSeconds,type WorkoutClock} from "./fit-workout-timer";

export type DurationPeriod="day"|"week"|"month";
export type DurationBucket={date:string;seconds:number;workouts:number};
export function summarizeWorkoutDurations(clock:WorkoutClock,period:DurationPeriod):DurationBucket[]{
 const buckets=new Map<string,DurationBucket>();
 for(const [day,time] of Object.entries(clock.entries)){
   let date=day;
   if(period==="month")date=day.slice(0,7)+"-01";
   if(period==="week"){
     const week=new Date(day+"T12:00:00Z");
     week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7);
     date=week.toISOString().slice(0,10);
   }
   const entry=buckets.get(date)??{date,seconds:0,workouts:0};
   entry.seconds+=workoutTimeSeconds(time);entry.workouts++;
   buckets.set(date,entry);
 }
 return [...buckets.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
