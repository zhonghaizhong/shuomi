import { NextRequest, NextResponse } from "next/server";
import { serverAuth } from "@/auth";
import { verifyUpstreamRequestIdentity } from "@/lib/server/upstream-identity";
import { preferredAdminRequest, preferredAdminEndpoint, forwardPreferredAdmin } from "@/lib/server/preferred-admin-proxy";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(status:number,error:string)=>NextResponse.json({error},{status,headers:{"Cache-Control":"no-store"}});

export async function POST(request:NextRequest){
 // This administrative BFF is intended for the authenticated same-origin console.
 // Do not accept caller-provided bearer or identity headers.
 if(request.headers.has("authorization"))return fail(400,"session_required");
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail(403,"origin_rejected");
 if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return fail(415,"json_required");
 const endpoint=preferredAdminEndpoint(process.env.SHUOMI_PREFERRED_SUPPLY_ADMIN_URL);
 if(!endpoint)return fail(503,"preferred_supply_service_unavailable");
 const session=await serverAuth();
 const verified=await verifyUpstreamRequestIdentity(request,session);
 if(verified.response)return verified.response;
 if(!verified.identity||!verified.token)return fail(401,"authentication_required");
 let data:unknown;
 try{
  const raw=await request.text();
  if(raw.length>100000)return fail(413,"request_too_large");
  data=JSON.parse(raw);
 }catch{return fail(400,"invalid_json")}
 const parsed=preferredAdminRequest.safeParse(data);
 if(!parsed.success)return fail(400,"invalid_preferred_admin_command");
 // The remote domain owner must independently verify actor and authorization.
 const result=await forwardPreferredAdmin(endpoint,verified.token,parsed.data);
 return NextResponse.json(result.body,{status:result.status,headers:{"Cache-Control":"no-store"}});
}
