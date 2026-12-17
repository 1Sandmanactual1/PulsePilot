export const graphModes={estimate:"Estimated 1RM",weight:"Max Weight",maxReps:"Max Reps",maxVolume:"Max Volume",weightForReps:"Max Weight for Reps",volume:"Workout Volume",reps:"Workout Reps",records:"Personal Records",maxDistance:"Max Distance",maxTime:"Max Time",speed:"Max Speed",pace:"Max Pace",distance:"Total Distance",time:"Total Time"} as const;
export type FitGraphMode=keyof typeof graphModes;

const accountScope=(scope:string)=>/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope);

export function defaultGraphKey(scope:string,exerciseId:string){
 if(scope!=="guest"&&!accountScope(scope))throw Error("Workout profile is unavailable.");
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

/** Different preference key; existing graph values are never read or migrated as notes. */
export function safeExerciseNoteKey(scope:string,exerciseId:string|undefined){
 const graphKey=safeDefaultGraphKey(scope,exerciseId);
 return graphKey?.replace("pulsepilot.default-graph.v1.","pulsepilot.exercise-note.v1.")??null;
}


// Legacy manual sessions have a stable exact ledger-name, not a catalog ID.
// Keep them separate even from the same displayed name in a newer workout.
export function safeLegacyManualExerciseNoteKey(scope:string,ledgerName:string|undefined){
 if(!accountScope(scope)||!ledgerName?.trim()||ledgerName.length>250)return null;
 return "pulsepilot.exercise-note.v1.legacy-manual:"+scope+":"+JSON.stringify(ledgerName);
}

export function trackExerciseNoteKey(scope:string,exerciseId?:string,legacyManualLedgerName?:string){
 return exerciseId?safeExerciseNoteKey(scope,exerciseId):safeLegacyManualExerciseNoteKey(scope,legacyManualLedgerName);
}

/** Only a proven exercise note identity in this same owner scope can carry a rest default. */
export function exerciseRestPreferenceKey(scope:string|null,noteKey:string|null|undefined){
 if(!scope||!noteKey||(scope!=="guest"&&!accountScope(scope)))return null;
 const prefix="pulsepilot.exercise-note.v1.";
 if(!noteKey.startsWith(prefix+scope+":")&&
   !(accountScope(scope)&&noteKey.startsWith(prefix+"legacy-manual:"+scope+":")))return null;
 return "pulsepilot.exercise-rest-seconds.v1."+noteKey.slice(prefix.length);
}
