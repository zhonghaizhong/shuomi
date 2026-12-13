import {z} from "zod";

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
export type PreferredAdminProxyResult={status:number;body:unknown};
const result=(status:number,error:string):PreferredAdminProxyResult=>({status,body:{error}});
export function preferredAdminEndpoint(configured:string|undefined):URL|null{
 if(!configured?.trim())return null;
 try{
  const url=new URL(configured);
  // Never forward credentials over plaintext or through an embedded credential.
  if(url.protocol!=="https:"||url.username||url.password||url.hash||url.search)return null;
  return url;
 }catch{return null}
}
/** The authoritative upstream must authenticate the token and check permission,
 * current platform/organization scope, preview ownership, and atomic persistence.
 * This proxy never accepts client identities, facts, pricing or publication rows. */
export async function forwardPreferredAdmin(
 endpoint:URL|null,token:string,request:PreferredAdminRequest,
 send:typeof fetch=fetch
):Promise<PreferredAdminProxyResult>{
 if(!endpoint)return result(503,"preferred_supply_service_unavailable");
 if(!token)return result(401,"authentication_required");
 try{
  const response=await send(endpoint,{
   method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer "+token},
   body:JSON.stringify(request),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
  });
  if([401,403,404,409,422,429,503].includes(response.status))return result(response.status,response.status===409?"source_changed":response.status===403?"forbidden":response.status===401?"authentication_required":"preferred_supply_request_rejected");
  if(!response.ok)return result(502,"preferred_supply_upstream_error");
  if(!response.headers.get("content-type")?.toLowerCase().includes("application/json"))return result(502,"preferred_supply_invalid_response");
  const body:unknown=await response.json();
  if(!body||typeof body!=="object"||Array.isArray(body))return result(502,"preferred_supply_invalid_response");
  return {status:response.status,body};
 }catch{return result(502,"preferred_supply_upstream_unavailable")}
}
