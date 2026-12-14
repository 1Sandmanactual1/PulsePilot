"use strict";
const {createClient}=require("@supabase/supabase-js");
const {createOwnerCoach,consentVersion}=require("../src/server/owner-coach.cjs");
const providerTimeoutMs=22000;
const model="@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const qaUrl="https://mopdpbaktzdjtfoameya.supabase.co",prodUrl="https://gswpsbycnhufvewinbqg.supabase.co";
const shape=/^[a-z0-9-]+\.vercel\.app$/;
function createRoute(env=process.env,wire=fetch,clientFactory=createClient,report=(stage,status)=>console.warn("[owner-coach]",stage,status??"")){
 const target=env.OWNER_COACH_TARGET;
 const qa=target==="isolated-qa"&&env.VERCEL_ENV==="preview";
 const prod=target==="production"&&env.VERCEL_ENV==="production";
 const origin=qa&&shape.test(env.VERCEL_URL||"")?"https://"+env.VERCEL_URL:prod?"https://pulse-pilot-woad.vercel.app":"";
 const supa=qa?qaUrl:prod?prodUrl:"";
 const projectAccount=env.OWNER_COACH_CF_ACCOUNT||"",key=env.OWNER_COACH_SUPABASE_PUBLIC_KEY||"",provider=env.OWNER_COACH_CF_TOKEN||"";
 const allow=typeof env.OWNER_COACH_ALLOWANCE_UNTIL==="string"?Date.parse(env.OWNER_COACH_ALLOWANCE_UNTIL):NaN;
 function available(){
  return !!origin&&env.OWNER_COACH_ENABLED==="true"&&env.OWNER_COACH_APPROVAL==="verified-workers-free-only"&&
   env.OWNER_COACH_DATA_URL===supa&&/^sb_publishable_[\w-]+$/.test(key)&&
   /^[a-f0-9]{32}$/.test(projectAccount)&&/^[\w-]{30,150}$/.test(provider)&&Number.isFinite(allow)&&allow>Date.now();
 }
 return async function route(req,res){
  const token=/^Bearer ([a-zA-Z0-9._-]{10,8192})$/.exec(req.headers?.authorization||"")?.[1]||"";
  const suppliedOrigin=req.headers?.origin;
  const expectedHost=origin?.replace("https://","");
  const originOk=!!expectedHost&&req.headers?.host===expectedHost&&req.headers?.["sec-fetch-site"]!=="cross-site"&&
   (req.method==="GET"?(suppliedOrigin===origin||req.headers?.["sec-fetch-site"]==="same-origin"):(suppliedOrigin===origin));
  const contentOk=req.method==="GET"||/^application\/json(?:;|$)/i.test(req.headers?.["content-type"]||"");
  let client,subject,providerFailure=false;
  const failure=(stage,status)=>{providerFailure=true;report(stage,status);throw Error("provider_unavailable");};
  const getScope=s=>{if(!client||subject!==s.subject||s.token!==token)throw Error("wrong_scope");return client;};
  const run=createOwnerCoach({available,
   async authenticate(input){
    if(input!==token||!available())return null;
    if(!client)client=clientFactory(supa,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:"Bearer "+token}}});
    const {data,error}=await client.auth.getUser(token);if(error||!data?.user?.id||(subject&&subject!==data.user.id))return null;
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
    if(!available())throw Error("configuration_closed");
    const {data,error}=await getScope(scope).rpc("owner_coach_try_daily_slot");
    if(error||typeof data!=="boolean")throw Error("budget_unavailable");
    return data;
   },
   async generate({policy,input}){
    if(!available())throw Error("unavailable");
    const signal=AbortSignal.timeout(providerTimeoutMs);
    let r;
    try{
     r=await wire("https://api.cloudflare.com/client/v4/accounts/"+projectAccount+"/ai/run/"+model,{
      method:"POST",redirect:"error",signal,headers:{authorization:"Bearer "+provider,"content-type":"application/json"},
      body:JSON.stringify({max_tokens:180,stream:false,messages:[{role:"system",content:policy},{role:"user",content:JSON.stringify(input)}]})
     });
    }catch{return failure(signal.aborted?"model_timeout":"model_connection");}
    if(!r.ok)return failure("model_http",r.status);
    let data;
    try{data=await r.json();}catch{return failure(signal.aborted?"model_timeout":"model_invalid_json");}
    const answer=data?.success===true?data.result?.response:null;
    if(typeof answer!=="string"||!answer.trim()||answer.length>2200)return failure("model_invalid_reply");
    return answer;
   }
  }, {requireDiary:true});
  const result=await run({method:req.method,token,sameOrigin:originOk,body:contentOk?req.body:null});
  if(result.status===503&&!providerFailure)report("app_unavailable");
  for(const k of Object.keys(result.headers))res.setHeader(k,result.headers[k]);
  return res.status(result.status).json(result.body);
 };
}
module.exports=createRoute();
module.exports.createRoute=createRoute;
