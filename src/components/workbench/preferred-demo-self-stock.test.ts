import {beforeEach,describe,expect,it,vi} from "vitest";
import {preferredSelfWarehouseInventory,preferredWarehouseInventory} from "./preferred-demo-self-stock";
import {quoteProviderOrder} from "@/lib/workbench/provider-commerce";
import {newPreferredPartnerAgreementId,validateOfficialCompatibility} from "./provider-demo-official-agreement";
import type {ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import type {PreferredProductSnapshot,PreferredSupply} from "./preferred-application-store";
const {aftercare,warehouse,replenishments}=vi.hoisted(()=>({aftercare:vi.fn(),warehouse:vi.fn(),replenishments:vi.fn()}));
vi.mock("./provider-demo-warehouse",()=>({approvedWarehouse:warehouse,apparelWarehouse:()=>({kind:"platform",id:"DEMO-SHUOMI-WH-YIWU",name:"硕米义乌演示仓",revision:"DEMO-WH-V1"}),readDemoReplenishmentsStrict:replenishments,replenishmentActive:(r:{status:string})=>["待硕米确认","待供应商发货","运输中","待入库验收"].includes(r.status),validWarehouse:(w:unknown)=>!!w}));
vi.mock("./preferred-application-store",()=>({preferredApprovedSkuId:(_p:unknown,k:string)=>k==="P:1"?"SKU-1":k}));
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>[{id:"A"},{id:"B"}]}));
vi.mock("./provider-demo-aftercare",()=>({readAftercare:aftercare,readAftercareOrder:()=>null,sameSource:(a:Record<string,unknown>,b:Record<string,unknown>)=>a.kind===b.kind&&a.id===b.id&&a.storeId===b.storeId&&a.originalId===b.originalId}));
const org="SM-ENT-000001",member="admin",productId="OWN-DEMO-P",skuId="SKU-1";
const w={kind:"supplier",id:"W1",name:"自有验收仓",revision:"DEMO-VERIFIED:W1"} as const;
const source={applicationId:"APP",product:{sourceProductId:"P",sku:"SKU-1",name:"验收商品",image:"/demo.png",category:"验收",batchId:"B",versionId:"V1",versionName:"V1",platform:"硕米",site:"自有商品库",description:"验收说明",skuCount:1,skuSnapshots:[{id:1,skuCode:"SKU-1",name:"验收规格",images:["/demo.png"]}]} satisfies PreferredProductSnapshot,supply:{stock:"5",moq:"1",dispatch:"3天",origin:"中国",pricing:"10",returns:"按规则",warehouseMode:"已验证自有仓",warehouseId:"W1",currency:"CNY",skuPrices:{"P:1":{price:"10",quantity:"5"}}} satisfies PreferredSupply};
const at="2026-12-01T00:00:00Z";
let values:Map<string,string>;
function put(store:string,rows:unknown){values.set("shuomi:demo-orders:"+org+":"+store,JSON.stringify(rows))}
function order(storeId:string,id:string,qty:number){
 const price=quoteProviderOrder({kind:"preferred",providerId:org,itemId:"P:1",currency:"CNY",quantity:qty,supplierUnitCents:1000,rules:{item:{id:"R",version:"V1",mode:"percent",basisPoints:2000,fixedCents:0,fixedBasis:"unit"}}});
 const delivery={warehouseCountry:"中国",country:"美国",method:"快递",transitDays:"3天",inspectionCents:0,packingCents:0,labelingCents:0,freightCents:100};
 const totalCents=price.customerCents+qty*100;
 return {id,storeId,stage:0,fulfillmentSource:"硕米优选",supplyProductId:productId,supplySkuId:skuId,purchaseId:"PO-"+id,purchaseStatus:"待支付",purchaseAmountCny:totalCents/100,purchaseCost:{currency:"CNY",country:"美国",quantity:qty,supplyPrice:12,inspection:0,packing:0,labeling:0,freight:1,total:totalCents/100},providerPurchase:{schema:1,applicationId:"APP",productId,skuId,price,delivery,deliveryCents:qty*100,totalCents,ownerMemberId:member,warehouse:w}};
}
const position=()=>preferredSelfWarehouseInventory(org,member,source,skuId);
beforeEach(()=>{values=new Map();vi.stubGlobal("window",{});vi.stubGlobal("localStorage",{getItem:(k:string)=>values.get(k)??null});warehouse.mockReset();warehouse.mockReturnValue(w);aftercare.mockReset();aftercare.mockReturnValue([]);replenishments.mockReset();replenishments.mockReturnValue([])});
describe("preferred self warehouse stock from actual procurement evidence",()=>{
 it("combines pending reservations from two stores and releases cancelled unpaid orders",()=>{
  const a=order("A","1",2),b=order("B","2",3);put("A",[a]);put("B",[b]);
  expect(position()).toMatchObject({opening:5,onHand:5,reserved:5,available:0,valid:true});
  expect(preferredSelfWarehouseInventory(org,member,source,skuId,{storeId:"A",orderId:"1",purchaseId:a.purchaseId})).toMatchObject({reserved:3,available:2});
  put("A",[{...a,purchaseStatus:"已关闭"}]);expect(position()).toMatchObject({reserved:3,available:2});
 });
 it("keeps paid stock occupied until shipment and only restores confirmed sellable return quantity",()=>{
  const a=order("A","1",2),payment={id:a.purchaseId,method:"微信支付",paidAt:at,amountCny:a.purchaseAmountCny,status:"模拟支付成功",demo:true};
  put("A",[{...a,purchaseStatus:"待发货",stage:1,purchasePayment:payment}]);expect(position()).toMatchObject({reserved:2,available:3,onHand:5});
  put("A",[{...a,purchaseStatus:"运输中",stage:3,shippedAt:at,purchasePayment:payment}]);expect(position()).toMatchObject({reserved:0,outbound:2,onHand:3,available:3});
  aftercare.mockReturnValue([{id:"RET",kind:"return_refund",source:{kind:"preferred",id:a.purchaseId,storeId:"A",originalId:a.id},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:w.id,productId,skuId,received:2,sellable:1,at}}]);
  expect(position()).toMatchObject({returned:1,onHand:4,available:4});
 });
 it("keeps original warehouse stock valid and untouched by an independently pinned partner order",()=>{
  const original=order("A","1",2),partnerOrder=order("B","2",3);
  const partnerWarehouse={kind:"partner",id:"P-WH",name:"合作仓",revision:"DEMO-PARTNER:LINK"} as const;
  const snapshot:ProviderPurchaseSnapshot={...partnerOrder.providerPurchase,schema:1,warehouse:partnerWarehouse};
  const officialAgreement=validateOfficialCompatibility({id:newPreferredPartnerAgreementId("LINK","APP",productId,skuId),version:1,status:"approved",providerAccountId:org,supplierId:org,productId,skuId,warehouseId:partnerWarehouse.id,warehouseKind:"partner",mode:"delegated",executorId:"EXEC-X",supplierCents:1000,customerCents:1200,rates:{labeling:{basis:"unit",sale:0,settlement:0},inspection:{basis:"unit",sale:0,settlement:0},packing:{basis:"unit",sale:0,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}}},snapshot,3);
  const p={...snapshot,officialAgreement},payment={id:partnerOrder.purchaseId,method:"微信支付",paidAt:at,amountCny:partnerOrder.purchaseAmountCny,status:"模拟支付成功",demo:true};
  put("A",[original]);
  put("B",[{...partnerOrder,providerPurchase:p}]);
  expect(position()).toMatchObject({valid:true,onHand:5,reserved:2,available:3});
  put("B",[{...partnerOrder,providerPurchase:p,purchaseStatus:"待发货",stage:2,purchasePayment:payment}]);
  expect(position()).toMatchObject({valid:true,onHand:5,reserved:2,available:3});
  put("B",[{...partnerOrder,providerPurchase:p,purchaseStatus:"已完成",stage:4,shippedAt:at,purchasePayment:payment}]);
  aftercare.mockReturnValue([{id:"R",kind:"return_refund",source:{kind:"preferred",id:partnerOrder.purchaseId,storeId:"B",originalId:"2"},received:true,returnQuantity:3,inventoryReceipt:{warehouseId:partnerWarehouse.id,productId,skuId,received:3,sellable:3,at}}]);
  expect(position()).toMatchObject({valid:true,onHand:5,returned:0,outbound:0,reserved:2,available:3});
  put("B",[{...partnerOrder,providerPurchase:{...snapshot,officialAgreement:undefined}}]);
  expect(position()).toMatchObject({valid:false,available:0});
  put("B",[{...partnerOrder,providerPurchase:{...p,warehouse:{...partnerWarehouse,id:"OTHER"}}}]);
  expect(position()).toMatchObject({valid:false,available:0});
 });
 it("rejects unverifiable warehouse, over-reservation and mismatched order snapshots",()=>{
  warehouse.mockReturnValueOnce(undefined);expect(position()).toBeNull();
  expect(preferredSelfWarehouseInventory(org,"other",source,skuId)).toBeNull();
  put("A",[order("A","1",6)]);expect(position()).toMatchObject({valid:false,available:0});
  const a=order("A","1",2);put("A",[{...a,providerPurchase:{...a.providerPurchase,warehouse:{...w,id:"OTHER"}}}]);expect(position()).toMatchObject({valid:false,available:0});
  put("A",{"corrupt":true});expect(position()).toMatchObject({valid:false,available:0});
 });
});

