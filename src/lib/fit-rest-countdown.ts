export function validRestSeconds(value:string|null):number|null {
 if(value===null || !/^\d{1,4}$/.test(value))return null;
 const seconds=Number(value);
 return seconds>=1 && seconds<=3600 ? seconds : null;
}

export type RestCountdown = Readonly<{seconds:number; endsAt:number}>;

export function remainingRestSeconds(countdown:RestCountdown,now:number){
 return Math.max(0,Math.min(countdown.seconds,Math.ceil((countdown.endsAt-now)/1000)));
}

// Device-page lifetime only. No storage ownership, backend, or native notifications.
export function createRestCountdownState(){
 const entries=new Map<string,RestCountdown>(), listeners=new Set<()=>void>();
 const notify=()=>listeners.forEach(listener=>listener());
 return {
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  read(scope:string|null){return scope ? entries.get(scope)??null : null;},
  start(scope:string|null,seconds:number,now:number){
   if(!scope || entries.has(scope) || !Number.isInteger(seconds) || seconds<1 || seconds>3600 || !Number.isFinite(now))return false;
   entries.set(scope,Object.freeze({seconds,endsAt:now+seconds*1000}));
   notify();return true;
  },
  reset(scope:string|null,expected:RestCountdown){
   if(!scope || entries.get(scope)!==expected)return false;
   entries.delete(scope);notify();return true;
  },
 };
}
export const pageRestCountdown = createRestCountdownState();
