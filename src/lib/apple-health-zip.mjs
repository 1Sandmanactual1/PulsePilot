// Narrow non-extracting Apple Health ZIP reader. PKWARE APPNOTE sections 4.3.7, 4.3.9, 4.3.12, 4.3.16.
const TARGET="apple_health_export/export.xml";
const maxRaw=12_000_000,maxArchive=30_000_000,maxDirectory=1_000_000;
const bytes=(blob,at,count)=>blob.slice(at,at+count).arrayBuffer();
const view=b=>new DataView(b);
const u16=(v,i)=>v.getUint16(i,true),u32=(v,i)=>v.getUint32(i,true);
const fail=()=>{throw Error("Unsupported or damaged Apple Health ZIP. Extract export.xml on your device and choose that file instead.");};
const table=Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
const crc32=a=>{let s=0xffffffff;for(const x of a)s=(s>>>8)^table[(s^x)&255];return (s^0xffffffff)>>>0;};
const decoder=new TextDecoder("utf-8",{fatal:true});
async function boundedInflate(data,size){
 let stream;
 try{stream=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));}
 catch{throw Error("This browser cannot open Apple ZIP safely. Extract export.xml first.");}
 const reader=stream.getReader(),out=new Uint8Array(size);
 let written=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   if(written+value.length>size||written+value.length>maxRaw)fail();
   out.set(value,written);written+=value.length;
  }
 } finally {await reader.cancel().catch(()=>{});}
 if(written!==size)fail();
 return out;
}
export async function decodeAppleZip(blob){
 if(!(blob instanceof Blob)||blob.size<22||blob.size>maxArchive)fail();
 const tailAt=Math.max(0,blob.size-65557),tail=view(await bytes(blob,tailAt,blob.size-tailAt));
 let end=-1;
 for(let p=tail.byteLength-22;p>=0;p--)if(u32(tail,p)===0x06054b50&&p+22+u16(tail,p+20)===tail.byteLength){end=p;break;}
 if(end<0||u16(tail,end+4)||u16(tail,end+6))fail();
 const count=u16(tail,end+10),len=u32(tail,end+12),at=u32(tail,end+16);
 if(count<1||count>300||count!==u16(tail,end+8)||len>maxDirectory||at+len!==tailAt+end)fail();
 const dir=view(await bytes(blob,at,len)), entries=[];
 let cursor=0;
 for(let i=0;i<count;i++){
  if(cursor+46>len||u32(dir,cursor)!==0x02014b50||u16(dir,cursor+34)!==0)fail();
  const flags=u16(dir,cursor+8),method=u16(dir,cursor+10),crc=u32(dir,cursor+16),comp=u32(dir,cursor+20),size=u32(dir,cursor+24);
  const nameLen=u16(dir,cursor+28),extra=u16(dir,cursor+30),comment=u16(dir,cursor+32),offset=u32(dir,cursor+42);
  if(!nameLen||nameLen>300||cursor+46+nameLen+extra+comment>len||offset+30>at||comp===0xffffffff||size===0xffffffff||
    (flags&~0x80e)!==0||![0,8].includes(method)||(method===0&&comp!==size))fail();
  const nameBytes=new Uint8Array(dir.buffer,cursor+46,nameLen);
  let name;try{name=decoder.decode(nameBytes);}catch{fail();}
  if(/[\\\u0000-\u001f]/.test(name)||name.startsWith("/")||name.split("/").some(p=>p===".."||p==="."))fail();
  entries.push({flags,method,crc,comp,size,offset,name,nameBytes});
  cursor+=46+nameLen+extra+comment;
 }
 if(cursor!==len||new Set(entries.map(e=>e.name)).size!==entries.length||new Set(entries.map(e=>e.offset)).size!==entries.length)fail();
 const targets=entries.filter(e=>e.name===TARGET);
 if(targets.length!==1)fail();
 const selected=targets[0];
 if(!selected.size||selected.size>maxRaw||!selected.comp||selected.size>200*selected.comp+262144)fail();
 const sorted=entries.sort((a,b)=>a.offset-b.offset);
 // Read just selected entry data. For siblings only validate the fixed headers and filenames.
 for(const [i,e] of sorted.entries()){
  const boundary=sorted[i+1]?.offset??at;
  const local=view(await bytes(blob,e.offset,30));
  if(local.byteLength!==30||u32(local,0)!==0x04034b50||u16(local,6)!==e.flags||u16(local,8)!==e.method)fail();
  const nameLen=u16(local,26),extra=u16(local,28),dataAt=e.offset+30+nameLen+extra,dataEnd=dataAt+e.comp;
  if(nameLen!==e.nameBytes.length||dataEnd>boundary)fail();
  const name=new Uint8Array(await bytes(blob,e.offset+30,nameLen));
  if(!name.every((b,j)=>b===e.nameBytes[j]))fail();
  if((e.flags&8)!==0){
   if([u32(local,14),u32(local,18),u32(local,22)].some((v,j)=>v!==0&&v!==[e.crc,e.comp,e.size][j]))fail();
   const d=view(await bytes(blob,dataEnd,Math.min(16,boundary-dataEnd)));
   if(d.byteLength<12)fail();
   const off=d.byteLength===16&&u32(d,0)===0x08074b50?4:0;
   if(d.byteLength<off+12||u32(d,off)!==e.crc||u32(d,off+4)!==e.comp||u32(d,off+8)!==e.size)fail();
  }else if(u32(local,14)!==e.crc||u32(local,18)!==e.comp||u32(local,22)!==e.size)fail();
  if(e===selected)e.dataAt=dataAt;
 }
 const packed=await bytes(blob,selected.dataAt,selected.comp);
 const unpacked=selected.method===0?new Uint8Array(packed):await boundedInflate(packed,selected.size);
 if(unpacked.length!==selected.size||crc32(unpacked)!==selected.crc)fail();
 try{return decoder.decode(unpacked);}catch{fail();}
}
