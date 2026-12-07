/** Local demonstration only. Fixture stock is the opening balance; accepted
 * warehouse receipts and source-linked procurement records are the ledger. */
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {readDemoStoreBindings} from "./store-binding-demo";
import {enrichApparelPurchase,linkHistoricalApparelDemo,isPaidProviderPurchase,purchaseWarehouse,purchaseStatusOf,type ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {readDemoSelectedCatalog,preferredApprovedSkuId} from "./preferred-application-store";
import {approvedPlatformSupply,approvedInboundPosition,approvedWarehouse,apparelWarehouse,demoInboundAccepted,readDemoReplenishments,replenishmentActive} from "./provider-demo-warehouse";
import {readAftercare,sameSource,readAftercareOrder,refundableCents} from "./provider-demo-aftercare";
import type {Order} from "./stores/showcase-order-demo";
import {readSkuOperationsStrict,validWarehouseOperationScope,activeSkuStop,skuOperationKey,validAddress,readDispatchRate,quoteDispatchFee,type SkuOperation,type Address} from "./provider-demo-sku-operations";
export const demoInventoryLock="shuomi:demo-apparel-inventory-v1:SM-ENT-000001:admin:write";
export type InventoryPosition={opening:number;accepted:number;returned:number;outbound:number;adjustments:number;onHand:number;reserved:number;available:number;incoming:number;valid:boolean};
const adjustmentsKey="shuomi:demo-self-warehouse-adjustments-v1:SM-ENT-000001:admin";
export const inventoryChanged="shuomi:demo-apparel-inventory-changed";
type StockAdjustment={id:string;productId:"SMYX-DEMO-002";skuId:string;warehouseId:"DEMO-SUP-A-WH";before:number;after:number;delta:number;reason:string;at:string};
function readAdjustments():StockAdjustment[]{
 const rows=JSON.parse(localStorage.getItem(adjustmentsKey)||"[]");
 const product=selectedCatalogFixtures.find(p=>p.id==="SMYX-DEMO-002");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&r.productId==="SMYX-DEMO-002"&&r.warehouseId==="DEMO-SUP-A-WH"&&product?.skus.some(s=>s.id===r.skuId)&&Number.isSafeInteger(r.before)&&r.before>=0&&Number.isSafeInteger(r.after)&&r.after>=0&&r.after<=100000&&r.delta===r.after-r.before&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.at==="string"))throw Error("自有仓库存流水异常");
 return rows;
}
export function readSelfWarehouseAdjustments(org:string,member:string){if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return [];try{return readAdjustments()}catch{return []}}
export async function updateSelfWarehouseStock(org:string,member:string,productId:string,skuId:string,expectedOnHand:number,actual:number,reason:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-002"||apparelWarehouse(productId)?.kind!=="supplier"||!navigator.locks?.request)throw Error("仅认证自有演示仓允许更新库存");
 reason=reason.trim();if(!Number.isSafeInteger(actual)||actual<0||actual>100000||!reason||reason.length>500)throw Error("请输入有效库存与变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readAdjustments(),pos=apparelInventory(org,member,productId,skuId);
  if(!pos||!pos.valid||pos.onHand!==expectedOnHand)throw Error("库存已变化或待核实，请重新打开商品");
  if(actual<pos.reserved)throw Error("实际库存不能低于已占用数量，请先处理相关订单");
  if(actual===pos.onHand)throw Error("库存数量没有变化");
  const row:StockAdjustment={id:"STOCK-DEMO-"+crypto.randomUUID(),productId:"SMYX-DEMO-002",skuId,warehouseId:"DEMO-SUP-A-WH",before:pos.onHand,after:actual,delta:actual-pos.onHand,reason,at:new Date().toISOString()};
  localStorage.setItem(adjustmentsKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
export const warehouseReturnKey="shuomi:demo-warehouse-return-v1:SM-ENT-000001:admin";
export type WarehouseReturn={id:string;productId:string;applicationId?:string;skuId:string;quantity:number;reason:string;destination:string;recipient?:string;phone?:string;createdAt:string;status:"待审核"|"待仓库退货"|"已退仓"|"已驳回";note?:string;carrier?:string;tracking?:string;shippedAt?:string};
const warehouseReturnSku=/^SMYX-001-(BK|WH)-(M|L)$/;
function platformOperationScope(org:string,member:string,productId:string,skuIds:readonly string[]){
 if(org!=="SM-ENT-000001"||member!=="admin"||!skuIds.length||skuIds.length>100)return null;
 if(productId==="SMYX-DEMO-001"&&skuIds.every(s=>warehouseReturnSku.test(s)))return {applicationId:undefined};
 const source=approvedPlatformSupply(org,member,productId);
 return source&&skuIds.every(s=>source.skus.includes(s))?{applicationId:source.applicationId}:null;
}
function requirePlatformOperationScope(org:string,member:string,productId:string,skuIds:readonly string[]){
 const scope=platformOperationScope(org,member,productId,skuIds);if(!scope)throw Error("商品、审核申请或仓库来源待核实");return scope;
}
export function readWarehouseReturnsStrict():WarehouseReturn[]{
 const rows=JSON.parse(localStorage.getItem(warehouseReturnKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&validWarehouseOperationScope(r)&&Number.isSafeInteger(r.quantity)&&r.quantity>0&&r.quantity<=100000&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.destination==="string"&&r.destination.trim()&&r.destination.length<=200&&typeof r.createdAt==="string"&&["待审核","待仓库退货","已退仓","已驳回"].includes(r.status)&&(r.status!=="已退仓"||typeof r.carrier==="string"&&r.carrier.trim()&&typeof r.tracking==="string"&&r.tracking.trim()&&typeof r.shippedAt==="string")))throw Error("仓库退货记录异常");
 return rows;
}
export function readWarehouseReturns(org:string,member:string){if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return [];try{return readWarehouseReturnsStrict()}catch{return []}}
/** Validate and reserve every SKU in one write under the existing inventory lock.
 * Keep per-SKU return records compatible with existing warehouse review and dispatch. */
export async function requestWarehouseReturns(org:string,member:string,productId:string,lines:readonly {skuId:string;quantity:number}[],reason:string,destination:string,recipient?:string,phone?:string){
 reason=reason.trim();destination=destination.trim();recipient=recipient?.trim();phone=phone?.trim();
 if(recipient!==undefined||phone!==undefined){if(!validAddress({recipient,phone,address:destination}))throw Error("请填写完整退回地址、收货人及联系电话")}
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request||!Array.isArray(lines)||!lines.length||lines.length>100||new Set(lines.map(l=>l.skuId)).size!==lines.length||lines.some(l=>!Number.isSafeInteger(l.quantity)||l.quantity<=0||l.quantity>100000)||!reason||reason.length>500||!destination||destination.length>200)throw Error("请填写有效退货 SKU、数量、退回仓库及原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const scope=requirePlatformOperationScope(org,member,productId,lines.map(l=>l.skuId)),rows=readWarehouseReturnsStrict();
  for(const l of lines){
   const p=apparelInventory(org,member,productId,l.skuId);
   if(!p?.valid||l.quantity>p.available)throw Error(l.skuId+"：可退库存不足或待核实，不得退回已占用库存");
   if(rows.some(r=>r.productId===productId&&r.skuId===l.skuId&&["待审核","待仓库退货"].includes(r.status)))throw Error(l.skuId+"：已有退仓申请");
  }
  const createdAt=new Date().toISOString();
  const next:WarehouseReturn[]=lines.map(l=>({id:"WH-RETURN-DEMO-"+crypto.randomUUID(),productId,...scope,skuId:l.skuId,quantity:l.quantity,reason,destination,...(recipient?{recipient,phone}:{}),createdAt,status:"待审核"}));
  localStorage.setItem(warehouseReturnKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export async function requestWarehouseReturn(org:string,member:string,productId:string,skuId:string,quantity:number,reason:string,destination:string,recipient?:string,phone?:string){
 const [row]=await requestWarehouseReturns(org,member,productId,[{skuId,quantity}],reason,destination,recipient,phone);return row;
}

/** Continue an approved stop-return when previously reserved or incoming stock
 * becomes available. Keep the original stop and outbound records immutable. */
export async function requestRemainingStopReturn(org:string,member:string,productId:string,skuId:string,stopId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request)throw Error("无权申请剩余库存退仓");
 return navigator.locks.request(demoInventoryLock,()=>{
  const scope=requirePlatformOperationScope(org,member,productId,[skuId]);
  const stop=activeSkuStop(org,member,productId,skuId);
  if(!stop||stop.applicationId!==scope.applicationId||stop.id!==stopId||stop.kind!=="stop_return"||!["已发货","已通过"].includes(stop.status)||!validAddress(stop.address))throw Error("原停售退仓尚未完成或地址待核实");
  if(stop.address.address.length>200)throw Error("原退仓地址超过200字，请使用库存退货填写完整地址");
  const rows=readWarehouseReturnsStrict(),p=apparelInventory(org,member,productId,skuId);
  if(!p?.valid||p.available<=0||p.available>100000)throw Error("当前无可退库存或库存待核实");
  if(rows.some(r=>r.productId===productId&&r.skuId===skuId&&["待审核","待仓库退货"].includes(r.status)))throw Error("已有待处理退仓申请");
  const row:WarehouseReturn={id:"WH-RETURN-DEMO-"+crypto.randomUUID(),productId,...scope,skuId,quantity:p.available,reason:"停售剩余库存退仓 · "+stop.id,destination:stop.address.address,recipient:stop.address.recipient,phone:stop.address.phone,createdAt:new Date().toISOString(),status:"待审核"};
  localStorage.setItem(warehouseReturnKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
export async function requestSkuOperation(org:string,member:string,productId:string,skuId:string,kind:SkuOperation["kind"],quantity:number,reason:string,address?:Address,externalOrder?:string,expectedRateVersion?:string){
 if(kind==="dispatch"){if(!address||!externalOrder||!expectedRateVersion)throw Error("调货代发必须确认费用及收货信息");const [row]=await requestSkuDispatches(org,member,productId,[{skuId,quantity}],reason,address,externalOrder,expectedRateVersion);return row}
 const [row]=await requestSkuStops(org,member,productId,[skuId],kind,reason,address);return row;
}
/** Batch stop requests reserve all selected SKUs in one atomic ledger write. */
/** One external order may contain several SKU lines; reserve all or none. */
export async function requestSkuDispatches(org:string,member:string,productId:string,lines:readonly {skuId:string;quantity:number}[],reason:string,address:Address,externalOrder:string,expectedRateVersion:string){
 reason=reason.trim();externalOrder=externalOrder.trim();
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request||!Array.isArray(lines)||!lines.length||lines.length>100||new Set(lines.map(l=>l.skuId)).size!==lines.length||lines.some(l=>!Number.isSafeInteger(l.quantity)||l.quantity<1||l.quantity>100000)||!reason||reason.length>500||!validAddress(address)||!externalOrder||externalOrder.length>100)throw Error("请检查调货规格、数量、订单编号及收货信息");
 return navigator.locks.request(demoInventoryLock,()=>{
  const scope=requirePlatformOperationScope(org,member,productId,lines.map(l=>l.skuId));
  const rate=readDispatchRate();if(!rate||rate.version!==expectedRateVersion)throw Error("代发收费标准未配置或已变化，请重新确认费用");
  const rows=readSkuOperationsStrict(),createdAt=new Date().toISOString();
  const normalized={recipient:address.recipient.trim(),phone:address.phone.trim(),address:address.address.trim()};
  const prior=rows.filter(r=>r.kind==="dispatch"&&r.externalOrder===externalOrder&&!["已取消","已驳回"].includes(r.status));
  if(prior.some(r=>!r.address||r.address.recipient.trim()!==normalized.recipient||r.address.phone.trim()!==normalized.phone||r.address.address.trim()!==normalized.address))throw Error("同一外部订单的收货信息必须一致；请使用原收货信息或不同订单编号");
  const next:SkuOperation[]=lines.map(l=>{
   const p=apparelInventory(org,member,productId,l.skuId);
   if(!p?.valid||l.quantity>p.available)throw Error(l.skuId+"：可用库存不足或待核实");
   if(activeSkuStop(org,member,productId,l.skuId)?.kind==="stop_return"||rows.some(r=>r.kind==="dispatch"&&r.externalOrder===externalOrder&&r.productId===productId&&r.skuId===l.skuId&&!["已取消","已驳回"].includes(r.status)))throw Error(l.skuId+"：停售退仓中或该外部订单已提交");
   return {id:"SKU-OP-DEMO-"+crypto.randomUUID(),productId,...scope,skuId:l.skuId,kind:"dispatch",quantity:l.quantity,reason,address:normalized,externalOrder,status:"待审核",createdAt,fee:quoteDispatchFee(rate,l.quantity)};
  });
  localStorage.setItem(skuOperationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export async function requestSkuStops(org:string,member:string,productId:string,skuIds:readonly string[],kind:"stop_return"|"stop_sell",reason:string,address?:Address){
 reason=reason.trim();
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request||!["stop_return","stop_sell"].includes(kind)||!skuIds.length||skuIds.length>100||new Set(skuIds).size!==skuIds.length||!reason||reason.length>500||kind==="stop_return"&&!validAddress(address))throw Error("请核对停售规格、方式、地址及原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const scope=requirePlatformOperationScope(org,member,productId,skuIds),rows=readSkuOperationsStrict(),createdAt=new Date().toISOString();
  const next:SkuOperation[]=skuIds.map(skuId=>{
   const p=apparelInventory(org,member,productId,skuId);
   if(!p?.valid)throw Error(skuId+"：库存待核实");
   if(activeSkuStop(org,member,productId,skuId))throw Error(skuId+"：已有停售申请");
   const quantity=kind==="stop_return"?p.available:0;
   if(!Number.isSafeInteger(quantity)||quantity<0||quantity>100000)throw Error(skuId+"：可退库存异常");
   return {id:"SKU-OP-DEMO-"+crypto.randomUUID(),productId,...scope,skuId,kind,quantity,reason,address:kind==="stop_return"?address:undefined,status:"待审核",createdAt};
  });
  localStorage.setItem(skuOperationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export function skuSaleState(org:string,member:string,product:string,sku:string){
 try{const stop=activeSkuStop(org,member,product,sku);if(!stop)return demoSupplyPaused(org,member,product)?"已停售":"正常销售";
 const p=apparelInventory(org,member,product,sku);
 if(stop.status==="待审核")return "停售处理中";
 if(p?.valid&&p.onHand===0&&p.incoming===0)return "已停售";
 return stop.kind==="stop_sell"?"售完即止":"停售处理中";
 }catch{return "停售处理中"}
}
export function apparelInventory(org:string,member:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string}):InventoryPosition|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 if(productId.startsWith("OWN-DEMO-"))return approvedSelfInventory(org,member,productId,skuId,exclude);
 const product=selectedCatalogFixtures.find(p=>p.id===productId),sku=product?.skus.find(s=>s.id===skuId),warehouse=apparelWarehouse(productId);
 if(!sku||!warehouse)return null;
 const opening=sku.stock,accepted=demoInboundAccepted(org,member,productId,skuId);
 const incoming=readDemoReplenishments(org,member).filter(r=>r.productId===productId&&replenishmentActive(r)).reduce((n,r)=>n+(r.lines.find(l=>l.sku===skuId)?.quantity??0),0);
 let reserved=0,outbound=0,adjustments=0,returned=0,valid=true;
 try{if(productId==="SMYX-DEMO-001"){for(const r of readWarehouseReturnsStrict().filter(r=>r.productId===productId&&r.skuId===skuId)){if(r.status==="已退仓")outbound+=r.quantity;else if(["待审核","待仓库退货"].includes(r.status))reserved+=r.quantity}}}catch{valid=false}
 try{if(productId==="SMYX-DEMO-001"){for(const r of readSkuOperationsStrict().filter(r=>r.productId===productId&&r.skuId===skuId)){if(r.kind!=="stop_sell"){if(r.status==="已发货")outbound+=r.quantity;else if(["待审核","待发货"].includes(r.status))reserved+=r.quantity}}}}catch{valid=false}
 const scope={organizationId:org,memberId:member};
 try{if(productId==="SMYX-DEMO-002")adjustments=readAdjustments().filter(r=>r.skuId===skuId).reduce((n,r)=>n+r.delta,0)}catch{valid=false}
 try{
  const cases=readAftercare(scope);
  for(const store of readDemoStoreBindings(org)){
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]") as Order[];
   if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=="string"||r.storeId!==store.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("采购来源异常");
   for(const original of rows){
    if(original.id===exclude?.orderId&&store.id===exclude.storeId)continue;
    if(original.supplyProductId!==productId||original.supplySkuId!==skuId||!original.purchaseId)continue;
    const country=store.region.replace(/站$/,"");
    const r:Order=linkHistoricalApparelDemo<Order>(enrichApparelPurchase<Order>(original,country),org,store.ownerMemberId,country);
    const s:ProviderPurchaseSnapshot|undefined=r.providerPurchase;
    if(!s||s.productId!==productId||s.skuId!==skuId||s.applicationId!=="APPAREL-DEMO-CATALOG:DEMO-SUP-A"||s.ownerMemberId!==member||s.price.providerId!==org||purchaseWarehouse(r)?.id!==warehouse.id)continue;
    const qty=s.price.quantity;
    if(!Number.isSafeInteger(qty)||qty<1||qty!==r.purchaseCost?.quantity||s.totalCents!==Math.round((r.purchaseAmountCny??-1)*100))throw Error("库存采购快照异常");
    const status=purchaseStatusOf(r),paid=isPaidProviderPurchase(r,org,member);
    const source={kind:"preferred" as const,id:r.purchaseId!,storeId:store.id,originalId:r.id};
    if(paid&&(r.shippedAt||status==="运输中"||status==="已完成"||r.stage>=3)){
     outbound+=qty;
     const receipts=cases.filter(c=>sameSource(c.source,source)&&c.inventoryReceipt);
     let received=0,sellable=0;
     for(const c of receipts){
      const v=c.inventoryReceipt!;
      if(c.kind!=="return_refund"||c.received!==true||v.productId!==productId||v.skuId!==skuId||v.warehouseId!==warehouse.id||!Number.isSafeInteger(v.received)||!Number.isSafeInteger(v.sellable)||v.received<0||v.sellable<0||v.sellable>v.received||v.received>(c.returnQuantity??0))throw Error("退货入库凭证异常");
      received+=v.received;sellable+=v.sellable;
     }
     if(received>qty)throw Error("退货入库数量超过原订单");returned+=sellable;
    }else if(status==="待支付")reserved+=qty;
    else if(paid&&status!=="已关闭"&&!r.platformOrderClosed){
     const order=readAftercareOrder(scope,source);
     if(!order||refundableCents(order)>0)reserved+=qty;
    }
   }
  }
 }catch{valid=false}
 const balance=opening+accepted+returned+adjustments-outbound;
 if(!Number.isSafeInteger(balance)||balance<0||reserved>balance)valid=false;
 const onHand=Math.max(0,balance);
 return {opening,accepted,returned,outbound,adjustments,onHand,reserved,available:valid?Math.max(0,onHand-reserved):0,incoming,valid};
}
/** New approved self-warehouse products: explicit counted opening, exact
 * application / SKU / warehouse lineage, and the same reservation and outbound
 * sources as the existing inventory. Never infer stock from a declaration. */
const approvedStockKey="shuomi:demo-approved-self-stock-v1:SM-ENT-000001:admin";
type ApprovedStockCount={id:string;applicationId:string;productId:string;skuId:string;warehouseId:string;count:number;outbound:number;returned:number;reason:string;at:string};
function readApprovedStockCounts():ApprovedStockCount[]{
 const rows=JSON.parse(localStorage.getItem(approvedStockKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||rows.some(r=>!r||![r.id,r.applicationId,r.productId,r.skuId,r.warehouseId,r.reason].every(v=>typeof v==="string"&&v.trim())||r.reason.length>500||![r.count,r.outbound,r.returned].every(v=>Number.isSafeInteger(v)&&v>=0)||r.count>100000||!Number.isFinite(Date.parse(r.at))))throw Error("已入选商品库存盘点记录异常");
 return rows;
}
function approvedStockSource(org:string,member:string,productId:string,skuId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!productId.startsWith("OWN-DEMO-")||typeof window==="undefined")return null;
 const rows=readDemoSelectedCatalog(org,member).filter(r=>"OWN-DEMO-"+r.product.sourceProductId===productId);
 if(rows.length!==1)return null;
 const row=rows[0],warehouse=approvedWarehouse(org,row.supply)??approvedPlatformSupply(org,member,productId)?.warehouse,offers=Object.keys(row.supply.skuPrices??{}).filter(k=>k.startsWith(row.product.sourceProductId+":")&&preferredApprovedSkuId(row.product,k)===skuId);
 if(!warehouse||offers.length!==1||!row.product.skuSnapshots?.some(s=>s.skuCode===skuId))return null;
 return {applicationId:row.applicationId,warehouse,offerKey:offers[0]};
}
function approvedStockMovements(org:string,member:string,productId:string,skuId:string,source:NonNullable<ReturnType<typeof approvedStockSource>>,exclude?:{storeId:string;orderId:string}){
 let reserved=0,outbound=0,returned=0;
 const scope={organizationId:org,memberId:member},cases=readAftercare(scope);
 for(const store of readDemoStoreBindings(org)){
  const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]") as Order[];
  if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=="string"||r.storeId!==store.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("采购来源异常");
  for(const r of rows){
   if(r.id===exclude?.orderId&&store.id===exclude.storeId||r.supplyProductId!==productId||r.supplySkuId!==skuId||!r.purchaseId)continue;
   const snap=r.providerPurchase,status=purchaseStatusOf(r);
   if(status==="已关闭"&&!r.shippedAt&&r.stage<3)continue;
   if(!snap||snap.applicationId!==source.applicationId||snap.productId!==productId||snap.skuId!==skuId||snap.price.itemId!==source.offerKey||snap.ownerMemberId!==member||snap.price.providerId!==org||purchaseWarehouse(r)?.id!==source.warehouse.id)throw Error("原采购库存来源待核对");
   const qty=snap.price.quantity,paid=isPaidProviderPurchase(r,org,member);
   if(!Number.isSafeInteger(qty)||qty<=0||qty!==r.purchaseCost?.quantity)throw Error("采购数量异常");
   if(paid&&(r.shippedAt||status==="运输中"||status==="已完成"||r.stage>=3)){
    outbound+=qty;
    let received=0;
    for(const c of cases.filter(c=>sameSource(c.source,{kind:"preferred",id:r.purchaseId!,storeId:store.id,originalId:r.id})&&c.inventoryReceipt)){
     const v=c.inventoryReceipt!;
     if(c.kind!=="return_refund"||c.received!==true||v.productId!==productId||v.skuId!==skuId||v.warehouseId!==source.warehouse.id||!Number.isSafeInteger(v.received)||!Number.isSafeInteger(v.sellable)||v.received<0||v.sellable<0||v.sellable>v.received||v.received>(c.returnQuantity??0))throw Error("退货库存凭证异常");
     received+=v.received;returned+=v.sellable;
    }
    if(received>qty)throw Error("退货数量超过采购数量");
   }else if(status==="待支付")reserved+=qty;
   else if(paid&&!r.platformOrderClosed){
    const order=readAftercareOrder(scope,{kind:"preferred",id:r.purchaseId,storeId:store.id,originalId:r.id});
    if(!order||refundableCents(order)>0)reserved+=qty;
   }else if(status!=="已关闭")throw Error("采购付款来源待核实");
  }
 }
 if(![reserved,outbound,returned].every(Number.isSafeInteger))throw Error("库存累计数量异常");
 return {reserved,outbound,returned};
}
export function approvedSelfInventory(org:string,member:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string}):InventoryPosition|null{
 const source=approvedStockSource(org,member,productId,skuId);if(!source)return null;
 try{
  if(source.warehouse.kind==="platform"){
   const inbound=approvedInboundPosition(org,member,productId,source.applicationId,skuId),m=approvedStockMovements(org,member,productId,skuId,source,exclude);
   let reserved=m.reserved,outbound=m.outbound;
   for(const r of readWarehouseReturnsStrict().filter(r=>r.productId===productId&&r.skuId===skuId)){
    if(r.applicationId!==source.applicationId)throw Error("退仓申请来源已变化");
    if(r.status==="已退仓")outbound+=r.quantity;else if(["待审核","待仓库退货"].includes(r.status))reserved+=r.quantity;
   }
   for(const r of readSkuOperationsStrict().filter(r=>r.productId===productId&&r.skuId===skuId)){
    if(r.applicationId!==source.applicationId)throw Error("仓库操作来源已变化");
    if(r.kind!=="stop_sell"){if(r.status==="已发货")outbound+=r.quantity;else if(["待审核","待发货"].includes(r.status))reserved+=r.quantity}
   }
   const onHand=inbound.accepted+m.returned-outbound;
   const valid=[onHand,inbound.accepted,inbound.incoming,reserved,outbound].every(Number.isSafeInteger)&&onHand>=reserved;
   return {opening:0,accepted:inbound.accepted,returned:m.returned,outbound,adjustments:0,onHand:Math.max(0,onHand),reserved,available:valid?onHand-reserved:0,incoming:inbound.incoming,valid};
  }
  const count=readApprovedStockCounts().find(r=>r.applicationId===source.applicationId&&r.productId===productId&&r.skuId===skuId&&r.warehouseId===source.warehouse.id);
  if(!count)return null;
  const m=approvedStockMovements(org,member,productId,skuId,source,exclude);
  const outbound=m.outbound-count.outbound,returned=m.returned-count.returned,onHand=count.count+returned-outbound;
  const valid=outbound>=0&&returned>=0&&Number.isSafeInteger(onHand)&&onHand>=m.reserved;
  return {opening:count.count,accepted:0,returned,outbound,adjustments:0,onHand:Math.max(0,onHand),reserved:m.reserved,available:valid?onHand-m.reserved:0,incoming:0,valid};
 }catch{return {opening:0,accepted:0,returned:0,outbound:0,adjustments:0,onHand:0,reserved:0,available:0,incoming:0,valid:false}}
}
export async function countApprovedSelfStock(org:string,member:string,productId:string,skuId:string,expectedOnHand:number|null,count:number,reason:string){
 if(!navigator.locks?.request||!Number.isSafeInteger(count)||count<0||count>100000||!reason.trim()||reason.length>500)throw Error("请填写实际盘点数量与原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const source=approvedStockSource(org,member,productId,skuId);if(!source||source.warehouse.kind!=="supplier")throw Error("尚未核验该商品的自有仓及 SKU");
  const current=approvedSelfInventory(org,member,productId,skuId);
  if(current&&!current.valid||expectedOnHand!==(current?.onHand??null))throw Error("库存已变化或来源待核实，请重新检查");
  const m=approvedStockMovements(org,member,productId,skuId,source);
  if(count<m.reserved)throw Error("实际库存不得低于已占用数量");
  const rows=readApprovedStockCounts();
  const next:ApprovedStockCount={id:"COUNT-DEMO-"+crypto.randomUUID(),applicationId:source.applicationId,productId,skuId,warehouseId:source.warehouse.id,count,outbound:m.outbound,returned:m.returned,reason:reason.trim(),at:new Date().toISOString()};
  localStorage.setItem(approvedStockKey,JSON.stringify([next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export function approvedStockHistory(org:string,member:string,productId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!productId.startsWith("OWN-DEMO-"))return [];
 try{return readApprovedStockCounts().filter(r=>r.productId===productId&&approvedStockSource(org,member,productId,r.skuId)?.applicationId===r.applicationId)}catch{return []}
}
export function inventoryCatalogProduct(org:string,member:string,p:SelectedCatalogProduct):SelectedCatalogProduct{
 if(org!=="SM-ENT-000001"||member!=="admin"||!apparelWarehouse(p.id)||typeof window==="undefined")return p;
 const skus=p.skus.map(s=>({...s,stock:apparelInventory(org,member,p.id,s.id)?.available??0}));
 return {...p,skus,stock:skus.reduce((n,s)=>n+s.stock,0)};
}

const supplyStateKey="shuomi:demo-apparel-supply-state-v1:SM-ENT-000001:admin";
type SupplyEvent={id:string;productId:string;paused:boolean;reason:string;at:string};
function readSupplyEvents():SupplyEvent[]{
 const rows=JSON.parse(localStorage.getItem(supplyStateKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&apparelWarehouse(r.productId)&&typeof r.paused==="boolean"&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.at==="string"))throw Error("供货状态记录异常");
 return rows;
}
export function readDemoSupplyEvents(org:string,member:string,productId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!apparelWarehouse(productId))return [];
 try{return readSupplyEvents().filter(r=>r.productId===productId)}catch{return []}
}
export function demoSupplyPaused(org:string,member:string,productId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!apparelWarehouse(productId))return false;
 try{return readSupplyEvents().find(r=>r.productId===productId)?.paused??false}catch{return true}
}
export async function changeDemoSupplyState(org:string,member:string,productId:string,expectedPaused:boolean,paused:boolean,reason:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!apparelWarehouse(productId)||!navigator.locks?.request)throw Error("无权变更供货状态");
 reason=reason.trim();if(!reason||reason.length>500||paused===expectedPaused)throw Error("请填写有效变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readSupplyEvents(),current=rows.find(r=>r.productId===productId)?.paused??false;
  if(current!==expectedPaused)throw Error("供货状态已变化，请刷新");
  if(!paused){const product=selectedCatalogFixtures.find(p=>p.id===productId)!;if(!product.skus.some(s=>{const p=apparelInventory(org,member,productId,s.id);return p?.valid&&p.available>0}))throw Error("没有可售库存，暂不能恢复供货")}
  const row:SupplyEvent={id:"SUPPLY-DEMO-"+crypto.randomUUID(),productId,paused,reason,at:new Date().toISOString()};
  localStorage.setItem(supplyStateKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
