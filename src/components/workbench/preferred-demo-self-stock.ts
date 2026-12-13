/** Local demonstration: verified self warehouses use declared opening quantities.
 * Platform warehouse stock starts at zero and uses accepted replenishment only.
 * Both consume the same scoped purchase and return ledger. Partner stock is separate. */
import {approvedWarehouse,apparelWarehouse,readDemoReplenishmentsStrict,replenishmentActive} from "./provider-demo-warehouse";
import {preferredApprovedSkuId,type PreferredProductSnapshot,type PreferredSupply} from "./preferred-application-store";
import {readDemoStoreBindings} from "./store-binding-demo";
import {isPaidProviderPurchase,purchaseStatusOf,validateProviderCheckout,type PurchaseFields} from "./showcase-procurement-model";
import {readAftercare,readAftercareOrder,sameSource} from "./provider-demo-aftercare";
import {verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import {orderAmounts} from "@/lib/workbench/provider-commerce";
import type {InventoryPosition} from "./provider-demo-inventory";

type Source={applicationId:string;product:PreferredProductSnapshot;supply:PreferredSupply};
type Identity={storeId:string;orderId:string;purchaseId:string};
type StockOrder=PurchaseFields&{id:string;storeId:string;stage:number;shippedAt?:string;fulfillmentSource?:string;supplyProductId?:string;supplySkuId?:string};
export function preferredWarehouseInventory(org:string,member:string,source:Source,skuId:string,exclude?:Identity):InventoryPosition|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const platform=source.supply.warehouseMode==="硕米仓库"&&source.supply.supplyKind==="现货";
 const warehouse=platform?apparelWarehouse("SMYX-DEMO-001"):approvedWarehouse(org,source.supply);
 if(!warehouse)return null;
 const productId="OWN-DEMO-"+source.product.sourceProductId;
 const offers=Object.entries(source.supply.skuPrices??{}).filter(([key])=>key.startsWith(source.product.sourceProductId+":")&&preferredApprovedSkuId(source.product,key)===skuId);
 if(offers.length!==1||!platform&&!/^\d+$/.test(offers[0][1].quantity))return null;
 const [offerKey,offer]=offers[0],opening=platform?0:Number(offer.quantity);
 if(!Number.isSafeInteger(opening)||opening<0||opening>100000000)return null;
 let reserved=0,outbound=0,returned=0,accepted=0,incoming=0,valid=true;
 try{
  if(platform){
   const approved=source.product.skuSnapshots?.map(s=>s.skuCode).sort()??[];
   if(!approved.includes(skuId)||approved.length!==source.product.skuCount||new Set(approved).size!==approved.length)throw Error("审核SKU待核实");
   for(const r of readDemoReplenishmentsStrict(org,member).filter(r=>r.productId===productId)){
    if(r.source?.applicationId!==source.applicationId||JSON.stringify(r.source.skuIds)!==JSON.stringify(approved)||r.warehouse.id!==warehouse.id||r.warehouse.revision!==warehouse.revision)throw Error("补货来源待核实");
    if(r.status==="已入库")accepted+=r.accepted?.find(l=>l.sku===skuId)?.quantity??0;
    if(replenishmentActive(r))incoming+=r.lines.find(l=>l.sku===skuId)?.quantity??0;
   }
  }
  const scope={organizationId:org,memberId:member},cases=readAftercare(scope);
  const seen=new Set<string>();
  for(const store of readDemoStoreBindings(org)){
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]") as StockOrder[];
   if(!Array.isArray(rows)||rows.some(o=>!o||typeof o.id!=="string"||o.storeId!==store.id)||new Set(rows.map(o=>o.id)).size!==rows.length)throw Error("采购记录异常");
   for(const o of rows){
    if(o.supplyProductId!==productId||o.supplySkuId!==skuId||!o.purchaseId)continue;
    const p=o.providerPurchase;
    if(o.fulfillmentSource!=="硕米优选"||!p||!o.purchaseCost||p.applicationId!==source.applicationId||p.price.itemId!==offerKey)throw Error("采购仓库来源异常");
    const partner=p.warehouse?.kind==="partner";
    if(partner){
     if(!p.officialAgreement)throw Error("合作仓原成交协议缺失");
     verifyPinnedOfficialAgreement(p,p.price.quantity);
    }else if(p.warehouse?.kind!==warehouse.kind||p.warehouse.id!==warehouse.id||p.warehouse.revision!==warehouse.revision||p.officialAgreement)throw Error("采购仓库来源异常");
    validateProviderCheckout(p,o.purchaseCost,{organizationId:org,memberId:member,productId,skuId,country:o.purchaseCost.country,quantity:o.purchaseCost.quantity});
    if(Math.round((o.purchaseAmountCny??-1)*100)!==p.totalCents)throw Error("采购金额异常");
    const id=JSON.stringify([store.id,o.id,o.purchaseId]);if(seen.has(id))throw Error("采购凭证重复");seen.add(id);
    const paid=isPaidProviderPurchase(o,org,member),status=purchaseStatusOf(o),quantity=p.price.quantity;
    if(o.purchasePayment&&!paid)throw Error("付款凭证异常");
    // Verified partner purchases belong exclusively to the partner ledger.
    // They must neither reserve original stock nor invalidate its balance.
    if(partner){
     const shipped=!!o.shippedAt||status==="运输中"||status==="已完成"||o.stage>=3;
     if(shipped&&(!paid||!o.shippedAt||!Number.isFinite(Date.parse(o.shippedAt))))throw Error("合作仓发货凭证异常");
     if(!paid&&status!=="待支付"&&status!=="已关闭")throw Error("合作仓采购状态异常");
     continue;
    }
    const ref={kind:"preferred" as const,id:o.purchaseId,storeId:store.id,originalId:o.id};
    const related=cases.filter(c=>sameSource(c.source,ref));
    const shipped=!!o.shippedAt||status==="运输中"||status==="已完成"||o.stage>=3;
    if(shipped){
     if(!paid||!o.shippedAt||!Number.isFinite(Date.parse(o.shippedAt)))throw Error("发货凭证异常");
     outbound+=quantity;let received=0;
     for(const c of related.filter(c=>c.inventoryReceipt)){
      const r=c.inventoryReceipt!;
      if(c.kind!=="return_refund"||c.received!==true||r.productId!==productId||r.skuId!==skuId||r.warehouseId!==warehouse.id||!Number.isSafeInteger(r.received)||!Number.isSafeInteger(r.sellable)||r.sellable<0||r.received<r.sellable||r.received>(c.returnQuantity??0))throw Error("退货凭证异常");
      received+=r.received;returned+=r.sellable;
     }
     if(received>quantity)throw Error("累计退货超过采购数量");
     continue;
    }
    if(status==="已关闭"&&!paid&&!o.purchasePayment)continue;
    let refunded=false;
    if(paid){const commerce=readAftercareOrder(scope,ref,{includeClosedForAccounting:true});if(commerce)refunded=orderAmounts(commerce).customerCents===0;else if(related.some(c=>c.status==="completed"))throw Error("退款凭证异常");}
    if(refunded)continue;
    if(status==="待支付"&&!paid||paid){
     if(exclude&&exclude.storeId===store.id&&exclude.orderId===o.id&&exclude.purchaseId===o.purchaseId&&status==="待支付"&&!paid)continue;
     reserved+=quantity;
    }else throw Error("采购状态异常");
   }
  }
 }catch{valid=false}
 const balance=opening+accepted+returned-outbound;
 if(!Number.isSafeInteger(accepted)||!Number.isSafeInteger(incoming)||!Number.isSafeInteger(balance)||balance<0||!Number.isSafeInteger(reserved)||reserved>balance)valid=false;
 const onHand=Math.max(0,balance);
 return {opening,accepted,returned,outbound,adjustments:0,onHand,reserved,available:valid?onHand-reserved:0,incoming,valid};
}

/** Compatibility for the original self-warehouse regression callers. */
export const preferredSelfWarehouseInventory=preferredWarehouseInventory;
