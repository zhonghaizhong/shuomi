import {findVerifiedPreferredWarehouse} from "./preferred-warehouse-register";
import {skuOperationLock,skuReplenishmentStopped} from "./provider-demo-sku-operations";
/** Repository demo only. No production warehouse certification, receipt or shipping. */
export type WarehouseAssignment={kind:"platform"|"supplier"|"partner";id:string;name:string;revision:string};
export function apparelWarehouse(productId:string):WarehouseAssignment|undefined{
 if(productId==="SMYX-DEMO-001")return {kind:"platform",id:"DEMO-SHUOMI-WH-YIWU",name:"硕米义乌演示仓",revision:"DEMO-WH-V1"};
 if(productId==="SMYX-DEMO-002")return {kind:"supplier",id:"DEMO-SUP-A-WH",name:"认证自有演示仓",revision:"DEMO-WH-V1"};
 return undefined;
}
/** The older explicitly named aftercare exercise retains its original supplier
 * fulfillment arrangement; new catalog orders use the current warehouse version. */
export function historicalAftercareWarehouse():WarehouseAssignment{
 return {kind:"supplier",id:"DEMO-SUP-A-WH-LEGACY",name:"历史自有演示仓",revision:"DEMO-WH-LEGACY"};
}
export function approvedWarehouse(org:string,supply:{warehouseMode?:string;warehouseId?:string;warehouseName?:string;warehouseAddress?:string}):WarehouseAssignment|undefined{
 if(org!=="SM-ENT-000001")return undefined;
 const row=findVerifiedPreferredWarehouse(org,supply);
 return row?{kind:"supplier",id:row.id,name:row.name,revision:"DEMO-VERIFIED:"+row.id}:undefined;
}
export function validWarehouse(value:unknown):value is WarehouseAssignment{
 if(!value||typeof value!=="object")return false;
 const w=value as WarehouseAssignment;
 return ["platform","supplier","partner"].includes(w.kind)&&[w.id,w.name,w.revision].every(s=>typeof s==="string"&&s.trim().length>0&&s.length<=200);
}
export function warehouseLabel(w:WarehouseAssignment|undefined){return w?.kind==="platform"?"硕米仓库":w?.kind==="supplier"?"认证自有仓":w?.kind==="partner"?"第三方合作仓":"待核实";}

