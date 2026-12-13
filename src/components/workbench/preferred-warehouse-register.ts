/** Existing local showcase registry. Only the designated demo workspace shares
 * verification decisions with admin. Original warehouse submissions are immutable. */
export type PreferredWarehouseRow={id:string;name:string;address:string;status:"已验证"|"待验证"|"验证失效";revision?:number;applicationId?:string;createdAt?:string;reviewNote?:string;reviewedAt?:string};
export const preferredWarehouseKey=(org:string)=>"shuomi:preferred-warehouse-register-demo-v1:"+encodeURIComponent(org);
export function readPreferredWarehouseRegister(org:string):PreferredWarehouseRow[]{
 const rows=JSON.parse(localStorage.getItem(preferredWarehouseKey(org))||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||rows.some(r=>!r||typeof r.id!=="string"||!r.id.trim()||r.id.length>200||typeof r.name!=="string"||!r.name.trim()||r.name.length>200||typeof r.address!=="string"||!r.address.trim()||r.address.length>500||!["已验证","待验证","验证失效"].includes(r.status)||!Number.isSafeInteger(r.revision??0)||(r.revision??0)<0||r.applicationId!==undefined&&(typeof r.applicationId!=="string"||!r.applicationId.trim())))throw Error("自有仓登记记录异常，停止写入");
 return rows;
}
export function findVerifiedPreferredWarehouse(org:string,supply:{warehouseMode?:string;warehouseId?:string;warehouseName?:string;warehouseAddress?:string}){
 if(!["已验证自有仓","新增自有仓"].includes(supply.warehouseMode??"")||!supply.warehouseId)return undefined;
 try{const row=readPreferredWarehouseRegister(org).find(r=>r.id===supply.warehouseId&&r.status==="已验证");
  return row&&(!supply.warehouseName||row.name===supply.warehouseName)&&(!supply.warehouseAddress||row.address===supply.warehouseAddress)?row:undefined;
 }catch{return undefined}
}
