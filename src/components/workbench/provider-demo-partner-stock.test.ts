import {beforeEach,describe,expect,it,vi} from "vitest";
import {partnerPurchaseInventory,partnerCatalogInventory,partnerInboundKey,readPartnerStockProjection,syncPartnerStockProjection,partnerStockProjectionKey} from "./provider-demo-partner-stock";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import {officialApprovalKey,newPreferredPartnerAgreementId,validateOfficialCompatibility} from "./provider-demo-official-agreement";
import {fixedCatalogDemoSnapshot} from "./showcase-procurement-model";
import {quoteApprovedPurchase,type PurchaseAgreement} from "@/lib/workbench/provider-purchase-agreement";
const {cases,commerce,approvedCatalog}=vi.hoisted(()=>({cases:vi.fn(),commerce:vi.fn(),approvedCatalog:vi.fn()}));
vi.mock("./preferred-application-store",async(importOriginal)=>({...await importOriginal<typeof import("./preferred-application-store")>(),readDemoSelectedCatalog:approvedCatalog}));
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>[{id:"STORE",ownerMemberId:"admin",region:"美国站"}]}));
vi.mock("./provider-demo-aftercare",()=>({readAftercare:cases,readAftercareOrder:commerce,sameSource:(a:Record<string,unknown>,b:Record<string,unknown>)=>a.kind===b.kind&&a.id===b.id&&a.storeId===b.storeId&&a.originalId===b.originalId}));
const org="SM-ENT-000001",member="admin",scope={warehouseId:"W",supplierId:"DEMO-SUP-A",productId:"SMYX-DEMO-001",skuId:"SMYX-001-BK-M"};
const orderKey="shuomi:demo-orders:"+org+":STORE";
const at="2026-12-09T00:00:00Z";
let storage:Map<string,string>;
function put(k:string,v:unknown){storage.set(k,JSON.stringify(v))}
function fixture(){
 const p=fixedCatalogDemoSnapshot(org,member,scope.productId,scope.skuId,"美国",2)!;
 const a:PurchaseAgreement={...scope,id:"LINK:"+scope.skuId,version:1,status:"approved",providerAccountId:org,warehouseKind:"partner",mode:"delegated",executorId:"EXEC",supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/2,rates:{labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}}};
 const pinned=quoteApprovedPurchase(a,{providerAccountId:org,supplierId:scope.supplierId,productId:scope.productId,skuId:scope.skuId,quantity:2,availableQuantity:10,expectedAgreementId:a.id,expectedVersion:1,freightCents:p.delivery.freightCents*2});
 const providerPurchase={...p,warehouse:{kind:"partner",id:"W",name:"合作仓",revision:"V1"},officialAgreement:pinned};
 const order={id:"ORDER",storeId:"STORE",purchaseId:"PO",supplyProductId:scope.productId,supplySkuId:scope.skuId,fulfillmentSource:"硕米优选",purchaseStatus:"待支付",stage:0,providerPurchase,purchaseAmountCny:p.totalCents/100,purchaseCost:{currency:"CNY",quantity:2,country:"美国",total:p.totalCents/100}};
 const payment={id:"PO",method:"微信支付",paidAt:at,amountCny:p.totalCents/100,status:"模拟支付成功",demo:true};
 return {order,payment};
}
beforeEach(()=>{
 storage=new Map();vi.stubGlobal("window",{});vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});
 cases.mockReset();cases.mockReturnValue([]);commerce.mockReset();commerce.mockReturnValue(null);approvedCatalog.mockReset();approvedCatalog.mockReturnValue([]);
 put("shuomi:admin-warehouse-registry-demo-v1",[{id:"W",kind:"partner"}]);
 put(partnerInboundKey,[{...scope,id:"I",reference:"REF",quantity:10,received:9,accepted:8,status:"已验收"}]);
});
describe("actual partner order stock projection",()=>{
 it("reserves the original pending and paid order and deducts dispatched stock",()=>{
  const {order,payment}=fixture();
  put(orderKey,[order]);expect(readPartnerStockProjection(org,member)?.rows[0].position).toMatchObject({onHand:8,reserved:2,available:6});
  put(orderKey,[{...order,purchaseStatus:"待发货",stage:1,purchasePayment:payment}]);expect(readPartnerStockProjection(org,member)?.rows[0].position.reserved).toBe(2);
  put(orderKey,[{...order,purchaseStatus:"运输中",stage:3,purchasePayment:payment,shippedAt:at}]);expect(readPartnerStockProjection(org,member)?.rows[0]).toMatchObject({position:{onHand:6,outbound:2,reserved:0},purchasable:false});
 });
 it("counts only confirmed sellable returns linked to the dispatched order",()=>{
  const {order,payment}=fixture();
  put(orderKey,[{...order,purchaseStatus:"已完成",stage:3,purchasePayment:payment,shippedAt:at}]);
  cases.mockReturnValue([{id:"R",kind:"return_refund",status:"admin_pending",source:{kind:"preferred",id:"PO",storeId:"STORE",originalId:"ORDER"},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:"W",productId:scope.productId,skuId:scope.skuId,received:2,sellable:1,at}}]);
  expect(readPartnerStockProjection(org,member)?.rows[0].position).toMatchObject({returned:1,onHand:7});
  cases.mockReturnValue([{id:"R",kind:"return_refund",source:{kind:"preferred",id:"PO",storeId:"STORE",originalId:"ORDER"},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:"OTHER",productId:scope.productId,skuId:scope.skuId,received:2,sellable:1,at}}]);
  expect(()=>readPartnerStockProjection(org,member)).toThrow();
 });
 it("releases cancelled unpaid stock and fails closed on invalid paid or pinned evidence",()=>{
  const {order,payment}=fixture();
  put(orderKey,[{...order,purchaseStatus:"已关闭"}]);expect(readPartnerStockProjection(org,member)?.rows[0].position.available).toBe(8);
  put(orderKey,[{...order,purchasePayment:{...payment,amountCny:0}}]);expect(()=>readPartnerStockProjection(org,member)).toThrow();
  put(orderKey,[{...order,providerPurchase:{...order.providerPurchase,officialAgreement:undefined}}]);syncPartnerStockProjection(org,member);
  expect(JSON.parse(storage.get(partnerStockProjectionKey)!)).toHaveProperty("error");
 });
});

