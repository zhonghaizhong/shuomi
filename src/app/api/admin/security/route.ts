import {adminResponse,requireAdminReadAccess} from "@/lib/server/admin-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 const result=await requireAdminReadAccess("admin.security.read");
 if(result.response)return result.response;
 // These are implemented authorization boundaries, not infrastructure health claims.
 // Do not disclose environment values, actual actor IDs, tokens or tenant identifiers.
 return adminResponse({
  policyVersion:1,
  accessMode:"read-only",
  identitySource:"verified-server-session-and-live-introspection",
  boundaries:{platformOrganization:"required",explicitActor:"required",projectScopedRole:"required",additionalPermission:"required",browserDemoIdentity:"rejected"},
  businessData:{authority:"not-integrated",writeAccess:"disabled",crossTenantAccess:"disabled"},
 });
}
