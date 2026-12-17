import "server-only";
import {requireAdminReadAccess,adminResponse} from "@/lib/server/admin-access";
import {proxyEcoservices} from "@/lib/server/ecoservices-proxy";
import {ecoId,ecoPageSchema,ecoFinancialSchema} from "@/lib/api/ecoservices";
const fail=(status:number,error:string)=>adminResponse({error},status);
const positive=/^[1-9][0-9]{0,18}$/;
export async function readAdminEcologyAfterSale(request:Request,mode:"list"|"financial"){
 const access=await requireAdminReadAccess("admin.ecology.aftersale.read");if(access.response)return access.response;
 const {actor,token}=access;
 if(request.method!=="GET"||request.headers.has("content-encoding"))return fail(400,"invalid_aftersale_query");
 if(request.headers.get("X-Expected-User-ID")!==actor.userId)return fail(409,"identity_changed");
 const q=new URL(request.url).searchParams;
 const allowed=mode==="list"?["page","view"]:["id","version","page","view"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return fail(400,"invalid_aftersale_query");
 const page=q.get("page")??"1",view=q.get("view")??"requests",id=q.get("id"),version=q.get("version");
 if(!/^[1-9][0-9]{0,5}$/.test(page)||Number(page)>100000||!["requests","due-orders"].includes(view))return fail(400,"invalid_aftersale_query");
 if(mode==="financial"&&(!ecoId.safeParse(id).success||!version||!positive.test(version)||BigInt(version)>BigInt("9223372036854775807")))return fail(400,"invalid_aftersale_query");
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(45000)]);
 const read=(path:string)=>proxyEcoservices(new Request("https://internal.invalid/api/admin/ecoservices/"+path,{headers:{"X-Expected-User-ID":actor.userId},signal}),token,actor.userId);
 const status=(r:Response)=>r.status===401||r.status===403?403:r.status===404?404:503;
 try{
  const response=await read(view+"?page="+page+"&pageSize=20");
  if(!response.ok)return fail(status(response),"aftersale_source_unavailable");
  const p=ecoPageSchema.safeParse(await response.json());
  if(!p.success||!p.data.requests)return fail(503,"aftersale_source_unavailable");
  const rows=p.data.requests.map(v=>({id:v.id,title:v.title,state:v.state,version:v.version,financialState:v.financialState,financialHold:v.financialHold,financialReason:v.financialReason,fundsExpireAt:v.fundsExpireAt??null,updatedAt:v.updatedAt,orderId:v.orderId??null,refund:v.refund?{version:v.refund.version,amountMinor:v.refund.amountMinor,state:v.refund.state,reason:v.refund.reason,buyerConfirmed:v.refund.buyerConfirmed,providerConfirmed:v.refund.providerConfirmed}:null}));
  if(mode==="list")return adminResponse({scope:"ecology",view,page:Number(page),total:p.data.total,items:rows});
  const matches=rows.filter(v=>v.id===id&&v.version===version);
  if(matches.length!==1)return fail(409,"request_changed");
  if(!matches[0]!.orderId)return fail(409,"order_not_confirmed");
  const financial=await read("requests/"+id+"/financial");
  if(!financial.ok)return fail(status(financial),"financial_source_unavailable");
  const parsed=ecoFinancialSchema.safeParse(await financial.json());
  if(!parsed.success)return fail(503,"financial_source_unavailable");
  // Original channel amounts, not an independently computed platform ledger.
  return adminResponse({scope:"ecology",id,version,financial:parsed.data});
 }catch{return fail(503,"aftersale_source_unavailable")}
}
