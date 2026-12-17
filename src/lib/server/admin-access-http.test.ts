// @vitest-environment node
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const mock=vi.hoisted(()=>({auth:vi.fn(),options:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/auth",()=>({serverAuth:mock.auth}));
vi.mock("@/auth.config",()=>({getZitadelAuthOptions:mock.options}));
import {GET as access} from "@/app/api/admin/access/route";
import {GET as security} from "@/app/api/admin/security/route";
import {ZITADEL_IDENTITY_VERSION} from "@/lib/server/zitadel-identity";
const issuer="https://identity.example.invalid";
const project="project";
const session=()=>({identity:{tenantId:"platform",userId:"actor"},identityVersion:ZITADEL_IDENTITY_VERSION,issuerUrl:issuer,clientId:"client",accessToken:"test-only-token"});
const claims=()=>({active:true,sub:"actor","urn:zitadel:iam:user:resourceowner:id":"platform",exp:Math.floor(Date.now()/1000)+120,aud:[project],"urn:zitadel:iam:org:project:project:roles":{platform_admin:{platform:"example.invalid"}}});
const discovery=()=>({issuer,introspection_endpoint:issuer+"/oauth/v2/introspect"});
let fetchMock:ReturnType<typeof vi.fn>;
beforeEach(()=>{
 vi.stubEnv("SHUOMI_ADMIN_PLATFORM_TENANT_ID","platform");
 vi.stubEnv("SHUOMI_ADMIN_ZITADEL_PROJECT_ID",project);
 vi.stubEnv("SHUOMI_ADMIN_ALLOWED_USER_IDS","actor");
 vi.stubEnv("SHUOMI_ADMIN_SECURITY_READER_IDS","");
 vi.stubEnv("SHUOMI_ADMIN_OPERATIONS_READER_IDS","");
 vi.stubEnv("SHUOMI_ADMIN_SUPPLY_REVIEWER_IDS","");
 vi.stubEnv("SHUOMI_ADMIN_ECOLOGY_REVIEWER_IDS","");
 mock.auth.mockReset().mockResolvedValue(session());
 mock.options.mockReset().mockReturnValue({issuerUrl:issuer,clientId:"client",clientSecret:"test-only-secret",projectId:project});
 fetchMock=vi.fn().mockResolvedValueOnce(Response.json(discovery())).mockResolvedValueOnce(Response.json(claims()));
 vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()});
describe("V8 protected admin HTTP handlers",()=>{
 it("returns only capabilities and private no-store headers for verified access",async()=>{
  const result=await access();
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({authenticated:true,permissions:["admin.access.read"]});
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[0][1]).toMatchObject({redirect:"error",cache:"no-store"});
  expect(fetchMock.mock.calls[1][1]).toMatchObject({method:"POST",redirect:"error",cache:"no-store"});
 });
 it("denies missing deployment config without requesting identity",async()=>{
  vi.stubEnv("SHUOMI_ADMIN_ALLOWED_USER_IDS","");
  expect((await access()).status).toBe(503);
  expect(mock.auth).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled();
 });
 it("denies missing or mismatched session",async()=>{
  mock.auth.mockResolvedValueOnce(null);
  expect((await access()).status).toBe(401);
  mock.auth.mockResolvedValueOnce({...session(),issuerUrl:"https://other.example.invalid"});
  expect((await access()).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
 });
 it("denies cross-organization or unlisted actors before introspection",async()=>{
  mock.auth.mockResolvedValueOnce({...session(),identity:{tenantId:"other",userId:"actor"}});
  expect((await access()).status).toBe(403);
  mock.auth.mockResolvedValueOnce({...session(),identity:{tenantId:"platform",userId:"other"}});
  expect((await access()).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
 });
 it("denies revoked identity",async()=>{
  fetchMock.mockReset().mockResolvedValueOnce(Response.json(discovery())).mockResolvedValueOnce(Response.json({active:false}));
  expect((await access()).status).toBe(401);
 });
 it("denies removed role on live introspection even if session claims it",async()=>{
  mock.auth.mockResolvedValue({...session(),identity:{tenantId:"platform",userId:"actor",roles:["platform_admin"]}});
  fetchMock.mockReset().mockResolvedValueOnce(Response.json(discovery())).mockResolvedValueOnce(Response.json({...claims(),"urn:zitadel:iam:org:project:project:roles":{}}));
  expect((await access()).status).toBe(403);
 });
 it("refuses discovery mismatch and never forwards credential to a foreign host",async()=>{
  fetchMock.mockReset().mockResolvedValueOnce(Response.json({...discovery(),introspection_endpoint:"https://other.example.invalid/introspect"}));
  expect((await access()).status).toBe(503);expect(fetchMock).toHaveBeenCalledTimes(1);
 });
 it("fails closed when discovery is unavailable",async()=>{
  fetchMock.mockReset().mockRejectedValueOnce(new Error("unavailable"));
  const result=await access();
  expect(result.status).toBe(503);expect(await result.json()).toEqual({error:"admin_identity_unavailable"});
 });
 it("checks additional permission for security endpoint",async()=>{
  expect((await security()).status).toBe(403);
 });
 it("provides security boundaries only to explicit security readers",async()=>{
  vi.stubEnv("SHUOMI_ADMIN_SECURITY_READER_IDS","actor");
  const result=await security();
  expect(result.status).toBe(200);
  const body=await result.json();
  expect(body.businessData).toEqual({authority:"not-integrated",writeAccess:"disabled",crossTenantAccess:"disabled"});
  expect(JSON.stringify(body)).not.toContain("test-only");
 });
});
