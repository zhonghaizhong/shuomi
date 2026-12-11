import {describe,it,expect} from "vitest";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import {fixedCatalogDemoSnapshot,quotePurchase,validateProviderCheckout} from "./showcase-procurement-model";
const context={organizationId:"SM-ENT-000001",memberId:"admin",productId:"SMYX-DEMO-001",skuId:"SMYX-001-BK-M",country:"美国",quantity:2};
function fixture(){
 const product=selectedCatalogFixtures.find(p=>p.id===context.productId)!;
 const cost=quotePurchase(product,context.skuId,context.country,context.quantity)!;
 const snapshot=fixedCatalogDemoSnapshot(context.organizationId,context.memberId,context.productId,context.skuId,context.country,context.quantity)!;
 return {cost,snapshot};
}
describe("actual checkout snapshot integrity",()=>{
 it("accepts an exact existing catalog checkout without changing the snapshot",()=>{
  const {cost,snapshot}=fixture();expect(validateProviderCheckout(snapshot,cost,context)).toBe(snapshot);
 });
 it("rejects missing warehouse, wrong member, stale SKU, wrong quantity and destination",()=>{
  const {cost,snapshot}=fixture();
  expect(()=>validateProviderCheckout({...snapshot,warehouse:undefined},cost,context)).toThrow();
  for(const patch of [{memberId:"other"},{skuId:"other"},{quantity:3},{country:"英国"}])expect(()=>validateProviderCheckout(snapshot,cost,{...context,...patch})).toThrow();
 });
 it("rejects inconsistent product prices, delivery charges and total before a debit",()=>{
  const {cost,snapshot}=fixture();
  expect(()=>validateProviderCheckout({...snapshot,price:{...snapshot.price,supplierCents:snapshot.price.supplierCents+1}},cost,context)).toThrow();
  expect(()=>validateProviderCheckout({...snapshot,delivery:{...snapshot.delivery,labelingCents:snapshot.delivery.labelingCents+1}},cost,context)).toThrow();
  expect(()=>validateProviderCheckout({...snapshot,totalCents:snapshot.totalCents+1},cost,context)).toThrow();
  expect(()=>validateProviderCheckout(snapshot,{...cost,total:cost.total+1},context)).toThrow();
 });
});

import {reconcileDemoPurchases,procurementWalletId,type DemoPurchase} from "./showcase-purchases";
import {plansDemoFacts} from "./plans-demo-facts";
describe("wallet refund reconciliation",()=>{
 const debit:DemoPurchase={id:procurementWalletId("STORE","PURCHASE"),at:"2026-12-01T00:00:00Z",type:"商品采购",quantity:10,amountCny:10,detail:"采购",balanceAfter:Math.round((plansDemoFacts.walletBalanceCny-10)*100)/100,status:"模拟购买成功",procurementSource:{storeId:"STORE",orderId:"ORDER",purchaseId:"PURCHASE"}};
 const refund:DemoPurchase={id:"WALLET-REFUND-DEMO-AF-DEMO-1",at:"2026-12-02T00:00:00Z",type:"订单退款",quantity:4,amountCny:4,detail:"退款",balanceAfter:Math.round((debit.balanceAfter+4)*100)/100,status:"模拟退款入账",refundSource:{caseId:"AF-DEMO-1",debitId:debit.id,kind:"preferred"}};
 it("credits a partial refund against the original debit",()=>{expect(reconcileDemoPurchases([refund,debit]).ok).toBe(true)});
 it("rejects duplicate, orphan and excessive refunds",()=>{
  expect(reconcileDemoPurchases([refund,refund,debit]).ok).toBe(false);
  expect(reconcileDemoPurchases([refund]).ok).toBe(false);
  expect(reconcileDemoPurchases([{...refund,quantity:11,amountCny:11,balanceAfter:debit.balanceAfter+11},debit]).ok).toBe(false);
  expect(reconcileDemoPurchases([refund,debit],"OTHER").ok).toBe(false);
 });
});
