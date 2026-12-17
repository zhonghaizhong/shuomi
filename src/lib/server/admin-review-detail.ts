import "server-only";
import {requireAdminReadAccess,adminResponse} from "@/lib/server/admin-access";
import {proxySupplyMarket} from "@/lib/server/supply-market-proxy";
import {proxyEcoservices} from "@/lib/server/ecoservices-proxy";
import {marketID,marketRecordSchema,marketReleasesSchema} from "@/lib/contracts/supply-market";
import {ecoPageSchema} from "@/lib/api/ecoservices";
import type {AdminPermission} from "@/lib/server/admin-access-policy";
type Mode="supply"|"ecology"|"publication";
const permissions:Record<Mode,AdminPermission>={supply:"admin.supply.review",ecology:"admin.ecology.review",publication:"admin.supply.publish"};
const fail=(status:number,error:string)=>adminResponse({error},status);
const downstreamStatus=(r:Response)=>r.status===401||r.status===403?403:r.status===404?404:503;
export async function readAdminReviewDetail(request:Request,mode:Mode,operation:"detail"|"file"|"releases"="detail"){
 const access=await requireAdminReadAccess(permissions[mode]);if(access.response)return access.response;
 const {actor,token}=access;
 if(request.method!=="GET"||request.headers.has("content-encoding"))return fail(400,"invalid_detail_query");
 if(request.headers.get("X-Expected-User-ID")!==actor.userId)return fail(409,"review_identity_changed");
 if(operation==="file"&&mode==="publication"||operation==="releases"&&mode!=="publication")return fail(403,"detail_permission_denied");
 const q=new URL(request.url).searchParams,allowed=["recordId","revision",...(mode==="ecology"?["page"]:[]),...(operation==="file"?["fileId"]:operation==="releases"?["after"]:[])];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return fail(400,"invalid_detail_query");
 const record=q.get("recordId"),rev=q.get("revision"),file=q.get("fileId"),after=q.get("after"),page=q.get("page")??"1";
 if(!marketID.safeParse(record).success||!rev||!/^[1-9][0-9]{0,18}$/.test(rev)||BigInt(rev)>BigInt("9223372036854775807")||!/^[1-9][0-9]{0,5}$/.test(page)||Number(page)>100000||operation==="file"&&!marketID.safeParse(file).success||after!==null&&!marketID.safeParse(after).success)return fail(400,"invalid_detail_query");
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(45000)]);
 const upstream=(path:string)=>new Request("https://internal.invalid"+path,{headers:{"X-Expected-User-ID":actor.userId},signal});
 const supply=(path:string)=>proxySupplyMarket(upstream(path),token,actor.userId);
 const eco=(path:string)=>proxyEcoservices(upstream(path),token,actor.userId);
 try{
  let fileIds:string[]=[];
  if(mode==="ecology"){
   const res=await eco("/api/admin/ecoservices/applications?page="+page+"&pageSize=20");
   if(!res.ok)return fail(downstreamStatus(res),"detail_source_unavailable");
   const p=ecoPageSchema.safeParse(await res.json());
   if(!p.success||!p.data.applications)return fail(503,"detail_source_unavailable");
   const matches=p.data.applications.filter(v=>v.id===record);if(matches.length!==1)return fail(409,"detail_record_changed");
   const a=matches[0]!;if(a.version!==rev)return fail(409,"detail_record_changed");
   fileIds=a.fileIds;
   if(operation==="detail")return adminResponse({mode:"ecology",recordId:a.id,revision:a.version,state:a.state,title:a.companyName,fileIds,details:{registrationNumber:a.registrationNumber,categories:a.categories,regions:a.regions,agreementAccepted:a.agreementAccepted,agreementVersion:a.agreementVersion,onboardingState:a.onboardingState,reviewReason:a.reviewReason,updatedAt:a.updatedAt}});
  }else{
   const res=await supply("/api/admin/supply-market/records/"+record);
   if(!res.ok)return fail(downstreamStatus(res),"detail_source_unavailable");
   const p=marketRecordSchema.safeParse(await res.json());
   if(!p.success||p.data.id!==record)return fail(503,"detail_source_unavailable");
   const a=p.data;if(String(a.revision)!==rev)return fail(409,"detail_record_changed");
   fileIds=a.fileIds??[];
   if(operation==="detail")return adminResponse({mode,recordId:a.id,revision:String(a.revision),state:a.stage,title:a.product?.title??a.connection?.name??"未提供名称",fileIds:mode==="publication"?[]:fileIds,details:{kind:a.kind,disclosure:a.disclosure,cooperationConfirmed:a.cooperationConfirmed,createdAt:a.createdAt,product:a.product?{title:a.product.title,description:a.product.description??"",brand:a.product.brand??"",attributes:a.product.attributes??{},imageCount:a.product.images.length,images:a.product.images,variants:(a.product.variants??[]).map(v=>({title:v.title??"",sku:v.sku??"",stock:v.stock,price:v.price??null,currency:v.currency??"",attributes:v.attributes??{}}))}:null,supply:a.supply??null,connection:a.connection?{name:a.connection.name,categories:a.connection.categories}:null}});
   if(operation==="releases"){
    if(a.kind==="connection")return fail(400,"record_has_no_publication");
    const params=new URLSearchParams({limit:"20"});if(after)params.set("after",after);
    const response=await supply("/api/admin/supply-market/records/"+record+"/releases?"+params);
    if(!response.ok)return fail(downstreamStatus(response),"release_source_unavailable");
    const releases=marketReleasesSchema.safeParse(await response.json());
    if(!releases.success)return fail(503,"release_source_unavailable");
    return adminResponse({recordId:record,revision:rev,total:releases.data.total,nextCursor:releases.data.nextCursor??null,items:releases.data.items.map(v=>({id:v.id,title:v.product.title,channel:v.channel,revision:String(v.revision),active:v.active,publishedAt:v.publishedAt}))});
   }
  }
  if(operation!=="file"||!file||!fileIds.includes(file))return fail(403,"attachment_not_in_record");
  const response=mode==="ecology"?await eco("/api/admin/ecoservices/files/"+file):await supply("/api/admin/supply-market/records/"+record+"/files/"+file);
  if(!response.ok)return fail(downstreamStatus(response),"attachment_unavailable");
  const type=response.headers.get("Content-Type")??"";
  const extension=({"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","text/plain; charset=utf-8":"txt"} as Record<string,string>)[type];
  if(!extension)return fail(503,"attachment_invalid");
  const buffer=await response.arrayBuffer();if(!buffer.byteLength||buffer.byteLength>20*1024*1024)return fail(503,"attachment_invalid");
  return new Response(buffer,{headers:{"Content-Type":type,"Content-Disposition":'attachment; filename="qualification-'+file+'.'+extension+'"',"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox","Referrer-Policy":"no-referrer"}});
 }catch{return fail(503,"detail_source_unavailable")}
}
