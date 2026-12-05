import {adminResponse,requireAdminReadAccess} from "@/lib/server/admin-access";
import {readAdminOperationsSummary} from "@/lib/server/admin-operations-summary";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const result=await requireAdminReadAccess("admin.operations.read");
 if(result.response)return result.response;
 // No caller-provided filters or tenant override; only fixed platform aggregates.
 const url=new URL(request.url);
 if(url.search)return adminResponse({error:"invalid_summary_request"},400);
 const summary=await readAdminOperationsSummary(result.actor,result.token,request.signal);
 const available=summary.ecology.status==="available"||summary.supplyMarket.status==="available";
 return adminResponse(summary,available?200:503);
}
