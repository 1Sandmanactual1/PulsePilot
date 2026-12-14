const test = require("node:test");
const assert = require("node:assert/strict");
const { buildCoachQaRoute, FIXTURE } = require("../api/coach-qa.js");
const A="11111111-1111-4111-8111-111111111111", B="22222222-2222-4222-8222-222222222222";
const url="fixture-only.vercel.app", origin="https://"+url, bearer="a-good-test-token";
const clock=()=>Date.parse("2026-12-14T10:00:00Z");
async function run(opts={}) {
  const calls=[];
  const env={
    VERCEL_ENV:"preview", VERCEL_URL:url, PULSEPILOT_COACH_CF_ACCOUNT:"a".repeat(32), PULSEPILOT_COACH_CF_TOKEN:"fixture".repeat(8),
    PULSEPILOT_COACH_PREVIEW_ENABLED:"true", PULSEPILOT_COACH_MODEL_QA_ENABLED:"true",
    PULSEPILOT_COACH_QA_ALLOWANCE:"verified-no-additional-charge", PULSEPILOT_COACH_QA_ALLOWANCE_UNTIL:"2026-12-14T11:00:00Z",
    PULSEPILOT_COACH_QA_URL:"https://mopdpbaktzdjtfoameya.supabase.co",
    PULSEPILOT_COACH_QA_PUBLISHABLE_KEY:"sb_publishable_mock",
    PULSEPILOT_COACH_QA_FIXTURES:[A,B].join(","), PULSEPILOT_COACH_MODEL:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    PULSEPILOT_COACH_QA_APPROVED_MODEL:"@cf/meta/llama-3.3-70b-instruct-fp8-fast", ...opts.env,
  };
  const clientFactory=(host,key,config)=>({
    auth:{ async getUser(t) { calls.push("auth"); assert.equal(t,bearer);
      assert.equal(config.global.headers.Authorization,"Bearer "+bearer);assert.equal(host,env.PULSEPILOT_COACH_QA_URL);
      return {data:{user:{id:opts.subject??A}}};
    }},
    from(table) {
      assert.equal(table,"coach_consent");
      return {select(){return {eq(_,id){assert.equal(id,A);return {async maybeSingle(){
        calls.push("consent");
        return {data:{version:"coach-preview-v1",provider:opts.consent!==false&&!(opts.revoke&&calls.filter(x=>x==="consent").length===2),logs:false}};
      }};}};}};
    },
    async rpc(name,args){calls.push("quota");assert.equal(name,"reserve_my_coach_qa_once");assert.deepEqual(Object.keys(args),["p_request_id"]);return {data:opts.quota!==false};},
  });
  const request=async(dest,args)=>{
    assert.equal(dest,"https://api.cloudflare.com/client/v4/accounts/"+env.PULSEPILOT_COACH_CF_ACCOUNT+"/ai/run/"+env.PULSEPILOT_COACH_QA_APPROVED_MODEL);
    assert.equal(args.headers.authorization,"Bearer "+env.PULSEPILOT_COACH_CF_TOKEN);
    assert.equal(args.redirect,"error");
    calls.push("model");
    const b=JSON.parse(args.body);
    assert.deepEqual(Object.keys(b).sort(),["max_tokens","messages","stream"]);
    assert.equal(b.max_tokens,120);
    assert.equal(b.stream,false);
    assert.deepEqual(b.messages.filter(m=>m.role==="user"),[{role:"user",content:FIXTURE}]);
    return {ok:true,async json(){return {success:true,result:{response:opts.reply??"Fictional response"}};}};
  };
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await buildCoachQaRoute({env,clientFactory,request,clock})({
    method:opts.method??"POST",headers:{origin,authorization:"Bearer "+bearer,"content-type":"application/json",...opts.headers},
    body:opts.body??{message:FIXTURE,includeLogs:false},
  },res);
  return {res,calls};
}
const complete=["auth","consent","quota","consent","model"];
test("exact fictional prompt passes authentication, consent checked twice and quota before mocked model",async()=>{
  const {res,calls}=await run();
  assert.equal(res.code,200);assert.equal(res.body.reply,"Fictional response");assert.equal(res.headers["Cache-Control"],"private, no-store");
  assert.deepEqual(calls,complete);
});
for (const [label,opts,code,expected] of [
  ["off in production",{env:{VERCEL_ENV:"production"}},503,[]],
  ["without secret",{env:{PULSEPILOT_COACH_CF_TOKEN:""}},503,[]],
  ["no approved allowance",{env:{PULSEPILOT_COACH_QA_ALLOWANCE:""}},503,[]],
  ["wrong model",{env:{PULSEPILOT_COACH_QA_APPROVED_MODEL:"elsewhere/mock"}},503,[]],
  ["elapsed test allowance",{env:{PULSEPILOT_COACH_QA_ALLOWANCE_UNTIL:"2026-12-14T09:59:00Z"}},503,[]],
  ["unexpected origin",{headers:{origin:"https://other.vercel.app"}},403,[]],
  ["not the pinned prompt",{body:{message:"not the fixture",includeLogs:false}},400,[]],
  ["logs cannot enter model QA",{body:{message:FIXTURE,includeLogs:true}},400,[]],
  ["not a verified test fixture",{subject:"33333333-3333-4333-8333-333333333333"},401,["auth"]],
  ["provider consent missing",{consent:false},403,["auth","consent"]],
  ["reservation declined",{quota:false},429,["auth","consent","quota"]],
  ["consent revoked after reservation",{revoke:true},403,["auth","consent","quota","consent"]],
  ["malformed provider output",{reply:123},503,complete],
]) test(label,async()=>{const {res,calls}=await run(opts);assert.equal(res.code,code);assert.deepEqual(calls,expected);});
