import sqlite3InitModule from "./vendor/index.mjs";
import {openReadOnly,readWorkoutHistory} from "./native-fitnotes.mjs";
self.onmessage=async({data})=>{
 let db;
 try{
  if(!(data?.bytes instanceof ArrayBuffer))throw Error("A local backup file is required.");
  const sqlite=await sqlite3InitModule();
  const bytes=new Uint8Array(data.bytes);
  db=openReadOnly(sqlite,bytes);
  const result=readWorkoutHistory(db);
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  self.postMessage({ok:true,result,fingerprint:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")});
 }catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:"Backup could not be read."});}
 finally{db?.close();}
};
