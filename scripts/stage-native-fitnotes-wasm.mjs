// Defaults to no-network verification. Pass a pre-downloaded official .tgz
// as --stage <path> for deterministic restaging after exact archive validation.
import { createHash } from "node:crypto";
import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const ROOT=new URL("../",import.meta.url);
const target=new URL("public/fitnotes-native-v22/vendor/",ROOT);
const integrity="2ajHNbyUy2uYQRSRJzHOV/AofeV2Cf0EuXg/3oCvlvJa7QXurx2BEn5YiDsCpnUcilXbtc178Tf5um1ZpYZ5BA==";
const manifest={
 "LICENSE.md":"0e477752267338eb6349017ec47b3caaad78323df6a31f165b46a95d20b9811e",
 "index.mjs":"adb72e72dc9548add1eeb660a14647574a28992ad5f81c2626097424ed484b18",
 "sqlite3-bundler-friendly-CKJF5XEn.mjs":"95029f9310456109eb7bc51e62ff1321ec712b35cd992b5322d0f543e978edd9",
 "sqlite3-worker1-promiser.mjs":"884271839b88ae75bff3bdd4c79d87c7520c76a2dd076581e386062d89d1b4a1",
 "sqlite3.wasm":"179b9ead9276152427a51ff88a9e670fb35a13ff432713f9fdf0a4788ecdb3b5"
};
const hash=(algorithm,buf,encoding="hex")=>createHash(algorithm).update(buf).digest(encoding);
const verify=(name,buf)=>{
 if(hash("sha256",buf)!==manifest[name])throw Error("SQLite WASM asset changed: "+name);
 return buf;
};
const [action,path]=process.argv.slice(2);
if (action==="--stage"&&path&&!path.startsWith("-")){
 if(hash("sha512",readFileSync(path),"base64")!==integrity)throw Error("Official SQLite WASM archive integrity mismatch");
 const files=Object.keys(manifest).map(name=>[name,verify(name,execFileSync("tar",["-xOzf",path,"package/dist/"+name]))]);
 mkdirSync(fileURLToPath(target),{recursive:true});
 for(const [name,data] of files)writeFileSync(new URL(name,target),data);
}else if(action&&action!=="--exported")throw Error("Use --stage <official tarball> or --exported");
const verifyDir=action==="--exported"?new URL("dist/fitnotes-native-v22/vendor/",ROOT):target;
for(const name of Object.keys(manifest))verify(name,readFileSync(new URL(name,verifyDir)));
console.log("Verified pinned SQLite WASM 3.55.0-build1 runtime assets and license");
