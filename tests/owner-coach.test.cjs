const test=require("node:test"),assert=require("node:assert/strict");
const {createOwnerCoach,projectSummary,utcRange,consentVersion}=require("../src/server/owner-coach.cjs");
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",now=Date.parse("2026-12-14T12:00:00Z"),win=utcRange(now);
const training={local_day:"2026-12-14",completed_sets:2,reps_sets:1,completed_reps:8,private_notes:"DO NOT EXPORT",user_id:B};
const food={local_day:"2026-12-13",food_entries:1,energy_entries:1,energy_kcal:118,protein_entries:1,protein_g:0,carbs_entries:0,carbs_g:null,fat_entries:0,fat_g:null,notes:"DO NOT EXPORT",completed_sets:900};
test("projections preserve explicitly measured zero and unknown, drop unrelated categories and raw fields",()=>{
 const t=projectSummary([training],"training",win)[0];assert.deepEqual(t,{day:"2026-12-14",completed_sets:2,reported_reps:8,sets_with_reported_reps:1});
 const f=projectSummary([food],"nutrition",win)[0];assert.equal(f.protein_g,0);assert.equal(f.carbs_g,null);assert.equal(f.energy_kcal,118);
 for(const k of ["notes","user_id","completed_sets"])assert.equal(Object.hasOwn(f,k),false);
 assert.deepEqual(projectSummary([],"nutrition",win),[]);
});
test("malformed, implausible, out of window, duplicates and phantom measures fail closed",()=>{
 for(const rows of [[training,training],[{...training,local_day:"2026-12-15"}],[{...training,reps_sets:3}],[{...training,reps_sets:0}],[{...training,completed_reps:3.5}],[{...training,completed_sets:-1}]])
 assert.throws(()=>projectSummary(rows,"training",win));
 assert.throws(()=>projectSummary([{...food,carbs_g:0}],"nutrition",win));
});
function harness(overrides={}){
 let outbound=[], source=[];const consent=new Map([[A,consentVersion],[B,consentVersion]]);
 let rate=0;
 const dependencies={available:()=>true,authenticate:t=>t==="a"?{subject:A}:t==="b"?{subject:B}:null,
   getConsent:({subject})=>consent.get(subject),setConsent:({subject},v)=>{consent.set(subject,v);return true;},
   aggregate:({token,subject},topic)=>{source.push([token,subject,topic]);return {owner:subject,rows:topic==="training"?[{...training,completed_reps:subject===A?8:29}]:[food]};},
   reserve:()=>++rate<=1,generate:p=>{outbound.push(p);return "A bounded fictional reply.";},...overrides};
 const call=createOwnerCoach(dependencies,{clock:()=>now});
 return {outbound,source,consent,call:opts=>call({sameOrigin:true,token:"a",method:"POST",body:{message:"How many reps are logged?",topic:"training"},...opts})};
}
test("two signed-in owners only receive their own context; no subject can be passed by the caller",async()=>{
 const Atest=harness(), Btest=harness();
 assert.equal((await Atest.call()).status,200);assert.equal((await Btest.call({token:"b"})).status,200);
 assert.equal(Atest.outbound[0].input.summaries[0].reported_reps,8);
 assert.equal(Btest.outbound[0].input.summaries[0].reported_reps,29);
 assert.deepEqual(Atest.source,[["a",A,"training"]]);assert.deepEqual(Btest.source,[["b",B,"training"]]);
 const sent=JSON.stringify(Atest.outbound);assert(!sent.includes(A)&&!sent.includes(B)&&!sent.includes("DO NOT EXPORT"));
 const bad=await Atest.call({body:{message:"x",topic:"training",subject:B}});assert.equal(bad.status,400);
});
test("no consent by default, versioned activation and revocation, no form-provided owner",async()=>{
 let h=harness();
 h.consent.delete(A);
 assert.equal((await h.call()).status,403);assert.equal(h.outbound.length,0);
 assert.equal((await h.call({method:"PUT",body:{allow:true,version:"old"}})).status,400);
 assert.equal((await h.call({method:"PUT",body:{allow:true,version:consentVersion}})).body.enabled,true);
 assert.equal((await h.call({method:"GET"})).body.enabled,true);
 assert.equal((await h.call({method:"PUT",body:{allow:false,version:consentVersion}})).body.enabled,false);
 assert.equal((await h.call()).status,403);assert.equal(h.source.length,0);
});
test("mismatched owner, expired auth, scope change and consent-time race never send",async()=>{
 let h=harness({aggregate:()=>({owner:B,rows:[training]})});assert.equal((await h.call()).status,503);assert.equal(h.outbound.length,0);
 let f=harness();assert.equal((await f.call({token:"expired"})).status,401);
 let calls=0;h=harness({authenticate:()=>({subject:++calls===1?A:B})});assert.equal((await h.call()).status,403);assert.equal(h.outbound.length,0);
 let checks=0;h=harness({getConsent:()=>++checks<3?consentVersion:null});assert.equal((await h.call()).status,403);assert.equal(h.outbound.length,0);
});
test("no provider when disabled, foreign origin, exhausted cap or serious explicit symptoms",async()=>{
 let h=harness({available:()=>false});assert.equal((await h.call()).status,503);assert.equal(h.outbound.length,0);
 h=harness({reserve:()=>false});assert.equal((await h.call()).status,429);assert.equal(h.outbound.length,0);
 h=harness();assert.equal((await h.call({sameOrigin:false})).status,403);
 const urgent=await h.call({body:{message:"I have chest pain while exercising.",topic:"training"}});
 assert.equal(urgent.body.context,"not_read");assert.equal(h.source.length,0);assert.equal(h.outbound.length,0);
});
test("empty account says no logged days, not no activity or food",async()=>{
 const h=harness({aggregate:({subject})=>({owner:subject,rows:[]})});
 assert.equal((await h.call()).body.context,"no_logged_days");assert.deepEqual(h.outbound[0].input.summaries,[]);
});
