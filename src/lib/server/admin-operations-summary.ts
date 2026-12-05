import "server-only";
import {proxyEcoservices} from "@/lib/server/ecoservices-proxy";
import {proxySupplyMarket} from "@/lib/server/supply-market-proxy";
import {ecoPageSchema} from "@/lib/api/ecoservices";
import {marketRecordsSchema} from "@/lib/contracts/supply-market";
import type {AdminActor} from "@/lib/server/admin-access-policy";
import {hasAdminPermission} from "@/lib/server/admin-access-policy";

type SourceResult={status:"available";total:string}|{status:"unavailable"|"denied"};
/** Reuse established domain adapters and their authority. No raw domain
 * records, credentials, caller-supplied paths, or tenant override escape. */
export async function readAdminOperationsSummary(actor:AdminActor,token:string,signal:AbortSignal){
 if(!hasAdminPermission(actor,"admin.operations.read"))throw Error("permission denied");
 const request=(path:string)=>new Request("https://internal.invalid"+path,{method:"GET",headers:{"X-Expected-User-ID":actor.userId},signal});
 const unavailable=(status:number):SourceResult=>({status:status===401||status===403?"denied":"unavailable"});
 const eco=async():Promise<SourceResult>=>{
  try{
   const response=await proxyEcoservices(request("/api/admin/ecoservices/requests?page=1&pageSize=1"),token,actor.userId);
   if(!response.ok)return unavailable(response.status);
   const page=ecoPageSchema.safeParse(await response.json());
   return page.success&&Array.isArray(page.data.requests)?{status:"available",total:page.data.total}:{status:"unavailable"};
  }catch{return {status:"unavailable"}}
 };
 const supply=async():Promise<SourceResult>=>{
  try{
   const response=await proxySupplyMarket(request("/api/admin/supply-market/records?limit=1"),token,actor.userId);
   if(!response.ok)return unavailable(response.status);
   const page=marketRecordsSchema.safeParse(await response.json());
   return page.success?{status:"available",total:String(page.data.total)}:{status:"unavailable"};
  }catch{return {status:"unavailable"}}
 };
 const [ecology,supplyMarket]=await Promise.all([eco(),supply()]);
 return {scope:"platform-aggregate",mode:"read-only",ecology,supplyMarket};
}
