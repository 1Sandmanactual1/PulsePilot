"use strict";
const fs=require("node:fs");
const {createOwnerCoach,consentVersion}=require("../src/server/owner-coach.cjs");
const input=JSON.parse(fs.readFileSync(0,"utf8"));
const capture=[];
const handle=createOwnerCoach({
 available:()=>true,
 authenticate:()=>({subject:input.subject}),
 getConsent:()=>input.allowed?consentVersion:null,
 setConsent:()=>false,
 aggregate:()=>{throw Error("server fallback cannot supply device data");},
 reserve:()=>true,
 generate:({input})=>{
  capture.push(input);
  if(input.imported)return "Fictional provider saw "+input.imported.total_completed_sets+" completed imported sets.";
  return "Fictional provider saw no imported workout history.";
 }
},{requireDiary:true});
handle({method:"POST",sameOrigin:true,token:"test-isolated",body:input.body})
 .then(result=>process.stdout.write(JSON.stringify({result,capture})));
