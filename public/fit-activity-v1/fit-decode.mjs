import {readFitMessages,readFitUnsignedField} from "./vendor/raw-message-reader.js";
import {checkStandaloneHeader,MAX_FIT_BYTES,summarizeFitActivity} from "./activity-summary.mjs";
const activityNames={0:"General",1:"Running",2:"Cycling",5:"Swimming",11:"Walking",17:"Hiking",10:"Training",20:"Flying"};
const event=(v)=>v===undefined?undefined:v===8?"session":v===26?"activity":"other";
const state=(v)=>v===undefined?undefined:v===1||v===4?"stop":"other";
const value=(m,n,w)=>{
 const fields=m.fields.filter(f=>f.fieldNumber===n);
 if(fields.length>1)throw Error("FIT summary contains conflicting duplicate fields.");
 return readFitUnsignedField(fields[0],w===1?0:w===2?4:6,w,m.littleEndian);
};
export function decodeCompletedFit(buffer,now=Date.now()){
 checkStandaloneHeader(buffer);
 let parsed;
 try {parsed=readFitMessages(buffer,{messageNumbers:[0,18,34],maxInputBytes:MAX_FIT_BYTES});}
 catch(e){throw Error(e?.code==="invalid_crc"?"FIT checksum verification failed. No content was imported.":"FIT structure could not be read as one complete activity file.");}
 const fileIdMesgs=[],sessionMesgs=[],activityMesgs=[];
 // Only these registered global messages and their envelope/summary fields survive.
 for(const m of parsed.messages){
  if(m.globalMessageNumber===0)fileIdMesgs.push({type:value(m,0,1)===4?"activity":"other"});
  if(m.globalMessageNumber===18){
   const sportNum=value(m,5,1),duration=value(m,8,4),distance=value(m,9,4);
   sessionMesgs.push({sport:sportNum===undefined?undefined:(activityNames[sportNum]??"SportCode"+sportNum).replace(" ",""),
    startTime:value(m,2,4),timestamp:value(m,253,4)??m.timestamp,totalTimerTime:duration===undefined?undefined:duration/1000,
    totalDistance:distance===undefined?undefined:distance/100,event:event(value(m,0,1)),eventType:state(value(m,1,1))});
  }
  if(m.globalMessageNumber===34){
   const rawDuration=value(m,0,4),type=value(m,2,1);
   activityMesgs.push({timestamp:value(m,253,4)??m.timestamp,localTimestamp:value(m,5,4),
    numSessions:value(m,1,2),totalTimerTime:rawDuration===undefined?undefined:rawDuration/1000,
    type:type===undefined?undefined:type===0?"manual":type===1?"autoMultiSport":"other",event:event(value(m,3,1)),eventType:state(value(m,4,1))});
  }
 }
 return summarizeFitActivity({fileIdMesgs,sessionMesgs,activityMesgs},now);
}
