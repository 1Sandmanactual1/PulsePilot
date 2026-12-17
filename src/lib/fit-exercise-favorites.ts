export const FAVORITES_CATEGORY="Favorites";
export function exerciseFavoritesKey(scope:string){
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))return null;
 return "pulsepilot.training-exercise-favorites.v1."+scope;
}
export function readExerciseFavorites(raw:string|null,eligible:ReadonlySet<string>):Set<string>{
 if(!raw||raw.length>131072)return new Set();
 try {
  const entries:unknown=JSON.parse(raw);
  return new Set(Array.isArray(entries)?entries.filter((x):x is string=>typeof x==="string"&&eligible.has(x)):[]);
 }catch{return new Set();}
}
