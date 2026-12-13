import {z} from "zod";
import {readBoundedStrictJSON} from "../api/strict-json-response";

const id=z.string().trim().min(1).max(128);
const revision=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const ids=z.array(id).min(1).max(500).refine(v=>new Set(v).size===v.length);
const categoryCommand=z.discriminatedUnion("kind",[
 z.strictObject({kind:z.literal("create"),category:z.strictObject({id,name:z.string().trim().min(1).max(80),sort:revision,enabled:z.boolean()})}),
 z.strictObject({kind:z.literal("edit"),id,name:z.string().trim().min(1).max(80),sort:revision}),
 z.strictObject({kind:z.literal("set-enabled"),id,enabled:z.boolean()}),
 z.strictObject({kind:z.literal("assign"),categoryId:id,productIds:ids}),
 z.strictObject({kind:z.literal("delete"),id}),
]);
export const preferredAdminRequest=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("categories")}),
 z.strictObject({action:z.literal("category-change"),expectedRevision:revision,command:categoryCommand}),
 z.strictObject({action:z.literal("products"),query:z.string().max(200),page:z.number().int().min(1).max(1000000),pageSize:z.number().int().min(1).max(100),categoryId:id.optional()}),
 z.strictObject({action:z.literal("preview"),operation:z.enum(["publish","withdraw"]),productIds:ids}),
 // Only an opaque preview ID is returned. All source facts and the saved preview
 // must be loaded by the domain owner, not submitted by the browser.
 z.strictObject({action:z.literal("execute"),previewId:id}),
]);
export type PreferredAdminRequest=z.infer<typeof preferredAdminRequest>;
const label=z.string().trim().min(1).max(200);
const categoryRow=z.strictObject({id,name:z.string().trim().min(1).max(80),sort:revision,enabled:z.boolean(),productCount:revision});
export const preferredCategoryPageSchema=z.strictObject({revision,items:z.array(categoryRow).max(10000)}).refine(p=>new Set(p.items.map(c=>c.id)).size===p.items.length);
const productRow=z.strictObject({id,name:label,categoryId:id.nullable(),status:z.enum(["pending","published","withdrawn","blocked"]),revision});
const productPage=z.strictObject({page:revision.positive(),pageSize:revision.min(1).max(100),total:revision,items:z.array(productRow).max(100)});
const previewLine=z.strictObject({productId:id,issues:z.array(z.string().min(1).max(500)).max(100)});
const previewResponse=z.strictObject({previewId:id,operation:z.enum(["publish","withdraw"]),lines:z.array(previewLine).min(1).max(500)});
const executionRow=z.discriminatedUnion("status",[
 z.strictObject({productId:id,status:z.literal("success"),publicationRevision:revision.positive()}),
 z.strictObject({productId:id,status:z.literal("blocked"),reason:z.string().min(1).max(500)}),
]);
const executeResponse=z.strictObject({previewId:id,results:z.array(executionRow).min(1).max(500)});
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
function validatedResponse(request:PreferredAdminRequest,body:unknown):unknown{
 switch(request.action){
 case "categories":return preferredCategoryPageSchema.parse(body);
 case "category-change":{const p=preferredCategoryPageSchema.parse(body);if(p.revision!==request.expectedRevision+1)throw Error("unexpected revision");return p}
 case "products":{const p=productPage.parse(body);if(p.page!==request.page||p.pageSize!==request.pageSize||p.items.length>p.pageSize||!unique(p.items.map(x=>x.id))||request.categoryId&&p.items.some(x=>x.categoryId!==request.categoryId))throw Error("unexpected page");return p}
 case "preview":{const p=previewResponse.parse(body);if(p.operation!==request.operation||p.lines.length!==request.productIds.length||!unique(p.lines.map(x=>x.productId))||p.lines.some(x=>!request.productIds.includes(x.productId)))throw Error("unexpected preview");return p}
 case "execute":{const p=executeResponse.parse(body);if(p.previewId!==request.previewId||!unique(p.results.map(x=>x.productId)))throw Error("unexpected receipt");return p}
 }
}
export type PreferredAdminProxyResult={status:number;body:unknown};
const result=(status:number,error:string):PreferredAdminProxyResult=>({status,body:{error}});
/** Extension must live at the existing supply-market owner's origin. */
export function preferredAdminEndpoint(configured:string|undefined,serviceBase:string|undefined):URL|null{
 if(!configured?.trim()||!serviceBase?.trim())return null;
 try{
  const url=new URL(configured),base=new URL(serviceBase);
  if(url.protocol!=="https:"||url.username||url.password||url.hash||url.search||base.username||base.password||base.hash||base.search||!["/api/v1","/api/v1/"].includes(base.pathname)||base.origin!==url.origin||!url.pathname.startsWith("/api/v1/admin/supply-market/"))return null;
  return url;
 }catch{return null}
}
/** The authoritative upstream must authenticate token and check permission,
 * preview ownership, current versions and atomic persistence. */
export async function forwardPreferredAdmin(
 endpoint:URL|null,token:string,request:PreferredAdminRequest,
 send:typeof fetch=fetch
):Promise<PreferredAdminProxyResult>{
 if(!endpoint)return result(503,"preferred_supply_service_unavailable");
 if(!token)return result(401,"authentication_required");
 const write=request.action==="execute"||request.action==="category-change";
 const signal=AbortSignal.timeout(15000);
 try{
  const response=await send(endpoint,{
   method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer "+token},
   body:JSON.stringify(request),cache:"no-store",redirect:"error",signal,
  });
  if([401,403,404,409,422,429].includes(response.status)){void response.body?.cancel().catch(()=>undefined);return result(response.status,response.status===409?"source_changed":response.status===403?"forbidden":response.status===401?"authentication_required":"preferred_supply_request_rejected")}
  if(response.status!==200){void response.body?.cancel().catch(()=>undefined);return result(response.status===503?503:502,write?"outcome_unknown":"preferred_supply_upstream_error")}
  const body=await readBoundedStrictJSON(response,2*1024*1024,signal);
  return {status:200,body:validatedResponse(request,body)};
 }catch{return result(502,write?"outcome_unknown":"preferred_supply_upstream_unavailable")}
}
