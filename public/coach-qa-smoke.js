"use strict";
document.querySelector("#fixture").addEventListener("submit", async e=>{
 e.preventDefault();
 const button=document.querySelector("#run"), result=document.querySelector("#result");
 if(button.disabled)return;
 const email=document.querySelector("#who").value.trim();
 const pw=document.querySelector("#pw");
 const publishable=document.querySelector("#key").value.trim();
 const password=pw.value;pw.value="";
 if(!/^pp-coach-qa-[ab]-20261214@example\.com$/.test(email)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishable)||!password){
  result.textContent="Use a listed fictional QA account.";return;
 }
 button.disabled=true;result.textContent="Checking the fictional account…";
 try{
  const auth=await fetch("https://mopdpbaktzdjtfoameya.supabase.co/auth/v1/token?grant_type=password",{
    method:"POST",cache:"no-store",redirect:"error",
    headers:{apikey:publishable,"content-type":"application/json"},
    body:JSON.stringify({email,password})
  });
  if(!auth.ok){result.textContent="Fixture sign-in failed.";return;}
  const {access_token}=await auth.json();
  if(typeof access_token!=="string")throw Error();
  result.textContent="Running the fixed fictional question…";
  const resp=await fetch("/api/coach-qa",{
   method:"POST",cache:"no-store",redirect:"error",headers:{authorization:"Bearer "+access_token,"content-type":"application/json"},
   body:JSON.stringify({includeLogs:false,message:"Fictional runner logged walks of 15 and 20 minutes. How many minutes were logged, and what is one easy next step?"})
  });
  if(!resp.ok){const reason=(await resp.json())?.error;
    result.textContent="Coach check not completed ("+resp.status+(typeof reason==="string"&&/^[a-z_]+$/.test(reason)?": "+reason:"")+").";return;}
  const data=await resp.json();if(typeof data.reply!=="string")throw Error();
  result.textContent=data.reply;
 }catch{result.textContent="The synthetic check couldn’t finish.";}
 // Prevent another submit in this tab. Do not save or automatically retry after any provider attempt.
});
