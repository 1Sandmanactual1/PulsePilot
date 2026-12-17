import type {BrowseSet} from "./workout-browse";

type Day={date:string;exercise:{items:readonly BrowseSet[]}};

/** Only applied to a proof-backed manual exercise's verified series. */
export function workoutStatDates(days:readonly Day[]){
 return days.filter(day=>day.exercise.items.some(row=>row.date===day.date&&row.completed===true&&!row.summaryOnly)).map(day=>day.date);
}

export function statsOnWorkoutDate<T extends Day>(days:readonly T[],date:string|null,available:readonly string[]):T[]{
 return date&&available.includes(date)?days.filter(day=>day.date===date):[];
}
