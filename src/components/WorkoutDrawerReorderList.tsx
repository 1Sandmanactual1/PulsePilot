import {useEffect,useRef,useState} from "react";
import {Platform,ScrollView,StyleSheet,Text,View,type GestureResponderEvent} from "react-native";
import {FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {sameWorkoutOrder} from "@/lib/workout-drawer-order";

export type DrawerReorder={scope:string;commit:(scope:string,expected:readonly string[],next:readonly string[])=>Promise<boolean>};
type Item={id:string;name:string;sets:number};
type Box={x:number;y:number;width:number;height:number};
type Drag={scope:string;from:string;order:string[];finger:string;x:number;y:number;timer?:ReturnType<typeof setTimeout>;
 armed:boolean;boxes?:Map<string,Box>;viewport?:Box};
const includesPoint=(r:Box,x:number,y:number)=>x>=r.x&&x<=r.x+r.width&&y>=r.y&&y<=r.y+r.height;
const holdMs=420,slop=9;
function measureInWindow(node:View|null|undefined):Promise<Box|null>{
 return new Promise(resolve=>{
  if(!node){resolve(null);return;}
  node.measureInWindow((x,y,width,height)=>resolve(width>0&&height>0?{x,y,width,height}:null));
 });
}
export function WorkoutDrawerReorderList({items,current,disabled,reorder,onPick,onBusy}:{
 items:readonly Item[];current:string;disabled:boolean;reorder?:DrawerReorder;onPick:(id:string)=>void;onBusy:(busy:boolean)=>void;
}){
 const {colors}=useGuestAppearance();
 const [feedback,setFeedback]=useState<{from:string;to:string|null}|null>(null);
 const [status,setStatus]=useState("");
 const drag=useRef<Drag|null>(null),suppress=useRef(0),saving=useRef(false),alive=useRef(true);
 const list=useRef<View|null>(null),nodes=useRef(new Map<string,View>());
 const live=useRef({items,disabled,reorder,onBusy});
 live.current={items,disabled,reorder,onBusy};
 function valid(d:Drag){
  const now=live.current;
  return !now.disabled&&!saving.current&&now.reorder?.scope===d.scope&&sameWorkoutOrder(now.items.map(i=>i.id),d.order);
 }
 function cancel(){
  const d=drag.current;
  if(d?.timer)clearTimeout(d.timer);
  if(d?.armed)suppress.current=Date.now()+500;
  drag.current=null;
  if(alive.current)setFeedback(null);
 }
 useEffect(()=>{
  alive.current=true;
  return()=>{
   alive.current=false;
   if(drag.current?.timer)clearTimeout(drag.current.timer);
   drag.current=null;
  };
 },[]);
 useEffect(()=>{if(drag.current&&!valid(drag.current))cancel();},[reorder?.scope,disabled,items]);
 useEffect(()=>{
  // A web scroll starts normally before the hold. After arming, only this
  // drawer's one active drag consumes touchmove; the rest of the app is untouched.
  const node=list.current as unknown as HTMLElement|null;
  if(Platform.OS!=="web"||!node?.addEventListener)return;
  const protect=(event:TouchEvent)=>{const d=drag.current;if(d?.armed&&event.touches.length===1&&event.cancelable)event.preventDefault();};
  node.addEventListener("touchmove",protect,{passive:false});
  return()=>node.removeEventListener("touchmove",protect);
 },[]);
 function hit(d:Drag,x:number,y:number){
  if(!d.boxes||!d.viewport||!includesPoint(d.viewport,x,y))return null;
  return [...d.boxes].find(([,row])=>includesPoint(row,x,y))?.[0]??null;
 }
 function start(id:string,event:GestureResponderEvent){
  cancel();suppress.current=0;
  if(!reorder||disabled||saving.current||event.nativeEvent.touches.length!==1)return;
  const point=event.nativeEvent.touches[0];
  const d:Drag={scope:reorder.scope,from:id,order:items.map(i=>i.id),finger:point.identifier,x:point.pageX,y:point.pageY,armed:false};
  drag.current=d;
  d.timer=setTimeout(()=>{
   if(drag.current!==d||!valid(d)){cancel();return;}
   d.armed=true;suppress.current=Date.now()+500;setFeedback({from:id,to:id});
   void Promise.all([measureInWindow(list.current),Promise.all(d.order.map(async key=>[key,await measureInWindow(nodes.current.get(key))] as const))])
    .then(([viewport,rows])=>{
      if(drag.current!==d)return;
      if(!viewport||rows.some(([,box])=>!box)){cancel();return;}
      d.viewport=viewport;d.boxes=new Map(rows.flatMap(([key,box])=>box?[[key,box] as const]:[]));
    });
  },holdMs);
 }
 function move(event:GestureResponderEvent){
  const d=drag.current;
  if(!d)return;
  const point=event.nativeEvent.touches[0];
  if(event.nativeEvent.touches.length!==1||point?.identifier!==d.finger||!valid(d)){cancel();return;}
  if(!d.armed){
   if(Math.abs(point.pageX-d.x)>slop||Math.abs(point.pageY-d.y)>slop)cancel();
   return;
  }
  setFeedback({from:d.from,to:hit(d,point.pageX,point.pageY)});
 }
 function end(event:GestureResponderEvent){
  const d=drag.current;
  const point=event.nativeEvent.changedTouches[0];
  if(!d?.armed||!valid(d)||event.nativeEvent.touches.length!==0||point?.identifier!==d.finger){cancel();return;}
  const target=hit(d,point.pageX,point.pageY),commit=live.current.reorder?.commit;
  cancel();
  if(!target||target===d.from||!commit)return;
  const next=[...d.order],index=next.indexOf(target);
  next.splice(next.indexOf(d.from),1);next.splice(index,0,d.from);
  saving.current=true;live.current.onBusy(true);setStatus("Saving exercise order…");
  void Promise.resolve().then(()=>commit(d.scope,d.order,next)).then(ok=>{
   if(alive.current)setStatus(ok?"Exercise order saved.":"Workout changed. Close and reopen it to try again.");
  }).catch(()=>{if(alive.current)setStatus("Could not reorder. Your workout was not changed.");})
   .finally(()=>{saving.current=false;live.current.onBusy(false);});
 }
 return <>
  {reorder?<Text style={[s.hint,{color:colors.muted}]}>Hold and drag an exercise to reorder.</Text>:null}
  {status?<Text accessibilityLiveRegion="polite" style={[s.hint,{color:colors.text}]}>{status}</Text>:null}
  <View ref={list} collapsable={false} style={s.list} onTouchMove={move} onTouchEnd={end} onTouchCancel={cancel}
    onTouchStart={event=>{if(event.nativeEvent.touches.length!==1)cancel();}}>
   <ScrollView style={s.list} scrollEnabled={!feedback}>
    {items.map(item=>{
      const destination=feedback?.to===item.id&&feedback.from!==item.id;
      const below=feedback?items.findIndex(i=>i.id===feedback.from)<items.findIndex(i=>i.id===item.id):false;
      return <View key={item.id} ref={node=>{if(node)nodes.current.set(item.id,node);else nodes.current.delete(item.id);}}
       collapsable={false} onTouchStart={event=>start(item.id,event)} style={feedback?.from===item.id&&s.dragging}>
       <FitListRow name={`${item.name} · ${item.sets} ${item.sets===1?"set":"sets"}`} selected={current===item.id} disabled={disabled}
        onPress={()=>{if(!drag.current?.armed&&Date.now()>=suppress.current&&!saving.current)onPick(item.id);}}/>
       {destination?<View pointerEvents="none" style={[s.indicator,below?{bottom:0}:{top:0},{backgroundColor:colors.action}]}/>:null}
      </View>;
    })}
   </ScrollView>
  </View>
 </>;
}
const s=StyleSheet.create({list:{flex:1},hint:{paddingHorizontal:14,paddingBottom:8},dragging:{opacity:0.55},
 indicator:{position:"absolute",left:0,right:0,height:3}});
