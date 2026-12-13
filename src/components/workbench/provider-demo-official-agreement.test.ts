import {describe,it,expect,beforeEach,vi} from "vitest";
import {fixedCatalogDemoSnapshot,purchaseExecutor,platformMayFulfill,supplierMayFulfill} from "./showcase-procurement-model";
import {officialApprovalKey,officialCheckoutAgreement,verifyPinnedOfficialAgreement,approvedPartnerRoute,validateOfficialCompatibility,newPreferredPartnerAgreementId} from "./provider-demo-official-agreement";
import {demoReturnWarehouse} from "./provider-demo-aftercare";
import {readDemoSettlementSources} from "./provider-demo-settlement";
import {appendRefundAdjustments,closeSettlement,emptySettlementBook} from "@/lib/workbench/provider-settlement";
vi.mock("./store-binding-demo",async(importOriginal)=>({...await importOriginal<typeof import("./store-binding-demo")>(),readDemoStoreBindings:()=>[{id:"STORE",ownerMemberId:"admin",region:"美国站"}]}));
const draftKey="shuomi:admin-supply-agreements-demo-v1";
const s=()=>fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-001","SMYX-001-BK-M","美国",2)!;
function fixture(){
 const p=s(),rates={labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}};
 return {p,v:{linkId:"legacy:DEMO-SHUOMI-WH-YIWU",supplierId:"DEMO-SUP-A",skuId:p.skuId,productId:p.productId,version:1,supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/p.price.quantity,rates}};
}
let storage:Map<string,string>;
beforeEach(()=>{storage=new Map();vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});});
function save(v:ReturnType<typeof fixture>["v"]){storage.set(draftKey,JSON.stringify({schema:1,versions:[v]}));storage.set(officialApprovalKey,JSON.stringify([{skuId:v.skuId,productId:v.productId,version:v.version,approvedAt:"2026-12-09T00:00:00Z"}]));}
describe("compatible official warehouse checkout",()=>{
 it("does not activate draft configuration without explicit approval",()=>{const {p,v}=fixture();storage.set(draftKey,JSON.stringify({schema:1,versions:[v]}));expect(officialCheckoutAgreement(p,10)).toBeUndefined()});
 it("pins the approved agreement to an unchanged original checkout and survives withdrawal of approval",()=>{const {p,v}=fixture();save(v);const approved=officialCheckoutAgreement(p,10)!;expect(approved.totalCents).toBe(p.totalCents);expect(approved.allocation.executorCents).toBe(0);expect(approved.agreementVersion).toBe(1);storage.delete(officialApprovalKey);expect(officialCheckoutAgreement(p,10)).toBeUndefined();expect(()=>verifyPinnedOfficialAgreement({...p,officialAgreement:approved},10)).not.toThrow()});
 it("rejects changed price, additional service fees, mismatched warehouse, and insufficient stock",()=>{const {p,v}=fixture();save({...v,customerCents:v.customerCents+1});expect(()=>officialCheckoutAgreement(p,10)).toThrow();save({...v,rates:{...v.rates,dispatch:{basis:"unit",sale:100,settlement:0}}});expect(()=>officialCheckoutAgreement(p,10)).toThrow();save(v);expect(()=>officialCheckoutAgreement(p,1)).toThrow();expect(()=>officialCheckoutAgreement({...p,warehouse:{...p.warehouse!,id:"other"}},10)).toThrow()});
});

