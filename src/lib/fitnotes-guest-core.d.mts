export type ImportedSet = {date:string;exercise:string;category:string;weight:number;unit:"lb"|"kg";reps:number;notes:string};
export type Batch = {rows:ImportedSet[];fingerprint:string};
export function parseFitNotes(text:string):Promise<Batch>;
export function readCsvGrid(text:string):string[][];
export function fingerprintWorkoutRows(rows:ImportedSet[]):Promise<Batch>;
