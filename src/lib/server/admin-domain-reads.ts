import "server-only";
import {requireAdminReadAccess,adminResponse} from "@/lib/server/admin-access";
import {proxyCommercialBilling} from "@/lib/server/commercial-billing-proxy";
import {proxyCommercialRead} from "@/lib/server/commercial-proxy";
import {proxyAccountAuditSummary} from "@/lib/server/account-audit-proxy";
import {proxySupplyMarket} from "@/lib/server/supply-market-proxy";
import {parseCommercialOverview} from "@/lib/api/commercial";
import {parseCommercialWallet,parseCommercialResources} from "@/lib/api/commercial-billing";
import {parseStorageSummary} from "@/lib/api/storage-capacity";
import {parseAccountAuditSummary} from "@/lib/api/account-audit";
import {marketID,marketReceiptSchema} from "@/lib/contracts/supply-market";
import {WORKBENCH_COOKIE_NAME} from "@/lib/server/workbench-proxy";
import type {AdminActor} from "@/lib/server/admin-access-policy";
const id=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const failure=(status:number,error:string)=>adminResponse({error},status);
type Source<T>={status:"available";value:T}|{status:"denied"|"unavailable"};
function scopedRequest(path:string,actor:AdminActor,signal:AbortSignal){
 if(!id.test(actor.tenantId)||!id.test(actor.userId))throw Error("invalid scope");
 return new Request("https://internal.invalid"+path,{method:"GET",headers:{"X-Expected-User-ID":actor.userId,"X-Expected-Organization-ID":actor.tenantId,cookie:WORKBENCH_COOKIE_NAME+"="+encodeURIComponent(actor.tenantId)},signal});
}
async function source<T>(read:()=>Promise<Response>,parse:(value:unknown)=>T|null):Promise<Source<T>>{
 try{
  const response=await read();
  if(!response.ok)return {status:response.status===401||response.status===403?"denied":"unavailable"};
  const value=parse(await response.json());
  return value===null?{status:"unavailable"}:{status:"available",value};
 }catch{return {status:"unavailable"}}
}
export async function adminFinanceGET(request:Request){
 const access=await requireAdminReadAccess("admin.finance.read");if(access.response)return access.response;
 if(new URL(request.url).search)return failure(400,"invalid_finance_request");
 const {actor,token}=access;
 if(!id.test(actor.tenantId)||!id.test(actor.userId))return failure(403,"finance_scope_denied");
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(20000)]);
 const billing=(path:string)=>proxyCommercialBilling(scopedRequest(path,actor,signal),token,actor.userId);
 const [overview,wallet,resources,storage]=await Promise.all([
  source(()=>proxyCommercialRead(scopedRequest("/api/workbench/commercial/overview",actor,signal),token),v=>{const p=parseCommercialOverview(v);return p?.organization_id===actor.tenantId?{observedAt:p.observed_at,basePlan:p.base_plan,storeServices:p.store_services}:null}),
  source(()=>billing("/api/workbench/commercial/wallet"),v=>{const p=parseCommercialWallet(v);return p?.organization_id===actor.tenantId?{currency:p.currency,availableMinor:p.available_minor,reservedMinor:p.reserved_minor,debtMinor:p.debt_minor,lifetimeTopupMinor:p.lifetime_topup_minor,lifetimeSpendMinor:p.lifetime_spend_minor,observedAt:p.observed_at}:null}),
  source(()=>billing("/api/workbench/commercial/resources"),v=>{const p=parseCommercialResources(v);return p?.organization_id===actor.tenantId?{observedAt:p.observed_at,resources:p.resources}:null}),
  source(()=>billing("/api/workbench/storage/summary"),v=>{const p=parseStorageSummary(v);if(p?.organization_id!==actor.tenantId)return null;const s=p.summary;return {quotaBytes:s.quota_bytes,occupiedBytes:s.occupied_bytes,reservedBytes:s.reserved_bytes,remainingBytes:s.remaining_bytes,overageBytes:s.overage_bytes,observedAt:s.observed_at}})
 ]);
 return adminResponse({scope:"verified-platform-organization",mode:"read-only",overview,wallet,resources,storage},[overview,wallet,resources,storage].some(x=>x.status==="available")?200:503);
}
export async function adminAuditGET(request:Request){
 const access=await requireAdminReadAccess("admin.audit.read");if(access.response)return access.response;
 if(new URL(request.url).search)return failure(400,"invalid_audit_request");
 const {actor,token}=access;
 const audit=await source(()=>proxyAccountAuditSummary(scopedRequest("/api/account/audit/summary",actor,AbortSignal.any([request.signal,AbortSignal.timeout(20000)])),token,actor.userId),v=>{
  const p=parseAccountAuditSummary(v);return p.userId===actor.userId&&p.effectiveOrganizationId===actor.tenantId?{coverage:p.coverage,window:p.window,counts:p.counts}:null;
 });
 return adminResponse({scope:"verified-platform-organization",mode:"read-only",audit},audit.status==="available"?200:503);
}
export async function adminSupplyReceiptGET(request:Request){
 const access=await requireAdminReadAccess("admin.supply.receipt.read");if(access.response)return access.response;
 const {actor,token}=access,url=new URL(request.url),key=url.searchParams.get("key"),record=url.searchParams.get("recordId");
 if([...url.searchParams.keys()].length!==2||!marketID.safeParse(key).success||!marketID.safeParse(record).success)return failure(400,"invalid_receipt_request");
 if(request.headers.get("X-Expected-User-ID")!==actor.userId)return failure(409,"receipt_identity_changed");
 const receipt=await source(()=>proxySupplyMarket(new Request("https://internal.invalid/api/admin/supply-market/by-key/"+key,{method:"GET",headers:{"X-Expected-User-ID":actor.userId},signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])}),token,actor.userId),v=>{
  const p=marketReceiptSchema.safeParse(v);return p.success&&p.data.recordId===record?{recordId:p.data.recordId,operationId:p.data.operationId,revision:String(p.data.revision),releaseId:p.data.releaseId??null,replayed:p.data.replayed}:null;
 });
 return adminResponse({mode:"read-only",receipt},receipt.status==="available"?200:receipt.status==="denied"?403:503);
}
