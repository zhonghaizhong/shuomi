import "server-only";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {requireAdminReadAccess,adminResponse} from "@/lib/server/admin-access";
import {proxySupplyMarket} from "@/lib/server/supply-market-proxy";
import {proxyEcoservices} from "@/lib/server/ecoservices-proxy";
import {marketCommandSchema,marketReceiptSchema,marketID} from "@/lib/contracts/supply-market";
import {ecoId,ecoResultSchema} from "@/lib/api/ecoservices";
import {readBoundedStrictJSON} from "@/lib/api/strict-json-response";
import {hasTrustedSameOriginWrite} from "@/lib/server/same-origin-write";
import {logRequestInfo,logRequestWarn} from "@/lib/server/request-log";
type Domain="supply"|"ecology"|"supply-publication";
const ecoDecision=z.object({id:ecoId,action:z.enum(["approve","reject"]),reason:z.string().trim().min(1).max(2000)}).strict();
const failure=(status:number,error:string)=>adminResponse({error},status);
/** The existing domain service owns revision checks, idempotency, decisions
 * and durable audit. This adapter never retries or invents a successful receipt.
 */
export async function submitAdminReview(request:Request,domain:Domain){
 const requestId=randomUUID();
 if(request.method!=="POST"||new URL(request.url).search||request.headers.has("content-encoding"))return failure(400,"invalid_review_request");
 if(!hasTrustedSameOriginWrite(request))return failure(403,"review_origin_denied");
 const access=await requireAdminReadAccess(domain==="supply-publication"?"admin.supply.publish":domain==="supply"?"admin.supply.review":"admin.ecology.review");
 if(access.response)return access.response;
 // Production writes require an explicit deployment opt-in after identity and domain-contract validation.
 if(process.env.SHUOMI_ADMIN_REVIEW_WRITES_ENABLED!=="true")return failure(403,"admin_review_writes_disabled");
 const {actor,token}=access;
 if(request.headers.get("X-Expected-User-ID")!==actor.userId)return failure(409,"review_identity_changed");
 const idempotencyKey=request.headers.get("Idempotency-Key"),revision=request.headers.get("If-Match");
 if(!(domain!=="ecology"?marketID:ecoId).safeParse(idempotencyKey).success||!revision||!/^"[1-9][0-9]{0,18}"$/.test(revision)||BigInt(revision.slice(1,-1))>BigInt("9223372036854775807"))return failure(400,"invalid_review_precondition");
 let input:unknown;
 try{input=await readBoundedStrictJSON(new Response(request.body,{headers:{"Content-Type":request.headers.get("Content-Type")??""}}),65536,AbortSignal.any([request.signal,AbortSignal.timeout(10000)]))}catch{return failure(400,"invalid_review_request")}
 let path:string,body:unknown,targetId:string,action:string;
 if(domain!=="ecology"){
  const parsed=marketCommandSchema.safeParse(input);
  if(!parsed.success)return failure(400,"invalid_review_action");
  const a=parsed.data.action;
  if(domain==="supply-publication"?!(a==="publish"||a==="revoke"):!(a==="approve"||a==="reject"||a==="request_supplement"||a==="evaluate"||a==="confirm_plan"||a==="close"))return failure(400,"invalid_review_action");
  if(!("id" in parsed.data)||!("expectedRevision" in parsed.data))return failure(400,"invalid_review_action");
  const decision=parsed.data;
  if(revision!=='"'+decision.expectedRevision+'"')return failure(400,"invalid_review_precondition");
  path="/api/admin/supply-market/commands";body=decision;targetId=decision.id;action=decision.action;
 }else{
  const parsed=ecoDecision.safeParse(input);
  if(!parsed.success)return failure(400,"invalid_review_action");
  const decision=parsed.data;
  path="/api/admin/ecoservices/applications/"+decision.id+"/"+decision.action;body={reason:decision.reason};targetId=decision.id;action=decision.action;
 }
 if(request.signal.aborted)return failure(408,"review_request_cancelled");
 const headers=new Headers({"Content-Type":"application/json","X-Expected-User-ID":actor.userId,"Idempotency-Key":idempotencyKey!,"If-Match":revision,"Origin":request.headers.get("Origin")!});
 const site=request.headers.get("sec-fetch-site");if(site)headers.set("sec-fetch-site",site);
 const upstream=new Request(new URL(path,request.url),{method:"POST",headers,body:JSON.stringify(body),signal:request.signal});
 const audit={requestId,actorId:actor.userId,actorTenant:actor.tenantId,domain,action,targetId,idempotencyKey:idempotencyKey!,revision};
 // Operational log only, not a substitute for durable domain audit storage.
 logRequestInfo("admin review dispatched",audit);
 try{
  const response=domain!=="ecology"?await proxySupplyMarket(upstream,token,actor.userId):await proxyEcoservices(upstream,token,actor.userId);
  if(!response.ok){
   const uncertain=response.status>=500||response.status===408;
   logRequestWarn("admin review outcome",{...audit,status:response.status,outcome:uncertain?"unknown":"rejected"});
   return failure(uncertain?502:response.status>=400&&response.status<500?response.status:502,uncertain?"review_outcome_unknown":"review_rejected");
  }
  const result=await response.json();
  if(domain!=="ecology"){
   const parsed=marketReceiptSchema.safeParse(result);
   if(!parsed.success||parsed.data.recordId!==targetId||BigInt(parsed.data.revision)<=BigInt(revision.slice(1,-1)))throw Error("invalid receipt");
   logRequestInfo("admin review outcome",{...audit,status:200,outcome:"confirmed"});
   return adminResponse({recordId:targetId,revision:String(parsed.data.revision),operationId:parsed.data.operationId,replayed:parsed.data.replayed,...(domain==="supply-publication"?{releaseId:parsed.data.releaseId??null}:{})});
  }
  const parsed=ecoResultSchema.safeParse(result),application=parsed.success?parsed.data.application:undefined;
  if(!application||application.id!==targetId||BigInt(application.version)<=BigInt(revision.slice(1,-1))||application.state!==(action==="approve"?"APPROVED":"REJECTED"))throw Error("invalid receipt");
  logRequestInfo("admin review outcome",{...audit,status:200,outcome:"confirmed"});
  return adminResponse({recordId:application.id,revision:application.version,state:application.state});
 }catch{
  logRequestWarn("admin review outcome",{...audit,status:502,outcome:"unknown"});
  return failure(502,"review_outcome_unknown");
 }
}
