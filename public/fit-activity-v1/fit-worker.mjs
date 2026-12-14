import {decodeCompletedFit} from "./fit-decode.mjs";
self.onmessage=({data})=>{
 try{self.postMessage({ok:true,rows:decodeCompletedFit(data?.buffer)});}
 catch(e){self.postMessage({ok:false,message:e instanceof Error?e.message:"FIT activity could not be read."});}
};
