import {describe,it,expect} from "vitest";
import {type SelectedCategoryState} from "./selected-category-contract";
import {preferredPublicationIssues,preferredPublicationFingerprint,publishPreferredProduct,withdrawPreferredProduct,isPreferredProductPublished,type PreferredPublicationCandidate} from "./preferred-publication-contract";
const categories:SelectedCategoryState={revision:1,categories:[{id:"C1",name:"自定义品类",sort:1,enabled:true}],assignments:[{productId:"P1",categoryId:"C1"}]};
const candidate:PreferredPublicationCandidate={productId:"P1",supplierId:"S1",applicationId:"A1",applicationVersion:"AV1",approved:true,supplierEligible:true,optimizationComplete:true,productVersion:"V1",name:"商品",description:"商品资料",images:["image"],approvedSkuIds:["SKU1","SKU2"],skus:["SKU1","SKU2"].map(skuId=>({skuId,supplierId:"S1",warehouseId:"W1",supplierCents:1000,customerCents:1250,pricingVersion:"PRICE1",inventoryVersion:"INV1",available:0,fulfillmentVersion:"F1",fulfillmentApproved:true,deliveryCountries:["美国"]}))};
const token=()=>preferredPublicationFingerprint(candidate,categories);
describe("explicit preferred publication lifecycle",()=>{
 it("does not treat approval or pricing alone as publication",()=>{
  expect(isPreferredProductPublished(undefined,"P1","V1")).toBe(false);
  expect(preferredPublicationIssues(candidate,categories)).toEqual([]);
 });
 it("requires approval, eligible supplier, optimization, materials and category",()=>{
  for(const patch of [{approved:false},{supplierEligible:false},{optimizationComplete:false},{images:[]},{description:""},{applicationVersion:""}]){
   expect(preferredPublicationIssues({...candidate,...patch},categories).length).toBeGreaterThan(0);
  }
  expect(()=>publishPreferredProduct(undefined,candidate,{...categories,assignments:[]},0,token())).toThrow("品类");
 });
 it("rejects missing, duplicated and unapproved SKU identities",()=>{
  for(const skus of [[candidate.skus[0]],[candidate.skus[0],candidate.skus[0]],[candidate.skus[0],{...candidate.skus[1],skuId:"OTHER"}]]){
   expect(preferredPublicationIssues({...candidate,skus},categories)).toContain("SKU与审核版本不一致");
  }
 });
 it("requires verified prices, inventory source and fulfillment for every SKU",()=>{
  for(const patch of [{customerCents:999},{supplierId:"OTHER"},{pricingVersion:""},{inventoryVersion:""},{available:-1},{warehouseId:""},{fulfillmentApproved:false},{deliveryCountries:[]}]){
   const next={...candidate,skus:[candidate.skus[0],{...candidate.skus[1],...patch}]};
   expect(preferredPublicationIssues(next,categories).length).toBeGreaterThan(0);
   expect(()=>publishPreferredProduct(undefined,next,categories,0,token())).toThrow();
  }
 });
 it("blocks changes after confirmation including price, stock and category migration",()=>{
  for(const patch of [{customerCents:1300},{available:2},{fulfillmentVersion:"F2"}]){
   expect(()=>publishPreferredProduct(undefined,{...candidate,skus:[{...candidate.skus[0],...patch},candidate.skus[1]]},categories,0,token())).toThrow("重新确认");
  }
  const next={...categories,categories:[...categories.categories,{id:"C2",name:"另一类",sort:2,enabled:true}],assignments:[{productId:"P1",categoryId:"C2"}]};
  expect(()=>publishPreferredProduct(undefined,candidate,next,0,token())).toThrow("重新确认");
 });
 it("allows verified zero inventory, publishes explicitly and is idempotent",()=>{
  const p=publishPreferredProduct(undefined,candidate,categories,0,token());
  expect(p).toMatchObject({productId:"P1",status:"published",revision:1,categoryId:"C1",productVersion:"V1"});
  expect(isPreferredProductPublished(p,"P1","V1")).toBe(true);
  expect(isPreferredProductPublished(p,"P1","V2")).toBe(false);
  expect(publishPreferredProduct(p,candidate,categories,1,token())).toBe(p);
  expect(()=>publishPreferredProduct(p,candidate,categories,0,token())).toThrow("状态已变化");
 });
 it("withdraws only catalog visibility and preserves prior snapshots",()=>{
  const p=publishPreferredProduct(undefined,candidate,categories,0,token()),order=structuredClone({productId:p.productId,price:candidate.skus[0].customerCents,version:p.productVersion});
  const w=withdrawPreferredProduct(p,1);
  expect(w.status).toBe("withdrawn");expect(w.revision).toBe(2);
  expect(isPreferredProductPublished(w,"P1","V1")).toBe(false);
  expect(p.status).toBe("published");expect(order.price).toBe(1250);
  expect(withdrawPreferredProduct(w,2)).toBe(w);
  expect(()=>withdrawPreferredProduct(w,1)).toThrow();
  expect(publishPreferredProduct(w,candidate,categories,2,token()).revision).toBe(3);
 });
});
