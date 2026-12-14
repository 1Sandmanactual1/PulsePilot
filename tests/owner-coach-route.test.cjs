"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {createRoute}=require("../api/owner-coach");
const host="pulse-pilot-woad.vercel.app", origin="https://"+host;
const subject="11111111-1111-4111-8111-111111111111", question="Fictional request. Do not log.";
const env={OWNER_COACH_TARGET:"production",VERCEL_ENV:"production",OWNER_COACH_ENABLED:"true",
 OWNER_COACH_APPROVAL:"verified-workers-free-only",OWNER_COACH_DATA_URL:"https://gswpsbycnhufvewinbqg.supabase.co",
 OWNER_COACH_SUPABASE_PUBLIC_KEY:"sb_publishable_fictional",OWNER_COACH_CF_ACCOUNT:"a".repeat(32),
 OWNER_COACH_CF_TOKEN:"fictional".repeat(5),OWNER_COACH_ALLOWANCE_UNTIL:"2099-01-01T00:00:00Z"};
function harness(fetcher,{remaining=true}={}){
 let calls=0,reserves=0;
 const log=[];
 const run=createRoute(env,async(url,opts)=>{
  calls++;assert(opts.signal instanceof AbortSignal);assert.equal(opts.redirect,"error");
  assert(url.startsWith("https://api.cloudflare.com/client/v4/accounts/"));
  assert.equal(JSON.parse(opts.body).max_tokens,180);
  return fetcher(url,opts);
 },()=>({auth:{getUser:()=>({data:{user:{id:subject}}})},rpc:(name)=>{
  if(name==="owner_coach_try_daily_slot"){reserves++;return remaining===null?{error:{message:"mock private internal details"}}:{data:remaining};}
  assert.equal(name,"owner_coach_consent_state");return {data:true};
 }}),(...args)=>log.push(args));
 return {log,counts:()=>[calls,reserves],ask:async()=>{
  const res={setHeader(){},status(s){this.statusCode=s;return this;},json(body){return {status:this.statusCode,body};}};
  return run({method:"POST",headers:{host,origin,"content-type":"application/json",authorization:"Bearer fictional-test-token"},body:{topic:"training",message:question,diary:{recent:[],imported:null}}},res);
 }};
}
test("production route returns the actual model reply on a verified free, owner-scoped request",async()=>{
 const h=harness(()=>Response.json({success:true,result:{response:"Only the fictional coach reply."}}));
 assert.deepEqual(await h.ask(),{status:200,body:{reply:"Only the fictional coach reply.",context:"no_logged_days"}});
 assert.deepEqual(h.log,[]);assert.deepEqual(h.counts(),[1,1]);
});
test("model failures are reported without request text or response contents; no duplicate inference",async()=>{
 for(const [fetcher,expected] of [
  [()=>new Response("sensitive remote text",{status:429}),["model_http",429]],
  [()=>{throw Error("sensitive provider error");},["model_connection",undefined]],
  [()=>new Response("not a JSON document"),["model_invalid_json",undefined]],
  [()=>Response.json({success:true,result:{response:" "}}),["model_invalid_reply",undefined]]
 ]){
  const h=harness(fetcher);
  assert.deepEqual(await h.ask(),{status:503,body:{error:"unavailable"}});
  assert.deepEqual(h.log,[expected]);assert.deepEqual(h.counts(),[1,1]);
 }
});
test("quota exhausted and database errors are distinct, with no upstream request",async()=>{
 const noSlot=harness(()=>assert.fail(),{remaining:false}),error=harness(()=>assert.fail(),{remaining:null});
 assert.deepEqual(await noSlot.ask(),{status:429,body:{error:"limit"}});
 assert.deepEqual(await error.ask(),{status:503,body:{error:"unavailable"}});
 assert.deepEqual(error.log,[["app_unavailable"]]);
 assert.deepEqual(noSlot.counts(),[0,1]);assert.deepEqual(error.counts(),[0,1]);
});
