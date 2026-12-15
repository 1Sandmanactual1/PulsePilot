import assert from "node:assert/strict";
import {test} from "node:test";
import {defaultGraphKey,readDefaultGraph,safeDefaultGraphKey} from "../src/lib/fit-graph-default.ts";
test("preferences are separately keyed by account and stable exercise and decode strictly",()=>{
 const first="account:11111111-1111-4111-8111-111111111111",second="account:22222222-2222-4222-8222-222222222222";
 const keys=[defaultGraphKey(first,"press"),defaultGraphKey(first,"row"),defaultGraphKey(second,"press"),defaultGraphKey("guest","press")];
 assert.equal(new Set(keys).size,4);
 assert.equal(readDefaultGraph("maxReps"),"maxReps");
 assert.equal(readDefaultGraph("automatic"),null);
 assert.equal(readDefaultGraph(null),null);
 assert.throws(()=>readDefaultGraph("__proto__"));
 assert.throws(()=>defaultGraphKey("other","press"));
});

test("malformed legacy identities skip only the saved preference instead of throwing or coercing",()=>{
 for(const id of ["custom:456","legacy workout id", "x".repeat(121),undefined]){
   assert.equal(safeDefaultGraphKey("guest",id),null);
 }
 assert.equal(safeDefaultGraphKey("guest","stable-id"),defaultGraphKey("guest","stable-id"));
});
