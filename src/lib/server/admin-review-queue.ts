import "server-only";
import {requireAdminReadAccess,adminResponse} from "@/lib/server/admin-access";
import {proxySupplyMarket} from "@/lib/server/supply-market-proxy";
import {proxyEcoservices} from "@/lib/server/ecoservices-proxy";
import {marketID,marketRecordsSchema,marketEventsSchema} from "@/lib/contracts/supply-market";
import {ecoPageSchema} from "@/lib/api/ecoservices";
import type {AdminPermission} from "@/lib/server/admin-access-policy";

type Mode="supply"|"ecology"|"publication"|"history";
const failure=(status:number,error:string)=>adminResponse({error},status);
const permission:Record<Mode,AdminPermission>={supply:"admin.supply.review",ecology:"admin.ecology.review",publication:"admin.supply.publish",history:"admin.supply.review"};
const keys:Record<Mode,readonly string[]>={supply:["after","kind"],publication:["after","kind"],history:["recordId","after"],ecology:["page"]};
export async function readAdminReviewQueue(request:Request,mode:Mode){
 const access=await requireAdminReadAccess(permission[mode]);if(access.response)return access.response;
 const {actor,token}=access;
 if(request.method!=="GET"||request.headers.has("content-encoding"))return failure(400,"invalid_review_query");
 if(request.headers.get("X-Expected-User-ID")!==actor.userId)return failure(409,"review_identity_changed");
 const q=new URL(request.url).searchParams;
 for(const [k,v] of q){
  if(!keys[mode].includes(k)||q.getAll(k).length!==1)return failure(400,"invalid_review_query");
  if((k==="after"||k==="recordId")&&!marketID.safeParse(v).success)return failure(400,"invalid_review_query");
  if(k==="kind"&&!["official","selected","connection"].includes(v))return failure(400,"invalid_review_query");
  if(k==="page"&&(!/^[1-9][0-9]{0,5}$/.test(v)||Number(v)>100000))return failure(400,"invalid_review_query");
 }
 const recordId=q.get("recordId");
 if(mode==="history"&&!recordId)return failure(400,"invalid_review_query");
 const params=new URLSearchParams();
 if(mode==="ecology"){params.set("page",q.get("page")??"1");params.set("pageSize","20")}
 else {params.set("limit","20");if(q.has("after"))params.set("after",q.get("after")!);if(q.has("kind"))params.set("kind",q.get("kind")!)}
 const path=mode==="ecology"?"/api/admin/ecoservices/applications":mode==="history"?"/api/admin/supply-market/records/"+recordId+"/events":"/api/admin/supply-market/records";
 try{
  const upstream=new Request("https://internal.invalid"+path+"?"+params.toString(),{method:"GET",headers:{"X-Expected-User-ID":actor.userId},signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])});
  const result=mode==="ecology"?await proxyEcoservices(upstream,token,actor.userId):await proxySupplyMarket(upstream,token,actor.userId);
  if(!result.ok)return failure(result.status===401||result.status===403?403:503,"review_source_unavailable");
  const data:unknown=await result.json();
  if(mode==="ecology"){
   const p=ecoPageSchema.safeParse(data);
   if(!p.success||!p.data.applications)return failure(503,"review_source_unavailable");
   return adminResponse({mode:"read-only",page:Number(params.get("page")),total:p.data.total,items:p.data.applications.map(v=>({id:v.id,title:v.companyName,state:v.state,revision:v.version,updatedAt:v.updatedAt,attachmentCount:v.fileIds.length}))});
  }
  if(mode==="history"){
   const p=marketEventsSchema.safeParse(data);
   if(!p.success||p.data.items.some(v=>v.recordId!==recordId))return failure(503,"review_source_unavailable");
   return adminResponse({mode:"read-only",recordId,total:p.data.total,nextCursor:p.data.nextCursor??null,items:p.data.items.map(v=>({id:v.id,recordId:v.recordId,action:v.action,state:v.stage,createdAt:v.createdAt,note:v.note,actorId:v.actorId}))});
  }
  const p=marketRecordsSchema.safeParse(data);
  if(!p.success)return failure(503,"review_source_unavailable");
  return adminResponse({mode:"read-only",total:p.data.total,nextCursor:p.data.nextCursor??null,items:p.data.items.map(v=>({id:v.id,kind:v.kind,title:v.product?.title??v.connection?.name??"未提供名称",state:v.stage,revision:String(v.revision),cooperationConfirmed:v.cooperationConfirmed,createdAt:v.createdAt,attachmentCount:v.fileIds?.length??0}))});
 }catch{return failure(503,"review_source_unavailable")}
}