describe("buyer catalog uses approved warehouse stock",()=>{
 const base=selectedCatalogFixtures.find(p=>p.id===scope.productId)!;
 const catalog={...base,skus:base.skus.map(s=>({...s,stock:99})),stock:base.skus.length*99};
 const stock=()=>partnerCatalogInventory(org,member,catalog);
 const selected=()=>stock().skus.find(s=>s.id===scope.skuId)!;
 function approve(){
  put(officialApprovalKey,[{productId:scope.productId,skuId:scope.skuId,version:1,approvedAt:at}]);
  put("shuomi:admin-supply-agreements-demo-v1",{schema:1,versions:[{productId:scope.productId,skuId:scope.skuId,version:1,supplierId:scope.supplierId,linkId:"LINK"}],links:[{id:"LINK",supplierId:scope.supplierId,warehouseId:"W",mode:"delegated",executorId:"EXEC"}]});
  put("shuomi:admin-warehouse-registry-demo-v1",[{id:"W",kind:"partner",executor:"delegated",name:"合作仓",owner:"合作方",address:"仓库地址",contact:"联系人"}]);
 }
 it("preserves original inventory without approval and projects only the approved SKU",()=>{
  expect(stock()).toEqual(catalog);
  approve();
  expect(selected().stock).toBe(8);
  expect(stock().stock).toBe((catalog.skus.length-1)*99+8);
  const {order}=fixture();put(orderKey,[order]);expect(selected().stock).toBe(6);
  expect(partnerCatalogInventory(org,"other",catalog)).toEqual(catalog);
 });
 it("does not substitute original stock when the approved partner receipt or route is missing",()=>{
  approve();put(partnerInboundKey,[]);expect(selected().stock).toBe(0);
  put("shuomi:admin-warehouse-registry-demo-v1",[]);expect(selected().stock).toBe(0);
  storage.delete(officialApprovalKey);expect(selected().stock).toBe(99);
 });
});