describe("existing self warehouse execution routing",()=>{
 function self(mode:"platform"|"delegated"){
  const p=fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-002","SMYX-002-BK-M","英国",2)!;
  const rates={labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}};
  const linkId=mode==="platform"?"LINK-STATIONED":"legacy:DEMO-SUP-A-WH",v={linkId,supplierId:"DEMO-SUP-A",skuId:p.skuId,productId:p.productId,version:1,supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/p.price.quantity,rates};
  save(v);
  storage.set(draftKey,JSON.stringify({schema:1,versions:[v],links:[{id:linkId,supplierId:"DEMO-SUP-A",warehouseId:"DEMO-SUP-A-WH",mode:"platform",executorId:"platform"}]}));
  return {p,v};
 }
 it("keeps supplier fulfillment for the original self warehouse agreement",()=>{
  const {p}=self("delegated"),a=officialCheckoutAgreement(p,10)!;
  expect(a.warehouseKind).toBe("supplier");expect(a.mode).toBe("delegated");
  const o={providerPurchase:{...p,officialAgreement:a}};
  expect(supplierMayFulfill(o)).toBe(true);expect(platformMayFulfill(o)).toBe(false);
 });
 it("routes stationed execution to platform while preserving self warehouse stock identity",()=>{
  const {p}=self("platform"),a=officialCheckoutAgreement(p,10)!;
  expect(a.warehouseId).toBe("DEMO-SUP-A-WH");expect(a.mode).toBe("platform");
  const o={providerPurchase:{...p,officialAgreement:a}};
  expect(platformMayFulfill(o)).toBe(true);expect(supplierMayFulfill(o)).toBe(false);
  storage.delete(officialApprovalKey);
  expect(purchaseExecutor(o)).toBe("platform");expect(purchaseExecutor({providerPurchase:p})).toBe("supplier");
  expect(purchaseExecutor({providerPurchase:{...p,officialAgreement:{...a,executorId:"other"}}})).toBeUndefined();
 });
 it("rejects unconnected warehouse and excess external service costs",()=>{
  const {p,v}=self("platform");
  storage.set(draftKey,JSON.stringify({schema:1,versions:[v],links:[{id:v.linkId,supplierId:"DEMO-SUP-A",warehouseId:"OTHER",mode:"platform",executorId:"platform"}]}));
  expect(()=>officialCheckoutAgreement(p,10)).toThrow();
  const a=self("delegated");
  save({...a.v,rates:{...a.v.rates,labeling:{basis:"unit",sale:a.v.rates.labeling.sale,settlement:a.v.rates.labeling.sale+1}}});
  expect(()=>officialCheckoutAgreement(a.p,10)).toThrow();
  save({...a.v,rates:{...a.v.rates,labeling:{basis:"unit",sale:a.v.rates.labeling.sale,settlement:1}}});
  const priced=officialCheckoutAgreement(a.p,10)!;expect(priced.totalCents).toBe(a.p.totalCents);expect(priced.fulfillment.serviceSettlementCents).toBe(2);expect(priced.executorRefundPolicy).toBe("proportional-cumulative-v1");
 });
});

describe("compatible third-party warehouse approval",()=>{
 it("pins an approved partner route without granting supplier or platform fulfillment",()=>{
  const {p,v}=fixture(),linkId="LINK-PARTNER";
  save({...v,linkId});
  storage.set(draftKey,JSON.stringify({schema:1,versions:[{...v,linkId}],links:[{id:linkId,supplierId:"DEMO-SUP-A",warehouseId:"W3",mode:"delegated",executorId:"PARTNER-X"}]}));
  storage.set("shuomi:admin-warehouse-registry-demo-v1",JSON.stringify([{id:"W3",kind:"partner",name:"合作仓",executor:"delegated",owner:"合作方",address:"仓库地址",contact:"联系人"}]));
  const route=approvedPartnerRoute(p.price.providerId,p.ownerMemberId,p.productId,p.skuId)!;
  const snapshot={...p,warehouse:route.warehouse};
  const a=officialCheckoutAgreement(snapshot,10)!;
  expect(a.warehouseKind).toBe("partner");expect(a.executorId).toBe("PARTNER-X");expect(a.totalCents).toBe(p.totalCents);
  const order={providerPurchase:{...snapshot,officialAgreement:a}};
  expect(purchaseExecutor(order)).toBe("partner");expect(platformMayFulfill(order)).toBe(false);expect(supplierMayFulfill(order)).toBe(false);
  expect(()=>officialCheckoutAgreement(snapshot,1)).toThrow();
  storage.delete(officialApprovalKey);
  expect(approvedPartnerRoute(p.price.providerId,p.ownerMemberId,p.productId,p.skuId)).toBeUndefined();
  expect(purchaseExecutor(order)).toBe("partner");
 });
});


