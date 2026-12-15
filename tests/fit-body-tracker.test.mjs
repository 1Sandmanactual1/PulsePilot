import assert from "node:assert/strict";
import {test} from "node:test";
import {bodySeries,changeBodyBook,fitBodyStorageKey,readBodyBook} from "../src/lib/fit-body-tracker.ts";
test("only two measurements start enabled; hiding retains history and older units",async()=>{
 const storage=new Map();
 const io={getItem:async k=>storage.get(k)??null,setItem:async(k,v)=>storage.set(k,v)};
 const book=readBodyBook(null);
 assert.deepEqual(book.definitions.filter(d=>d.enabled).map(d=>d.name),["Body Weight","Body Fat"]);
 const next=await changeBodyBook(io,"guest",b=>({...b,entries:[
   {id:"old",measurement:"weight",day:"2026-12-04",time:"08:00",value:200,unit:"lb"},
   {id:"new",measurement:"weight",day:"2026-12-06",time:"08:00",value:90,unit:"kg"}],
   definitions:b.definitions.map(d=>d.id==="weight"?{...d,enabled:false,unit:"kg",goal:{type:"decrease"}}:d)}));
 const shown=bodySeries(next,next.definitions[0]);
 assert.equal(shown[0].value,90.718474);
 assert.equal(shown[1].progress,true);
 assert.equal(shown[0].entry.unit,"lb");
 assert.equal(next.definitions[0].enabled,false);
 assert.equal(storage.get(fitBodyStorageKey("account:11111111-1111-4111-8111-111111111111")),undefined);
});
test("a malformed civil date or duplicate definition fails closed",()=>{
 const book=readBodyBook(null);
 assert.throws(()=>readBodyBook(JSON.stringify({...book,entries:[
   {id:"bad",measurement:"fat",day:"2026-02-30",time:"07:30",value:20,unit:"%"}]})));
 assert.throws(()=>readBodyBook(JSON.stringify({...book,definitions:[...book.definitions,{id:"duplicate",name:"body weight",unit:"",enabled:true}]})));
});
