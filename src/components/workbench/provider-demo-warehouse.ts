/** Repository demo only. No production warehouse certification, receipt or shipping. */
export type WarehouseAssignment={kind:"platform"|"supplier";id:string;name:string;revision:string};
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
export function approvedWarehouse(org:string,supply:{warehouseMode?:string;warehouseId?:string;warehouseName?:string}):WarehouseAssignment|undefined{
 if(org!=="SM-ENT-000001"||supply.warehouseMode!=="已验证自有仓"||!supply.warehouseId)return undefined;
 try{
  const rows=JSON.parse(localStorage.getItem("shuomi:preferred-warehouse-register-demo-v1:"+encodeURIComponent(org))||"[]");
  const row=Array.isArray(rows)&&rows.find(r=>r.id===supply.warehouseId&&r.status==="已验证"&&typeof r.name==="string"&&r.name.trim());
  if(row)return {kind:"supplier",id:row.id,name:row.name,revision:"DEMO-VERIFIED:"+row.id};
 }catch{}
 return undefined;
}
export function validWarehouse(value:unknown):value is WarehouseAssignment{
 if(!value||typeof value!=="object")return false;
 const w=value as WarehouseAssignment;
 return ["platform","supplier"].includes(w.kind)&&[w.id,w.name,w.revision].every(s=>typeof s==="string"&&s.trim().length>0&&s.length<=200);
}
export function warehouseLabel(w:WarehouseAssignment|undefined){return w?.kind==="platform"?"硕米仓库":w?.kind==="supplier"?"认证自有仓":"待核实";}
export type DemoReplenishment={id:string;productId:string;warehouse:WarehouseAssignment;lines:{sku:string;quantity:number}[];createdAt:string;expectedDate:string;note:string;status:"待硕米确认"};
const key="shuomi:demo-replenishment-v1:SM-ENT-000001:admin";
export const replenishmentChanged="shuomi:demo-replenishment-changed";
export function readDemoReplenishments(org:string,member:string):DemoReplenishment[]{
 if(org!=="SM-ENT-000001"||member!=="admin")return [];
 try{const rows=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==="string"&&r.productId==="SMYX-DEMO-001"&&validWarehouse(r.warehouse)&&r.warehouse.kind==="platform"&&Array.isArray(r.lines)&&r.status==="待硕米确认"):[]}catch{return []}
}
export async function requestDemoReplenishment(org:string,member:string,productId:string,lines:DemoReplenishment["lines"],expectedDate:string,note:string){
 const w=apparelWarehouse(productId);
 if(org!=="SM-ENT-000001"||member!=="admin"||!w||w.kind!=="platform"||!navigator.locks?.request)throw Error("当前商品不允许向硕米仓库申请补货");
 const allowed=["SMYX-001-BK-M","SMYX-001-BK-L","SMYX-001-WH-M","SMYX-001-WH-L"];
 if(!lines.length||lines.length>allowed.length||new Set(lines.map(l=>l.sku)).size!==lines.length||lines.some(l=>!allowed.includes(l.sku)||!Number.isSafeInteger(l.quantity)||l.quantity<=0||l.quantity>100000)||!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate)||!Number.isFinite(Date.parse(expectedDate))||expectedDate<new Date().toISOString().slice(0,10)||note.length>500)throw Error("请检查补货 SKU、数量、预计日期及备注");
 return navigator.locks.request(key+":write",()=>{
  const raw=localStorage.getItem(key),rows=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length!==readDemoReplenishments(org,member).length)throw Error("补货记录异常，请勿覆盖原数据");
  if(rows.some((r:DemoReplenishment)=>r.productId===productId&&r.status==="待硕米确认"))throw Error("已有待确认补货单，请先查看现有申请");
  const row:DemoReplenishment={id:"BH-DEMO-"+crypto.randomUUID(),productId,warehouse:w,lines,expectedDate,note,status:"待硕米确认",createdAt:new Date().toISOString()};
  localStorage.setItem(key,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(replenishmentChanged));return row;
 });
}
