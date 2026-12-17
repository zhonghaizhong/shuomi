import "server-only";
import {NextResponse} from "next/server";
import {serverAuth} from "@/auth";
import {getZitadelAuthOptions,readZitadelIdentityFromSession,readZitadelSessionError,readZitadelSessionIssuerURL,readZitadelSessionClientID} from "@/lib/server/zitadel-auth";
import {readZitadelServerAccessToken} from "@/lib/server/zitadel-server-token";
import {readAdminAccessConfig,resolveAdminActor,hasAdminPermission,type AdminPermission,type AdminActor} from "@/lib/server/admin-access-policy";

/** Server-only result. Never serialize this object or its token to a response. */
export type AdminAccessResult={actor:AdminActor;token:string;response?:never}|{actor?:never;token?:never;response:NextResponse};
export function adminResponse(body:unknown,status=200){
 return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
}
const denied=(status:number,code:string):AdminAccessResult=>({response:adminResponse({error:code},status)});
/** Reads the server's encrypted Auth.js session. No request-controlled tenant,
 * actor, role or bearer override is accepted at this admin boundary.
 */
export async function requireAdminReadAccess(permission:AdminPermission="admin.access.read"):Promise<AdminAccessResult>{
 try{
  const config=readAdminAccessConfig(process.env),options=getZitadelAuthOptions();
  if(!config||!options?.clientSecret||!options.projectId||options.projectId!==config.projectId)return denied(503,"admin_access_not_configured");
  const issuer=new URL(options.issuerUrl);
  if(issuer.protocol!=="https:"||issuer.username||issuer.password)return denied(503,"admin_access_not_configured");
  const session=await serverAuth();
  const identity=readZitadelIdentityFromSession(session),token=readZitadelServerAccessToken(session);
  if(!identity||!token||readZitadelSessionError(session)||readZitadelSessionIssuerURL(session)!==options.issuerUrl||readZitadelSessionClientID(session)!==options.clientId)return denied(401,"admin_authentication_required");
  if(String(identity.tenantId)!==config.platformTenantId||!config.allowedUserIds.has(String(identity.userId)))return denied(403,"admin_access_denied");
  const discoveryResponse=await fetch(options.issuerUrl+"/.well-known/openid-configuration",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!discoveryResponse.ok)return denied(503,"admin_identity_unavailable");
  const discovery:unknown=await discoveryResponse.json();
  if(!discovery||typeof discovery!=="object"||Reflect.get(discovery,"issuer")!==options.issuerUrl||typeof Reflect.get(discovery,"introspection_endpoint")!=="string")return denied(503,"admin_identity_unavailable");
  const endpoint=new URL(Reflect.get(discovery,"introspection_endpoint"));
  if(endpoint.protocol!=="https:"||endpoint.origin!==issuer.origin||endpoint.username||endpoint.password)return denied(503,"admin_identity_unavailable");
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Authorization:"Basic "+Buffer.from(options.clientId+":"+options.clientSecret).toString("base64")},body:new URLSearchParams({token,token_type_hint:"access_token"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return denied(503,"admin_identity_unavailable");
  const claims:unknown=await response.json();
  if(!claims||typeof claims!=="object"||Reflect.get(claims,"active")!==true)return denied(401,"admin_authentication_required");
  const actor=resolveAdminActor(claims,identity,config);
  return actor&&hasAdminPermission(actor,permission)?{actor,token}:denied(403,"admin_access_denied");
 }catch{return denied(503,"admin_identity_unavailable")}
}
