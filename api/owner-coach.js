"use strict";
const {createClient}=require("@supabase/supabase-js");
const {createOwnerCoach,consentVersion}=require("../src/server/owner-coach.cjs");
const model="@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const qaUrl="https://mopdpbaktzdjtfoameya.supabase.co",prodUrl="https://gswpsbycnhufvewinbqg.supabase.co";
const fixtures=new Set(["24178cd8-0aad-43bb-b75e-edfec9c9a5a9","72e783c9-6906-451c-bf33-b7088715be2d"]);
const shape=/^[a-z0-9-]+\.vercel\.app$/;
function createRoute(env=process.env,wire=fetch,clientFactory=createClient){
 const target=env.OWNER_COACH_TARGET;
 const qa=target==="isolated-qa"&&env.VERCEL_ENV==="preview";
 const summaryOnly=qa&&env.OWNER_COACH_QA_SUMMARY_ONLY==="true";
 const prod=target==="production"&&env.VERCEL_ENV==="production";
 const origin=qa&&shape.test(env.VERCEL_URL||"")?"https://"+env.VERCEL_URL:prod?"https://pulse-pilot-woad.vercel.app":"";
 const supa=qa?qaUrl:prod?prodUrl:"";
 const projectAccount=env.OWNER_COACH_CF_ACCOUNT||"",key=env.OWNER_COACH_SUPABASE_PUBLIC_KEY||"",provider=env.OWNER_COACH_CF_TOKEN||"";
 const allow=typeof env.OWNER_COACH_ALLOWANCE_UNTIL==="string"?Date.parse(env.OWNER_COACH_ALLOWANCE_UNTIL):NaN;
 function available(){
  return !!origin&&env.OWNER_COACH_ENABLED==="true"&&env.OWNER_COACH_DATA_URL===supa&&/^sb_publishable_[\w-]+$/.test(key)&&
   (summaryOnly?(!provider&&!projectAccount):(env.OWNER_COACH_APPROVAL==="verified-workers-free-only"&&/^[a-f0-9]{32}$/.test(projectAccount)&&/^[\w-]{30,150}$/.test(provider)&&Number.isFinite(allow)&&allow>Date.now()));
 }
 return async function route(req,res){
  const token=/^Bearer ([a-zA-Z0-9._-]{10,8192})$/.exec(req.headers?.authorization||"")?.[1]||"";
  const suppliedOrigin=req.headers?.origin;
  const expectedHost=origin?.replace("https://","");
  const originOk=!!expectedHost&&req.headers?.host===expectedHost&&req.headers?.["sec-fetch-site"]!=="cross-site"&&
   (req.method==="GET"?(suppliedOrigin===origin||req.headers?.["sec-fetch-site"]==="same-origin"):(suppliedOrigin===origin));
  const contentOk=req.method==="GET"||/^application\/json(?:;|$)/i.test(req.headers?.["content-type"]||"");
  let client,subject;
  const getScope=s=>{if(!client||subject!==s.subject||s.token!==token)throw Error("wrong_scope");return client;};
  const run=createOwnerCoach({available,
   async authenticate(input){
    if(input!==token||!available())return null;
    if(!client)client=clientFactory(supa,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:"Bearer "+token}}});
    const {data,error}=await client.auth.getUser(token);if(error||!data?.user?.id||(summaryOnly&&!fixtures.has(data.user.id))||(subject&&subject!==data.user.id))return null;
    subject=data.user.id;return {subject};
   },
   async getConsent(scope){
    const {data,error}=await getScope(scope).rpc("owner_coach_consent_state");
    if(error)throw Error("consent_unavailable");
    return data===true?consentVersion:null;
   },
   async setConsent(scope,v){
    const {data,error}=await getScope(scope).rpc("owner_coach_set_consent",{p_enabled:v===consentVersion,p_version:consentVersion});
    return !error&&data===true;
   },
   async aggregate(scope,_topic,range){
    const {data,error}=await getScope(scope).rpc(qa?"coach_qa_daily_summary":"owner_coach_daily_summary",{p_start:range.start,p_end:range.end});
    if(error||!Array.isArray(data))throw Error("source_unavailable");
    return {owner:scope.subject,rows:data};
   },
   async reserve(scope){
    if(!available())return false;
    const {data,error}=await getScope(scope).rpc("owner_coach_try_daily_slot");
    return !error&&data===true;
   },
   async generate({policy,input}){
    if(!available())throw Error("unavailable");
    if(summaryOnly){
      const metric=input.topic==="training"?"reported_reps":"energy_kcal";
      const count=input.topic==="training"?"completed_sets":"food_entries";
      const present=input.summaries.map(d=>d[metric]).filter(n=>n!==null);
      const total=present.length?present.reduce((a,b)=>a+b,0):"not reported";
      return "Private QA summary only (no AI). " + input.summaries.reduce((a,b)=>a+b[count],0) + " logged items, " + metric + ": " + total + ".";
    }
    const r=await wire("https://api.cloudflare.com/client/v4/accounts/"+projectAccount+"/ai/run/"+model,{
     method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),headers:{authorization:"Bearer "+provider,"content-type":"application/json"},
     body:JSON.stringify({max_tokens:180,stream:false,messages:[{role:"system",content:policy},{role:"user",content:JSON.stringify(input)}]})
    });
    if(!r.ok)throw Error("unavailable");
    const data=await r.json();
    return data?.success===true?data.result?.response:null;
   }
  });
  const result=await run({method:req.method,token,sameOrigin:originOk,body:contentOk?req.body:null});
  for(const k of Object.keys(result.headers))res.setHeader(k,result.headers[k]);
  return res.status(result.status).json(result.body);
 };
}
module.exports=createRoute();
module.exports.createRoute=createRoute;
