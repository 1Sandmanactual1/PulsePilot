'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {createHandler}=require('../api/food-data');
const api=createHandler(process.env.PULSE_TEST_CATALOG ? {dbPath:process.env.PULSE_TEST_CATALOG}:{});
function call(body, opts={}) {
  const headers={};
  const res={statusCode:0,body:null,setHeader(k,v){headers[k]=v},status(n){this.statusCode=n;return this},json(b){this.body=b;return this}};
  api({method:'POST',headers:{'content-type':'application/json'},body,...opts},res);
  return [res.statusCode,res.body,headers];
}
test('real branded product lookup and exact USDA serving label',()=>{
  const [status,body]=call({action:'search',query:'Chobani coffee'});
  assert.equal(status,200);assert.equal(body.snapshotDate,'2026-10-29');assert.ok(body.products.length<=8);
  assert.ok(body.products.some(x=>x.fdcId===2756285));
  const [code,result]=call({action:'label',fdcId:2756285});
  assert.equal(code,200);assert.equal(result.label.serving,'150 g');
  assert.deepEqual(result.label.nutrients,{calories:140,protein:11,carbohydrates:18,fat:2.5});
});
test('full barcode finds exact product, placeholder cannot match',()=>{
  const [status,r]=call({action:'search',query:'818290019592'});
  assert.equal(status,200); assert.equal(r.products[0].fdcId,2756285);
  assert.equal(call({action:'search',query:'00000000000000'})[0],400);
});
test('real distinct name queries; no fabricated label for missing product',()=>{
  for(const query of ['Cheerios cereal','Doritos taco','Oreo dessert','Campbell soup']){
    const [code,r]=call({action:'search',query});assert.equal(code,200);assert.ok(r.products.length>0,query);
  }
  assert.deepEqual(call({action:'search',query:'unfindableproductzzz'})[1].products,[]);
  assert.equal(call({action:'label',fdcId:999999999})[0],404);
});
test('method, content type and cross-site guards',()=>{
  const body={action:'search',query:'cereal'};
  assert.equal(call(body,{method:'GET'})[0],405);
  assert.equal(call(body,{headers:{'sec-fetch-site':'cross-site'}})[0],403);
  assert.equal(call(body,{headers:{'content-type':'text/plain'}})[0],415);
  assert.equal(call({action:'search',query:'a'.repeat(81)})[0],400);
});
