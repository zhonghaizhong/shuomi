import {describe,it,expect} from "vitest";
import {previewPreferredPublication,executePreferredPublication,type PreferredPublicationSources,type PreferredPublicationBook} from "./preferred-publication-batch";
import type {PreferredPublicationCandidate} from "./preferred-publication-contract";
const item=(productId:string):PreferredPublicationCandidate=>({productId,supplierId:"S1",applicationId:"A1",applicationVersion:"V1",approved:true,supplierEligible:true,optimizationComplete:true,productVersion:"V1",name:productId,description:"approved description",images:["image"],approvedSkuIds:["SKU-"+productId],skus:[{skuId:"SKU-"+productId,supplierId:"S1",warehouseId:"W1",supplierCents:1000,customerCents:1250,pricingVersion:"PRICE1",inventoryVersion:"I1",available:5,fulfillmentVersion:"F1",fulfillmentApproved:true,deliveryCountries:["美国"]}]});
const book:PreferredPublicationBook={revision:0,rows:[]};
const sources:PreferredPublicationSources={categories:{revision:1,categories:[{id:"C1",name:"自主品类",sort:1,enabled:true}],assignments:[{productId:"P1",categoryId:"C1"}]},candidates:[item("P1"),item("P2")]};
describe("preferred publication batch",()=>{
 it("previews all selected items and explains missing category and source",()=>{
  const p=previewPreferredPublication(book,sources,"publish",["P1","P2","P3"]);
  expect(p.lines[0].issues).toEqual([]);
  expect(p.lines[1].issues).toContain("请先配置启用的商品品类");
  expect(p.lines[2].issues).toContain("缺少唯一可核验的商品发布来源");
 });
 it("executes eligible rows only and leaves failed rows unchanged",()=>{
  const p=previewPreferredPublication(book,sources,"publish",["P1","P2"]);
  const r=executePreferredPublication(book,sources,p);
  expect(r.results.map(x=>x.status)).toEqual(["success","blocked"]);
  expect(r.book.rows.map(x=>x.productId)).toEqual(["P1"]);
  expect(book.rows).toEqual([]);
  expect(r.book.revision).toBe(1);
 });
 it("rejects stale book and changed source before writing",()=>{
  const p=previewPreferredPublication(book,sources,"publish",["P1"]);
  expect(()=>executePreferredPublication({...book,revision:1},sources,p)).toThrow("重新预检");
  const changed={...sources,candidates:[{...item("P1"),productVersion:"V2"}]};
  const r=executePreferredPublication(book,changed,p);
  expect(r.results[0].status).toBe("blocked");expect(r.book).toBe(book);
 });
 it("supports withdrawal and deliberate republication",()=>{
  const p=executePreferredPublication(book,sources,previewPreferredPublication(book,sources,"publish",["P1"])).book;
  const w=executePreferredPublication(p,sources,previewPreferredPublication(p,sources,"withdraw",["P1","P2"]));
  expect(w.results.map(x=>x.status)).toEqual(["success","blocked"]);
  expect(w.book.rows[0].status).toBe("withdrawn");
  const r=executePreferredPublication(w.book,sources,previewPreferredPublication(w.book,sources,"publish",["P1"]));
  expect(r.book.rows[0]).toMatchObject({status:"published",revision:3});
 });
 it("rejects duplicates and ambiguous candidates",()=>{
  expect(()=>previewPreferredPublication(book,sources,"publish",["P1","P1"])).toThrow();
  const p=previewPreferredPublication(book,{...sources,candidates:[item("P1"),item("P1")]},"publish",["P1"]);
  expect(p.lines[0].issues).toHaveLength(1);
 });
});
