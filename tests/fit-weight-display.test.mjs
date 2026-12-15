import assert from "node:assert/strict";
import {test} from "node:test";
import {formatFitWeight,draftFitWeight} from "../src/lib/fit-weight-display.ts";
test("rounded display suppresses import conversion noise and retains fractional loads",()=>{
 assert.equal(Number(formatFitWeight(250.000034)),250);
 assert.equal(Number(formatFitWeight(72.125)),72.13);
 assert.equal(Number(formatFitWeight(72.5)),72.5);
 assert.equal(draftFitWeight(250.000034),"250");
});
