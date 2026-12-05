/** Deny-by-default policy for the first production admin access endpoint.
 * Explicit deployment configuration is required; browser demo identity is never accepted.
 */
export type AdminAccessConfig={platformTenantId:string;projectId:string;allowedUserIds:ReadonlySet<string>;securityReaderIds?:ReadonlySet<string>;operationsReaderIds?:ReadonlySet<string>;supplyReviewerIds?:ReadonlySet<string>;ecologyReviewerIds?:ReadonlySet<string>;publisherIds?:ReadonlySet<string>;financeReaderIds?:ReadonlySet<string>;auditReaderIds?:ReadonlySet<string>;receiptReaderIds?:ReadonlySet<string>;afterSaleReaderIds?:ReadonlySet<string>};
export type AdminPermission="admin.access.read"|"admin.security.read"|"admin.operations.read"|"admin.supply.review"|"admin.ecology.review"|"admin.supply.publish"|"admin.finance.read"|"admin.audit.read"|"admin.supply.receipt.read"|"admin.ecology.aftersale.read";
export type AdminActor={tenantId:string;userId:string;permissions:readonly AdminPermission[]};
export function hasAdminPermission(actor:AdminActor,permission:AdminPermission){return actor.permissions.includes(permission)}
const canonical=(value:unknown)=>typeof value==="string"&&value.length>0&&value.length<=200&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value)?value:null;
export function readAdminAccessConfig(env:Record<string,string|undefined>):AdminAccessConfig|null{
 const platformTenantId=canonical(env.SHUOMI_ADMIN_PLATFORM_TENANT_ID),projectId=canonical(env.SHUOMI_ADMIN_ZITADEL_PROJECT_ID);
 const allowedUserIds=new Set((env.SHUOMI_ADMIN_ALLOWED_USER_IDS??"").split(",").map(s=>s.trim()).filter(Boolean));
 if(!platformTenantId||!projectId||!allowedUserIds.size||[...allowedUserIds].some(id=>!canonical(id)))return null;
 const securityReaderIds=new Set((env.SHUOMI_ADMIN_SECURITY_READER_IDS??"").split(",").map(s=>s.trim()).filter(Boolean));
 if([...securityReaderIds].some(id=>!canonical(id)||!allowedUserIds.has(id)))return null;
 const operationsReaderIds=new Set((env.SHUOMI_ADMIN_OPERATIONS_READER_IDS??"").split(",").map(s=>s.trim()).filter(Boolean));
 if([...operationsReaderIds].some(id=>!canonical(id)||!allowedUserIds.has(id)))return null;
 const supplyReviewerIds=new Set((env.SHUOMI_ADMIN_SUPPLY_REVIEWER_IDS??"").split(",").map(s=>s.trim()).filter(Boolean));
 const ecologyReviewerIds=new Set((env.SHUOMI_ADMIN_ECOLOGY_REVIEWER_IDS??"").split(",").map(s=>s.trim()).filter(Boolean));
 if([...supplyReviewerIds,...ecologyReviewerIds].some(id=>!canonical(id)||!allowedUserIds.has(id)))return null;
 const readSet=(key:string)=>new Set((env[key]??"").split(",").map(s=>s.trim()).filter(Boolean));
 const publisherIds=readSet("SHUOMI_ADMIN_SUPPLY_PUBLISHER_IDS"),financeReaderIds=readSet("SHUOMI_ADMIN_FINANCE_READER_IDS"),auditReaderIds=readSet("SHUOMI_ADMIN_AUDIT_READER_IDS"),receiptReaderIds=readSet("SHUOMI_ADMIN_SUPPLY_RECEIPT_READER_IDS"),afterSaleReaderIds=readSet("SHUOMI_ADMIN_ECOLOGY_AFTERSALE_READER_IDS");
 if([...publisherIds,...financeReaderIds,...auditReaderIds,...receiptReaderIds,...afterSaleReaderIds].some(id=>!canonical(id)||!allowedUserIds.has(id)))return null;
 return {platformTenantId,projectId,allowedUserIds,securityReaderIds,operationsReaderIds,supplyReviewerIds,ecologyReviewerIds,publisherIds,financeReaderIds,auditReaderIds,receiptReaderIds,afterSaleReaderIds};
}
/** Only fresh introspection claims for the explicitly configured project qualify.
 * Never infer platform authority from generic roles, tenant admin or client headers.
 */
export function resolveAdminActor(claims:unknown,sessionIdentity:{tenantId?:string|number;userId?:string|number},config:AdminAccessConfig,nowSeconds=Math.floor(Date.now()/1000)):AdminActor|null{
 if(!claims||typeof claims!=="object"||Array.isArray(claims))return null;
 const c=claims as Record<string,unknown>;
 const tenantId=canonical(c["urn:zitadel:iam:user:resourceowner:id"]),userId=canonical(c.sub);
 if(c.active!==true||!tenantId||!userId||tenantId!==config.platformTenantId||tenantId!==String(sessionIdentity.tenantId)||userId!==String(sessionIdentity.userId)||!config.allowedUserIds.has(userId))return null;
 if(typeof c.exp!=="number"||!Number.isSafeInteger(c.exp)||c.exp<=nowSeconds)return null;
 const audience=Array.isArray(c.aud)?c.aud:typeof c.aud==="string"?[c.aud]:[];
 if(!audience.includes(config.projectId))return null;
 const roles=c["urn:zitadel:iam:org:project:"+config.projectId+":roles"];
 if(!roles||typeof roles!=="object"||Array.isArray(roles)||!Object.hasOwn(roles,"platform_admin"))return null;
 const grant=(roles as Record<string,unknown>).platform_admin;
 if(!grant||typeof grant!=="object"||Array.isArray(grant)||!Object.hasOwn(grant,tenantId)||typeof (grant as Record<string,unknown>)[tenantId]!=="string")return null;
 const permissions:AdminPermission[]=["admin.access.read"];
 if(config.securityReaderIds?.has(userId))permissions.push("admin.security.read");
 if(config.operationsReaderIds?.has(userId))permissions.push("admin.operations.read");
 if(config.supplyReviewerIds?.has(userId))permissions.push("admin.supply.review");
 if(config.ecologyReviewerIds?.has(userId))permissions.push("admin.ecology.review");
 if(config.publisherIds?.has(userId))permissions.push("admin.supply.publish");
 if(config.financeReaderIds?.has(userId))permissions.push("admin.finance.read");
 if(config.auditReaderIds?.has(userId))permissions.push("admin.audit.read");
 if(config.receiptReaderIds?.has(userId))permissions.push("admin.supply.receipt.read");
 if(config.afterSaleReaderIds?.has(userId))permissions.push("admin.ecology.aftersale.read");
 return {tenantId,userId,permissions};
}