export const replenishmentStates=["待硕米确认","待供应商发货","运输中","待入库验收","已入库","已驳回","验收未通过"] as const;
export type ReplenishmentStatus=typeof replenishmentStates[number];
type QuantityLine={sku:string;quantity:number};
type WarehouseEvent={status:ReplenishmentStatus;at:string;actor:"supplier"|"platform";note:string};
export type DemoReplenishment={id:string;productId:string;source?:{applicationId:string;productName:string;skuIds:string[]};warehouse:WarehouseAssignment;lines:QuantityLine[];createdAt:string;expectedDate:string;note:string;status:ReplenishmentStatus;revision?:number;events?:WarehouseEvent[];carrier?:string;tracking?:string;received?:QuantityLine[];accepted?:QuantityLine[]};
const key="shuomi:demo-replenishment-v1:SM-ENT-000001:admin";
const allowed=["SMYX-001-BK-M","SMYX-001-BK-L","SMYX-001-WH-M","SMYX-001-WH-L"];
export const replenishmentChanged="shuomi:demo-replenishment-changed";
export function replenishmentActive(r:DemoReplenishment){return ["待硕米确认","待供应商发货","运输中","待入库验收"].includes(r.status)}
function validLines(lines:unknown,positive:boolean,skuIds:readonly string[]=allowed):lines is QuantityLine[]{
 return Array.isArray(lines)&&lines.length>0&&lines.length<=skuIds.length&&new Set(lines.map(l=>l?.sku)).size===lines.length&&lines.every(l=>l&&skuIds.includes(l.sku)&&Number.isSafeInteger(l.quantity)&&l.quantity>=(positive?1:0)&&l.quantity<=100000);
}
function boundedLines(lines:unknown,maximum:QuantityLine[]):lines is QuantityLine[]{
 return validLines(lines,false,maximum.map(l=>l.sku))&&lines.length===maximum.length&&maximum.every(m=>lines.some(l=>l.sku===m.sku&&l.quantity<=m.quantity));
}
function validRecord(r:DemoReplenishment){
 const w=apparelWarehouse("SMYX-DEMO-001")!;
 const source=r?.source;
 const dynamic=r?.productId?.startsWith("OWN-DEMO-")&&source&&typeof source.applicationId==="string"&&!!source.applicationId&&typeof source.productName==="string"&&!!source.productName&&source.productName.length<=200&&Array.isArray(source.skuIds)&&source.skuIds.length>0&&source.skuIds.length<=256&&new Set(source.skuIds).size===source.skuIds.length&&source.skuIds.every(s=>typeof s==="string"&&!!s.trim()&&s.length<=128);
 if(!r||typeof r.id!=="string"||!(r.productId==="SMYX-DEMO-001"&&!source||dynamic)||!validWarehouse(r.warehouse)||r.warehouse.kind!=="platform"||r.warehouse.id!==w.id||!validLines(r.lines,true,dynamic?source!.skuIds:allowed)||!replenishmentStates.includes(r.status)||!Number.isSafeInteger(r.revision??0)||(r.revision??0)<0)return false;
 if(["运输中","待入库验收","已入库","验收未通过"].includes(r.status)&&(!r.carrier?.trim()||!r.tracking?.trim()))return false;
 if(["待入库验收","已入库","验收未通过"].includes(r.status)&&!boundedLines(r.received,r.lines))return false;
 if(["已入库","验收未通过"].includes(r.status)&&(!boundedLines(r.accepted,r.received!)||(r.status==="已入库")!==r.accepted!.some(l=>l.quantity>0)))return false;
 return true;
}
function readStrict():DemoReplenishment[]{
 const raw=localStorage.getItem(key),rows=raw===null?[]:JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.every(validRecord)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("补货记录异常，未覆盖原数据");
 return rows;
}
export function readDemoReplenishmentsStrict(org:string,member:string):DemoReplenishment[]{
 if(org!=="SM-ENT-000001"||member!=="admin")return [];
 return readStrict();
}
export function readDemoReplenishments(org:string,member:string):DemoReplenishment[]{
 try{return readDemoReplenishmentsStrict(org,member)}catch{return []}
}
export function demoInboundAccepted(org:string,member:string,productId:string,sku:string){
 return readDemoReplenishments(org,member).filter(r=>r.productId===productId&&r.status==="已入库").reduce((sum,r)=>sum+(r.accepted?.find(l=>l.sku===sku)?.quantity??0),0);
}
export async function requestDemoReplenishment(org:string,member:string,productId:string,lines:QuantityLine[],expectedDate:string,note:string){
 const dynamic=productId.startsWith("OWN-DEMO-");
 const w=dynamic?apparelWarehouse("SMYX-DEMO-001"):apparelWarehouse(productId);
 if(org!=="SM-ENT-000001"||member!=="admin"||!w||w.kind!=="platform"||!navigator.locks?.request)throw Error("当前商品不允许向硕米仓库申请补货");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate)||!Number.isFinite(Date.parse(expectedDate))||expectedDate<new Date().toISOString().slice(0,10)||note.length>500)throw Error("请检查补货 SKU、数量、预计日期及备注");
 return navigator.locks.request(skuOperationLock,()=>navigator.locks.request(key+":write",()=>{
  let source:DemoReplenishment["source"];
  if(dynamic){
   const p=JSON.parse(localStorage.getItem("shuomi:preferred-publication-source-demo-v1:"+encodeURIComponent(productId))||"null");
   const b=p?.applicationId&&JSON.parse(localStorage.getItem("shuomi:admin-review-demo-v1:selection:"+encodeURIComponent(p.applicationId))||"null");
   if(p?.schema!==1||p.organizationId!==org||p.memberId!==member||p.productId!==productId||!p.optimizationComplete||!p.hasProductMaterials||!Array.isArray(p.platformSkuIds)||p.platformSkuIds.length!==p.skuCount||p.platformSkuIds.length>256||new Set(p.platformSkuIds).size!==p.platformSkuIds.length||p.platformSkuIds.some((s:unknown)=>typeof s!=="string"||!s.trim()||s.length>128)||b?.section!=="selectionReview"||b.id!==p.applicationId||b.status!=="已通过"||b.organizationId!==org||b.memberId!==member)throw Error("原审核商品或硕米仓供货关系待核实");
   source={applicationId:p.applicationId,productName:String(p.name).slice(0,200),skuIds:p.platformSkuIds};
  }
  if(!validLines(lines,true,source?.skuIds??allowed))throw Error("补货SKU或数量异常");
  if(!dynamic&&lines.some(l=>skuReplenishmentStopped(org,member,productId,l.sku)))throw Error("当前 SKU 已申请停售，不再补货");
  const rows=readStrict();
  if(rows.some(r=>r.productId===productId&&replenishmentActive(r)))throw Error("已有进行中的补货单，请先查看现有申请");
  const now=new Date().toISOString();
  const row:DemoReplenishment={id:"BH-DEMO-"+crypto.randomUUID(),productId,...(source?{source}:{}),warehouse:w,lines,expectedDate,note,status:"待硕米确认",createdAt:now,revision:1,events:[{status:"待硕米确认",at:now,actor:"supplier",note}]};
  localStorage.setItem(key,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(replenishmentChanged));return row;
 }));
}
export async function dispatchDemoReplenishment(org:string,member:string,id:string,revision:number,carrier:string,tracking:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request)throw Error("无权处理补货单");
 carrier=carrier.trim();tracking=tracking.trim();
 if(!carrier||!tracking||carrier.length>80||tracking.length>100)throw Error("请填写有效物流商和运单号");
 return navigator.locks.request(key+":write",()=>{
  const rows=readStrict(),row=rows.find(r=>r.id===id);
  if(!row||row.status!=="待供应商发货"||(row.revision??0)!==revision)throw Error("补货单状态已变化，请刷新");
  const now=new Date().toISOString(),status="运输中" as const;
  const next:DemoReplenishment={...row,status,revision:revision+1,carrier,tracking,events:[...(row.events??[]),{status,at:now,actor:"supplier",note:"供应商填写演示补货物流"}]};
  localStorage.setItem(key,JSON.stringify(rows.map(r=>r.id===id?next:r)));window.dispatchEvent(new Event(replenishmentChanged));return next;
 });
}
