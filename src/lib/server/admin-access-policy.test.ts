import {describe,it,expect} from "vitest";
import {readAdminAccessConfig,resolveAdminActor,hasAdminPermission} from "./admin-access-policy";
const env={SHUOMI_ADMIN_PLATFORM_TENANT_ID:"platform",SHUOMI_ADMIN_ZITADEL_PROJECT_ID:"project",SHUOMI_ADMIN_ALLOWED_USER_IDS:"actor"};
const config=readAdminAccessConfig(env)!;
const session={tenantId:"platform",userId:"actor"};
const key="urn:zitadel:iam:org:project:project:roles";
const valid=()=>({active:true,sub:"actor","urn:zitadel:iam:user:resourceowner:id":"platform",exp:200,aud:["project"],[key]:{platform_admin:{platform:"example.invalid"}}});
describe("V8 admin policy",()=>{
 it("fails closed without all deployment settings",()=>{
  for(const k of Object.keys(env))expect(readAdminAccessConfig({...env,[k]:""})).toBeNull();
  expect(readAdminAccessConfig({})).toBeNull();
 });
 it("permits only capability read for a configured actor with fresh project and tenant grant",()=>{
  expect(resolveAdminActor(valid(),session,config,100)).toEqual({tenantId:"platform",userId:"actor",permissions:["admin.access.read"]});
 });
 it.each([
  {active:false},{exp:100},{exp:"200"},{aud:["other"]},{sub:"other"},
  {"urn:zitadel:iam:user:resourceowner:id":"other"},
  {[key]:{listingkit_admin:{platform:"example.invalid"}}},
  {[key]:{platform_admin:{other:"example.invalid"}}},
  {[key]:["platform_admin"]},
  {[key]:undefined,roles:["platform_admin"]},
  {[key]:undefined,"urn:zitadel:iam:org:project:other:roles":{platform_admin:{platform:"example.invalid"}}}
 ])("rejects invalid or unrelated token claim %j",patch=>{
  expect(resolveAdminActor({...valid(),...patch},session,config,100)).toBeNull();
 });
 it("rejects mismatched session and non-allowlisted actor even with role",()=>{
  expect(resolveAdminActor(valid(),{...session,userId:"other"},config,100)).toBeNull();
  expect(resolveAdminActor(valid(),{...session,tenantId:"other"},config,100)).toBeNull();
  expect(resolveAdminActor(valid(),session,{...config,allowedUserIds:new Set(["other"])},100)).toBeNull();
 });
});

describe("V8 least privilege",()=>{
 it("does not grant security inspection by default",()=>{
  const actor=resolveAdminActor(valid(),session,config,100)!;
  expect(hasAdminPermission(actor,"admin.security.read")).toBe(false);
 });
 it("grants security inspection only to explicitly configured verified actors",()=>{
  const additional=readAdminAccessConfig({...env,SHUOMI_ADMIN_SECURITY_READER_IDS:"actor"})!;
  const actor=resolveAdminActor(valid(),session,additional,100)!;
  expect(actor.permissions).toEqual(["admin.access.read","admin.security.read"]);
  expect(hasAdminPermission(actor,"admin.security.read")).toBe(true);
 });
 it("rejects a security reader outside the explicit admin allowlist",()=>{
  expect(readAdminAccessConfig({...env,SHUOMI_ADMIN_SECURITY_READER_IDS:"other"})).toBeNull();
 });
});

describe("V8 review privilege separation",()=>{
 it("requires separately assigned review privilege for each domain",()=>{
  const additional=readAdminAccessConfig({...env,SHUOMI_ADMIN_SUPPLY_REVIEWER_IDS:"actor"})!;
  const actor=resolveAdminActor(valid(),session,additional,100)!;
  expect(hasAdminPermission(actor,"admin.supply.review")).toBe(true);
  expect(hasAdminPermission(actor,"admin.ecology.review")).toBe(false);
  expect(hasAdminPermission(actor,"admin.operations.read")).toBe(false);
 });
 it("rejects unlisted reviewer",()=>{
  expect(readAdminAccessConfig({...env,SHUOMI_ADMIN_ECOLOGY_REVIEWER_IDS:"other"})).toBeNull();
 });
});

describe("V8 new independent privileges",()=>{
 it.each([["SUPPLY_PUBLISHER","admin.supply.publish"],["FINANCE_READER","admin.finance.read"],["AUDIT_READER","admin.audit.read"],["SUPPLY_RECEIPT_READER","admin.supply.receipt.read"],["ECOLOGY_AFTERSALE_READER","admin.ecology.aftersale.read"]] as const)("explicit privilege %s",(key,permission)=>{
  const configured=readAdminAccessConfig({...env,["SHUOMI_ADMIN_"+key+"_IDS"]:"actor"})!;
  expect(resolveAdminActor(valid(),session,configured,100)?.permissions).toEqual(["admin.access.read",permission]);
  expect(readAdminAccessConfig({...env,["SHUOMI_ADMIN_"+key+"_IDS"]:"outside"})).toBeNull();
 });
});