describe("new preferred platform warehouse inventory",()=>{
 const platformWarehouse={kind:"platform",id:"DEMO-SHUOMI-WH-YIWU",name:"硕米义乌演示仓",revision:"DEMO-WH-V1"} as const;
 const platformSource={...source,supply:{...source.supply,warehouseMode:"硕米仓库" as const,supplyKind:"现货" as const}};
 const stock=()=>preferredWarehouseInventory(org,member,platformSource,skuId);
 const batch={productId,source:{applicationId:"APP",productName:"验收商品",skuIds:[skuId]},warehouse:platformWarehouse,lines:[{sku:skuId,quantity:10}]};
 it("starts at zero, ignores in-transit declarations and uses only accepted receipts",()=>{
  expect(stock()).toMatchObject({opening:0,accepted:0,available:0,valid:true});
  replenishments.mockReturnValue([{...batch,status:"运输中"}]);
  expect(stock()).toMatchObject({accepted:0,incoming:10,available:0});
  replenishments.mockReturnValue([{...batch,status:"已入库",accepted:[{sku:skuId,quantity:7}]}]);
  expect(stock()).toMatchObject({accepted:7,onHand:7,available:7,incoming:0});
  const a=order("A","1",3),p={...a.providerPurchase,warehouse:platformWarehouse};
  put("A",[{...a,providerPurchase:p}]);
  expect(stock()).toMatchObject({reserved:3,available:4});
  const payment={id:a.purchaseId,method:"微信支付",paidAt:at,amountCny:a.purchaseAmountCny,status:"模拟支付成功",demo:true};
  put("A",[{...a,providerPurchase:p,purchaseStatus:"运输中",stage:3,shippedAt:at,purchasePayment:payment}]);
  expect(stock()).toMatchObject({accepted:7,reserved:0,outbound:3,onHand:4,available:4});
 });
 it("blocks ambiguous application lineage and corrupted inbound ledger",()=>{
  replenishments.mockReturnValue([{...batch,source:{...batch.source,applicationId:"OTHER"},status:"已入库",accepted:[{sku:skuId,quantity:7}]}]);
  expect(stock()).toMatchObject({valid:false,available:0});
  replenishments.mockImplementation(()=>{throw Error("corrupt")});
  expect(stock()).toMatchObject({valid:false,available:0});
 });
});
