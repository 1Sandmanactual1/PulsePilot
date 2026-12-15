import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { readHistoryZipCsvs } from "../src/lib/report-history-zip.mjs";

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function sample(entries, method = 8) {
  const local=[], directory=[];
  let offset=0;
  for(const [name,text] of entries) {
    const filename=Buffer.from(name), data=Buffer.from(text), packed=method===8?deflateRawSync(data):data;
    const crc=crc32(data), localHeader=Buffer.alloc(30), central=Buffer.alloc(46);
    localHeader.writeUInt32LE(0x04034b50,0); localHeader.writeUInt16LE(method,8);
    localHeader.writeUInt32LE(crc,14);localHeader.writeUInt32LE(packed.length,18);localHeader.writeUInt32LE(data.length,22);
    localHeader.writeUInt16LE(filename.length,26);
    central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(method,10);
    central.writeUInt32LE(crc,16);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(data.length,24);
    central.writeUInt16LE(filename.length,28);central.writeUInt32LE(offset,42);
    local.push(localHeader,filename,packed); directory.push(central,filename);
    offset+=localHeader.length+filename.length+packed.length;
  }
  const cd=Buffer.concat(directory), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,cd,end]);
}
const csv="Date,Meal,Calories\n2026-12-05,Lunch,140\n";
const normal=[["Report 1.csv",csv],["directory/notes.txt","Ignored material"]];
for(const [title,method] of [["deflated",8],["stored",0]]) test("reads "+title+" CSV only",async()=>{
  assert.deepEqual(await readHistoryZipCsvs(new Blob([sample(normal,method)])),[{name:"Report 1.csv",text:csv}]);
});
const invalid=[
  ["duplicate canonical names",sample([["FILE.csv",csv],["file.csv",csv]])],
  ["traversal",sample([["../report.csv",csv]])],
  ["absolute path",sample([["/report.csv",csv]])],
  ["Windows drive path",sample([["C:/report.csv",csv]])],
  ["no CSV files",sample([["readme.txt","not CSV"]])],
  ["compressed expansion beyond limit",sample([["report.csv","0".repeat(6_000_000)]])],
  ["truncated archive",sample(normal).subarray(0,-4)]
];
const damaged=sample(normal,0);
damaged[30+Buffer.from(normal[0][0]).length+2]^=1;
invalid.push(["CRC mismatch",damaged]);
for(const [title,bytes] of invalid) test("rejects "+title,async()=>{
  await assert.rejects(()=>readHistoryZipCsvs(new Blob([bytes])),/Unsupported or damaged/);
});