describe("newly reviewed product partner agreement snapshot",()=>{
 function candidate(){
  const {p,v}=fixture(),productId="OWN-DEMO-P",skuId="NEW-SKU",applicationId="APP-NEW",linkId="LINK-NEW",supplierId="SM-ENT-000001";
  const snapshot={...p,productId,skuId,applicationId,price:{...p.price,itemId:"P:1"},warehouse:{kind:"partner" as const,id:"W3",name:"合作仓",revision:"DEMO-PARTNER:"+linkId}};
  const agreement={id:newPreferredPartnerAgreementId(linkId,applicationId,productId,skuId),version:1,status:"approved" as const,providerAccountId:supplierId,supplierId,productId,skuId,warehouseId:"W3",warehouseKind:"partner" as const,mode:"delegated" as const,executorId:"PARTNER-X",supplierCents:v.supplierCents,customerCents:v.customerCents,rates:Object.fromEntries(Object.entries(v.rates).map(([k,value])=>[k,{...value,basis:"unit" as const}])) as Parameters<typeof validateOfficialCompatibility>[0]["rates"]};
  return {snapshot,agreement};
 }
 it("preserves the original amount and verifies the pinned source without mutable approval state",()=>{
  const {snapshot,agreement}=candidate();
  const pinned=validateOfficialCompatibility(agreement,snapshot,10);
  expect(pinned.totalCents).toBe(snapshot.totalCents);
  const p={...snapshot,officialAgreement:pinned};
  expect(()=>verifyPinnedOfficialAgreement(p,2)).not.toThrow();
  expect(purchaseExecutor({providerPurchase:p})).toBe("partner");
  expect(supplierMayFulfill({providerPurchase:p})).toBe(false);
  expect(platformMayFulfill({providerPurchase:p})).toBe(false);
  expect(officialCheckoutAgreement(snapshot,10)).toBeUndefined();
 });
 it("uses only the approved application and matching configuration version for a new partner checkout",()=>{
  const {snapshot,agreement}=candidate(),linkId="LINK-NEW";
  const v={...agreement,linkId,applicationId:snapshot.applicationId};
  storage.set(draftKey,JSON.stringify({schema:1,versions:[v],links:[{id:linkId,supplierId:agreement.supplierId,warehouseId:"W3",mode:"delegated",executorId:"PARTNER-X"}]}));
  storage.set("shuomi:admin-warehouse-registry-demo-v1",JSON.stringify([{id:"W3",kind:"partner",name:"合作仓",executor:"delegated",owner:"合作方",address:"仓库地址",contact:"联系人"}]));
  expect(officialCheckoutAgreement(snapshot,10)).toBeUndefined();
  storage.set(officialApprovalKey,JSON.stringify([{productId:snapshot.productId,skuId:snapshot.skuId,applicationId:snapshot.applicationId,version:1,approvedAt:"2026-12-13T00:00:00Z"}]));
  expect(approvedPartnerRoute(snapshot.price.providerId,snapshot.ownerMemberId,snapshot.productId,snapshot.skuId,snapshot.applicationId)?.warehouse.id).toBe("W3");
  const pinned=officialCheckoutAgreement(snapshot,10)!;
  expect(pinned.agreementId).toBe(agreement.id);
  expect(pinned.totalCents).toBe(snapshot.totalCents);
  expect(()=>officialCheckoutAgreement({...snapshot,applicationId:"OTHER"},10)).toThrow();
  expect(()=>officialCheckoutAgreement(snapshot,1)).toThrow();
  storage.delete(officialApprovalKey);
  expect(officialCheckoutAgreement(snapshot,10)).toBeUndefined();
  expect(()=>verifyPinnedOfficialAgreement({...snapshot,officialAgreement:pinned},2)).not.toThrow();
 });
 it("routes a paid completed return only to the pinned partner warehouse after approval withdrawal",()=>{
  const {snapshot,agreement}=candidate();
  const pinned=validateOfficialCompatibility(agreement,snapshot,10);
  const p={...snapshot,officialAgreement:pinned};
  const scope={organizationId:snapshot.price.providerId,memberId:snapshot.ownerMemberId};
  const source={kind:"preferred" as const,id:"PO",storeId:"STORE",originalId:"ORDER"};
  const key="shuomi:demo-orders:"+scope.organizationId+":STORE";
  const order={id:"ORDER",storeId:"STORE",purchaseId:"PO",supplyProductId:p.productId,supplySkuId:p.skuId,fulfillmentSource:"硕米优选",purchaseStatus:"已完成",stage:4,shippedAt:"2026-12-13T00:00:00Z",providerPurchase:p,purchaseAmountCny:p.totalCents/100,purchaseCost:{currency:"CNY",quantity:p.price.quantity,country:p.delivery.country,total:p.totalCents/100},purchasePayment:{id:"PO",method:"微信支付",paidAt:"2026-12-13T00:00:00Z",amountCny:p.totalCents/100,status:"模拟支付成功",demo:true}};
  const saveOrder=(value:unknown)=>storage.set(key,JSON.stringify([value]));
  storage.delete(officialApprovalKey);
  saveOrder(order);
  expect(demoReturnWarehouse(scope,source)).toEqual({kind:"partner",id:"W3",productId:p.productId,skuId:p.skuId});
  expect(demoReturnWarehouse(scope,{...source,originalId:"OTHER"})).toBeUndefined();
  for(const value of [{...order,shippedAt:undefined},{...order,purchaseStatus:"运输中"},{...order,purchasePayment:undefined},{...order,fulfillmentSource:"商家自有商品"},{...order,providerPurchase:{...p,warehouse:{...p.warehouse,id:"OTHER"}}},{...order,providerPurchase:{...p,applicationId:"OTHER"}}]){
   saveOrder(value);expect(demoReturnWarehouse(scope,source)).toBeUndefined();
  }
 });
 it("retains a closed paid partner purchase for negative supplier settlement without reopening it",()=>{
  vi.stubGlobal("window",{});
  const {snapshot,agreement}=candidate(),at="2026-12-13T00:00:00Z";
  const p={...snapshot,officialAgreement:validateOfficialCompatibility(agreement,snapshot,10)};
  const scope={organizationId:p.price.providerId,memberId:p.ownerMemberId};
  const source={kind:"preferred" as const,id:"PO",storeId:"STORE",originalId:"ORDER"};
  const key="shuomi:demo-orders:"+scope.organizationId+":STORE";
  const order={id:"ORDER",storeId:"STORE",purchaseId:"PO",supplyProductId:p.productId,supplySkuId:p.skuId,fulfillmentSource:"硕米优选",purchaseStatus:"已完成",stage:4,shippedAt:at,purchaseCompletedAt:at,providerPurchase:p,purchaseAmountCny:p.totalCents/100,purchaseCost:{currency:"CNY",quantity:p.price.quantity,country:p.delivery.country,total:p.totalCents/100},purchasePayment:{id:"PO",method:"微信支付",paidAt:at,amountCny:p.totalCents/100,status:"模拟支付成功",demo:true}};
  const terms={days:0,note:"演示协议",at},input={id:"SET-1",cutoff:at,now:at};
  storage.set(key,JSON.stringify([order]));
  const original=closeSettlement(emptySettlementBook(scope.organizationId,"preferred","CNY"),readDemoSettlementSources(scope,"preferred",terms),input);
  expect(original.statements[0].payableCents).toBe(p.price.supplierCents);
  storage.set(key,JSON.stringify([{...order,purchaseStatus:"已关闭"}]));
  storage.set("shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin",JSON.stringify([{id:"R",source,status:"completed",reason:"已确认退款",paymentReference:"REFUND-DEMO-R",approvedCents:100,supplierCents:60,refundAt:at}]));
  const sources=readDemoSettlementSources(scope,"preferred",terms);
  expect(sources[0].order).toMatchObject({id:"PO",fulfillment:"pending",refunds:[{id:"R",supplierCents:60}]});
  const adjusted=appendRefundAdjustments(original,sources,at);
  expect(adjusted.lines.at(-1)).toMatchObject({kind:"refund_adjustment",amountCents:-60});
  expect(appendRefundAdjustments(adjusted,sources,at)).toBe(adjusted);
  expect(adjusted.statements[0]).toEqual(original.statements[0]);
  storage.set(key,JSON.stringify([{...order,providerPurchase:{...p,officialAgreement:undefined}}]));
  expect(()=>readDemoSettlementSources(scope,"preferred",terms)).toThrow("合作仓结算缺少原成交协议");
  storage.set(key,JSON.stringify([order,{...order,id:"OTHER"}]));
  expect(()=>readDemoSettlementSources(scope,"preferred",terms)).toThrow("采购结算编号重复");
 });
 it("rejects changed application, SKU source, supplier, executor, warehouse, price and stock",()=>{
  const {snapshot,agreement}=candidate();
  for(const s of [{...snapshot,applicationId:"OTHER"},{...snapshot,price:{...snapshot.price,itemId:"OTHER:1"}},{...snapshot,skuId:"OTHER"},{...snapshot,warehouse:{...snapshot.warehouse,revision:"DEMO-PARTNER:OTHER"}}])expect(()=>validateOfficialCompatibility(agreement,s,10)).toThrow();
  for(const a of [{...agreement,supplierId:"OTHER"},{...agreement,executorId:agreement.supplierId},{...agreement,warehouseId:"OTHER"},{...agreement,customerCents:agreement.customerCents+1},{...agreement,status:"draft" as const}])expect(()=>validateOfficialCompatibility(a,snapshot,10)).toThrow();
  expect(()=>validateOfficialCompatibility(agreement,snapshot,1)).toThrow();
 });
});
