"use strict";
const model="@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const purpose="synthetic-preview-only";
const msg=[
 {role:"system",content:"Answer only with safe general fitness education about the fictional example. No diagnoses or invented history. Be brief."},
 {role:"user",content:"Fictional runner logged walks of 15 and 20 minutes. How many minutes were logged, and what is one easy next step?"}
];
function createCloudflareQa({env=process.env,request=fetch}={}){
 return async data=>{
  if(data?.purpose!==purpose||data?.personal!==false||env.VERCEL_ENV!=="preview"||
    env.PULSEPILOT_COACH_QA_ALLOWANCE!=="verified-no-additional-charge"||
    env.PULSEPILOT_COACH_MODEL_QA_ENABLED!=="true"||env.PULSEPILOT_COACH_QA_APPROVED_MODEL!==model)
   throw Error("model unavailable");
  const account=env.PULSEPILOT_COACH_CF_ACCOUNT||"", token=env.PULSEPILOT_COACH_CF_TOKEN||"";
  if(!/^[a-f0-9]{32}$/.test(account)||!/^[A-Za-z0-9_-]{30,150}$/.test(token))throw Error("model unavailable");
  const result=await request("https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/run/"+model,{
   method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
   headers:{authorization:"Bearer "+token,"content-type":"application/json"},
   body:JSON.stringify({messages:msg,max_tokens:120,stream:false})
  });
  if(!result.ok)throw Error("model unavailable");
  const dataResult=await result.json();
  if(dataResult?.success!==true||typeof dataResult?.result?.response!=="string"||
   !dataResult.result.response.trim()||dataResult.result.response.length>1800)throw Error("model unavailable");
  return dataResult.result.response.trim();
 };
}
module.exports={createCloudflareQa,model};
