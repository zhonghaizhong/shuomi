/** Local demonstration only. Fixture stock is the opening balance; accepted
 * warehouse receipts and source-linked procurement records are the ledger. */
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {readDemoStoreBindings} from "./store-binding-demo";
import {enrichApparelPurchase,linkHistoricalApparelDemo,isPaidProviderPurchase,purchaseWarehouse,purchaseStatusOf} from "./showcase-procurement-model";
import {apparelWarehouse,demoInboundAccepted,readDemoReplenishments,replenishmentActive} from "./provider-demo-warehouse";
import type {Order} from "./stores/showcase-order-demo";
export const demoInventoryLock="shuomi:demo-apparel-inventory-v1:SM-ENT-000001:admin:write";
export type InventoryPosition={opening:number;accepted:number;outbound:number;onHand:number;reserved:number;available:number;incoming:number;valid:boolean};
export function apparelInventory(org:string,member:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string}):InventoryPosition|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const product=selectedCatalogFixtures.find(p=>p.id===productId),sku=product?.skus.find(s=>s.id===skuId),warehouse=apparelWarehouse(productId);
 if(!sku||!warehouse)return null;
 const opening=sku.stock,accepted=demoInboundAccepted(org,member,productId,skuId);
 const incoming=readDemoReplenishments(org,member).filter(r=>r.productId===productId&&replenishmentActive(r)).reduce((n,r)=>n+(r.lines.find(l=>l.sku===skuId)?.quantity??0),0);
 let reserved=0,outbound=0,valid=true;
 try{
  for(const store of readDemoStoreBindings(org)){
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]") as Order[];
   if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=="string"||r.storeId!==store.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("采购来源异常");
   for(const original of rows){
    if(original.id===exclude?.orderId&&store.id===exclude.storeId)continue;
    if(original.supplyProductId!==productId||original.supplySkuId!==skuId||!original.purchaseId)continue;
    const country=store.region.replace(/站$/,""),r=linkHistoricalApparelDemo(enrichApparelPurchase(original,country),org,store.ownerMemberId,country);
    const s=r.providerPurchase;
    if(!s||s.productId!==productId||s.skuId!==skuId||s.applicationId!=="APPAREL-DEMO-CATALOG:DEMO-SUP-A"||s.ownerMemberId!==member||s.price.providerId!==org||purchaseWarehouse(r)?.id!==warehouse.id)continue;
    const qty=s.price.quantity;
    if(!Number.isSafeInteger(qty)||qty<1||qty!==r.purchaseCost?.quantity||s.totalCents!==Math.round((r.purchaseAmountCny??-1)*100))throw Error("库存采购快照异常");
    const status=purchaseStatusOf(r),paid=isPaidProviderPurchase(r,org,member);
    if(paid&&(r.shippedAt||status==="运输中"||status==="已完成"||r.stage>=3))outbound+=qty;
    else if(status==="待支付"||paid&&status!=="已关闭"&&!r.platformOrderClosed)reserved+=qty;
   }
  }
 }catch{valid=false}
 const onHand=Math.max(0,opening+accepted-outbound);
 return {opening,accepted,outbound,onHand,reserved,available:valid?Math.max(0,onHand-reserved):0,incoming,valid};
}
export function inventoryCatalogProduct(org:string,member:string,p:SelectedCatalogProduct):SelectedCatalogProduct{
 if(org!=="SM-ENT-000001"||member!=="admin"||!apparelWarehouse(p.id)||typeof window==="undefined")return p;
 const skus=p.skus.map(s=>({...s,stock:apparelInventory(org,member,p.id,s.id)?.available??0}));
 return {...p,skus,stock:skus.reduce((n,s)=>n+s.stock,0)};
}
