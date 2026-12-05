import {adminResponse,requireAdminReadAccess} from "@/lib/server/admin-access";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(){
 const result=await requireAdminReadAccess();
 if(result.response)return result.response;
 // Deliberately disclose capabilities only: no customer data or credentials.
 return adminResponse({authenticated:true,permissions:result.actor.permissions});
}