describe("newly reviewed partner inbound sources",()=>{
 const ownScope={warehouseId:"W",supplierId:org,productId:"OWN-DEMO-P",skuId:"NEW-SKU"};
 const application={applicationId:"APP-NEW",product:{sourceProductId:"P",skuCount:1,skuSnapshots:[{id:1,skuCode:"NEW-SKU",name:"新SKU",images:[]}]},supply:{skuPrices:{"P:1":{price:"10",quantity:"5"}}}};
 const receipt={...ownScope,id:"NEW-I",reference:"NEW-REF",applicationId:"APP-NEW",quantity:10,received:9,accepted:7,status:"已验收"};
 it("reads reviewed external inventory without enabling purchases or modifying the existing fixture stock",()=>{
  approvedCatalog.mockReturnValue([application]);
  const old=JSON.parse(storage.get(partnerInboundKey)!);
  put(partnerInboundKey,[...old,receipt]);
  const rows=readPartnerStockProjection(org,member)?.rows;
  expect(rows?.find(r=>r.productId===ownScope.productId)).toMatchObject({...ownScope,position:{opening:0,onHand:7,available:7},purchasable:false});
  expect(rows?.find(r=>r.productId===scope.productId)?.position.available).toBe(8);
  expect(partnerPurchaseInventory(org,member,"W",ownScope.productId,ownScope.skuId,undefined,"APP-NEW")?.available).toBe(7);
  expect(partnerPurchaseInventory(org,member,"W",ownScope.productId,ownScope.skuId)).toBeNull();
  expect(partnerPurchaseInventory(org,member,"W",ownScope.productId,ownScope.skuId,undefined,"OTHER")).toBeNull();
  expect(partnerPurchaseInventory(org,member,"OTHER",ownScope.productId,ownScope.skuId,undefined,"APP-NEW")).toBeNull();
 });
 it("keeps new reviewed product inventory separate throughout pending payment, payment, dispatch and accepted returns",()=>{
  approvedCatalog.mockReturnValue([application]);
  const old=JSON.parse(storage.get(partnerInboundKey)!);
  put(partnerInboundKey,[...old,receipt]);
  const {order,payment}=fixture(),original=order.providerPurchase;
  const snapshot={...original,applicationId:application.applicationId,productId:ownScope.productId,skuId:ownScope.skuId,price:{...original.price,itemId:"P:1"},warehouse:{...original.warehouse,kind:"partner" as const,revision:"DEMO-PARTNER:LINK-NEW"}};
  const a:PurchaseAgreement={...ownScope,id:newPreferredPartnerAgreementId("LINK-NEW",application.applicationId,ownScope.productId,ownScope.skuId),version:1,status:"approved",providerAccountId:org,warehouseKind:"partner",mode:"delegated",executorId:"EXEC",supplierCents:snapshot.price.supplierUnitCents,customerCents:snapshot.price.customerCents/2,rates:{labeling:{basis:"unit",sale:snapshot.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:snapshot.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:snapshot.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}}};
  const next={...order,supplyProductId:ownScope.productId,supplySkuId:ownScope.skuId,providerPurchase:{...snapshot,officialAgreement:validateOfficialCompatibility(a,snapshot,7)}};
  const position=(exclude?:{storeId:string;orderId:string;purchaseId:string})=>partnerPurchaseInventory(org,member,"W",ownScope.productId,ownScope.skuId,exclude,application.applicationId);
  const identity={storeId:"STORE",orderId:"ORDER",purchaseId:"PO"};
  put(orderKey,[next]);
  expect(position()).toMatchObject({onHand:7,reserved:2,available:5});
  expect(position(identity)?.available).toBe(7);
  const paid={...next,purchaseStatus:"待发货",stage:1,purchasePayment:payment};
  put(orderKey,[paid]);expect(position(identity)).toMatchObject({reserved:2,available:5});
  put(orderKey,[{...paid,purchaseStatus:"已完成",stage:4,shippedAt:at}]);
  expect(position()).toMatchObject({onHand:5,outbound:2,reserved:0,available:5});
  cases.mockReturnValue([{id:"NEW-R",kind:"return_refund",status:"admin_pending",source:{kind:"preferred",id:"PO",storeId:"STORE",originalId:"ORDER"},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:"W",productId:ownScope.productId,skuId:ownScope.skuId,received:2,sellable:1,at}}]);
  expect(position()).toMatchObject({onHand:6,returned:1,available:6});
  expect(partnerPurchaseInventory(org,member,"W",scope.productId,scope.skuId)?.available).toBe(8);
 });
 it("rejects missing or mismatched application, supplier, SKU and unreviewed source",()=>{
  approvedCatalog.mockReturnValue([application]);
  for(const patch of [{applicationId:undefined},{applicationId:"OTHER"},{supplierId:"OTHER"},{skuId:"OTHER"}]){
   put(partnerInboundKey,[{...receipt,...patch}]);expect(()=>readPartnerStockProjection(org,member)).toThrow("合作仓商品来源不存在");
  }
  put(partnerInboundKey,[receipt]);approvedCatalog.mockReturnValue([]);expect(()=>readPartnerStockProjection(org,member)).toThrow("合作仓商品来源不存在");
 });
});
