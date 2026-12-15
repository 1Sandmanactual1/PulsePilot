export type RoutineRowBounds={id:string;top:number;height:number};
export function routineDropTarget(bounds:readonly RoutineRowBounds[],y:number,dayHasMoved:boolean){
 if(!dayHasMoved||!Number.isFinite(y))return null;
 return bounds.find(row=>Number.isFinite(row.top)&&row.height>0&&y>=row.top&&y<row.top+row.height)?.id??null;
}

export function moveRoutineExercise<T extends {id:string}>(items:readonly T[],fromId:string,targetId:string):T[]|null{
 const from=items.findIndex(row=>row.id===fromId),to=items.findIndex(row=>row.id===targetId);
 if(from<0||to<0||from===to)return null;
 const next=[...items];const [row]=next.splice(from,1);next.splice(to,0,row);return next;
}
