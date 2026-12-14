import {createHash} from "node:crypto";import {readFileSync,mkdirSync,writeFileSync} from "node:fs";import {execFileSync} from "node:child_process";
const root=new URL("../",import.meta.url);
const src=new URL("public/fit-activity-v1/vendor/",root);
const pin="ABR6JfmgN7eecjVHt36k+hdXiWznP0dtHyePJ9F41StNGl7/mCfDz/KTWRS4jnF/dVGAZelQpDJJ5Ly65F3DnQ==";
const files={
 "raw-message-reader.js":["package/dist/raw-message-reader.js","6301a2fd5e3db3daab3d2b7495e5bfb0a399c58efcd7c1e62bc87559a38cde1f"],
 "LICENSE":["package/LICENSE","c079f661ea26a7e2866c5a5f3f92a9eae8addbe07c9137afcb7f917b4bd6d49e"]
};
const verify=(data,sha)=>{if(createHash("sha256").update(data).digest("hex")!==sha)throw Error("FIT reader expected asset hash differs");return data;};
const [mode,path]=process.argv.slice(2);
if(mode==="--stage"&&path&&!path.startsWith("-")){
 if(createHash("sha512").update(readFileSync(path)).digest("base64")!==pin)throw Error("FIT reader package integrity mismatch");
 const checked=Object.entries(files).map(([name,[from,sha]])=>[name,verify(execFileSync("tar",["-xOzf",path,from]),sha)]);
 mkdirSync(src,{recursive:true});for(const [name,data] of checked)writeFileSync(new URL(name,src),data);
}else if(mode&&mode!=="--exported")throw Error("Use --stage <pinned tgz>, --exported, or no flag");
const where=mode==="--exported"?new URL("dist/fit-activity-v1/vendor/",root):src;
for(const [name,[,sha]] of Object.entries(files))verify(readFileSync(new URL(name,where)),sha);
console.log("Verified MIT FIT raw reader asset and original license");
