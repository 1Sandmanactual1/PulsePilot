export const graphModes={estimate:"Estimated 1RM",weight:"Max Weight",maxReps:"Max Reps",maxVolume:"Max Volume",weightForReps:"Max Weight for Reps",volume:"Workout Volume",reps:"Workout Reps",records:"Personal Records",maxDistance:"Max Distance",maxTime:"Max Time",speed:"Max Speed",pace:"Max Pace",distance:"Total Distance",time:"Total Time"} as const;
export type FitGraphMode=keyof typeof graphModes;

export function defaultGraphKey(scope:string,exerciseId:string){
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))throw Error("Workout profile is unavailable.");
 if(!/^[\w-]{1,120}$/.test(exerciseId))throw Error("A stable exercise is required.");
 return "pulsepilot.default-graph.v1."+scope+":"+exerciseId;
}
export function safeDefaultGraphKey(scope:string,exerciseId:string|undefined){
 if(!exerciseId)return null;
 try{return defaultGraphKey(scope,exerciseId);}catch{return null;}
}

export function readDefaultGraph(raw:string|null):FitGraphMode|null{
 if(raw===null||raw==="automatic")return null;
 if(Object.hasOwn(graphModes,raw))return raw as FitGraphMode;
 throw Error("The saved default graph could not be read.");
}
