// @vitest-environment node
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({guard:vi.fn(),supply:vi.fn(),eco:vi.fn(),sameOrigin:vi.fn(),info:vi.fn(),warn:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/admin-access",()=>({requireAdminReadAccess:mocks.guard,adminResponse:(body:unknown,status=200)=>Response.json(body,{status})}));
vi.mock("@/lib/server/supply-market-proxy",()=>({proxySupplyMarket:mocks.supply}));
vi.mock("@/lib/server/ecoservices-proxy",()=>({proxyEcoservices:mocks.eco}));
vi.mock("@/lib/server/same-origin-write",()=>({hasTrustedSameOriginWrite:mocks.sameOrigin}));
vi.mock("@/lib/server/request-log",()=>({logRequestInfo:mocks.info,logRequestWarn:mocks.warn}));
import {POST as supply} from "@/app/api/admin/reviews/supply/route";
import {POST as publish} from "@/app/api/admin/publications/supply/route";
import {POST as ecology} from "@/app/api/admin/reviews/ecology/route";
const recordId="11111111-1111-4111-8111-111111111111",key="22222222-2222-4222-8222-222222222222",operationId="33333333-3333-4333-8333-333333333333";
const decision={action:"reject",id:recordId,expectedRevision:2,note:"PRIVATE-REVIEW-NOTE"};
const ecoDecision={action:"approve",id:recordId,reason:"PRIVATE-REVIEW-NOTE"};
const req=(domain="supply",body:unknown=decision,headers:Record<string,string>={})=>new Request("https://app.example.invalid/api/admin/reviews/"+domain,{method:"POST",headers:{"Content-Type":"application/json","X-Expected-User-ID":"actor","Idempotency-Key":key,"If-Match":'"2"',"Origin":"https://app.example.invalid",...headers},body:JSON.stringify(body)});
afterEach(()=>vi.unstubAllEnvs());
beforeEach(()=>{
 vi.stubEnv("SHUOMI_ADMIN_REVIEW_WRITES_ENABLED","true");
 mocks.guard.mockReset().mockResolvedValue({actor:{tenantId:"platform",userId:"actor",permissions:["admin.supply.review","admin.ecology.review"]},token:"PRIVATE-TOKEN"});
 mocks.sameOrigin.mockReset().mockReturnValue(true);
 mocks.supply.mockReset().mockImplementation(()=>Promise.resolve(Response.json({operationId,recordId,revision:3,replayed:false})));
 mocks.eco.mockReset().mockImplementation(()=>Promise.resolve(Response.json({application:{id:recordId,companyName:"PRIVATE-COMPANY",registrationNumber:"private",categories:[],regions:[],fileIds:[],state:"APPROVED",version:"3",agreementVersion:"1",agreementAccepted:false,onboardingState:"APPROVED",reviewReason:"PRIVATE-REVIEW-NOTE",updatedAt:"2026-12-05T00:00:00Z"}})));
 mocks.info.mockReset();mocks.warn.mockReset();
});
describe("V8 independently authorized review decisions",()=>{
 it("forwards the original domain idempotency key and version, not caller auth headers",async()=>{
  const response=await supply(req("supply",decision,{"Authorization":"Bearer forged","X-Requested-Organization-ID":"other"}));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({recordId,revision:"3",operationId,replayed:false});
  expect(mocks.guard).toHaveBeenCalledWith("admin.supply.review");
  const [upstream,token,actor]=mocks.supply.mock.calls[0];
  expect(new URL(upstream.url).pathname).toBe("/api/admin/supply-market/commands");
  expect(upstream.headers.get("Idempotency-Key")).toBe(key);
  expect(upstream.headers.get("If-Match")).toBe('"2"');
  expect(upstream.headers.get("Authorization")).toBeNull();
  expect(upstream.headers.get("X-Requested-Organization-ID")).toBeNull();
  expect(token).toBe("PRIVATE-TOKEN");expect(actor).toBe("actor");
  expect(JSON.stringify(mocks.info.mock.calls)).not.toContain("PRIVATE");
 });
 it("does not generate a different idempotency key on explicit replay",async()=>{
  await supply(req());await supply(req());
  expect(mocks.supply.mock.calls.map(call=>call[0].headers.get("Idempotency-Key"))).toEqual([key,key]);
 });
 it("prevents cross-origin, missing permission and stale identity before dispatch",async()=>{
  mocks.sameOrigin.mockReturnValueOnce(false);expect((await supply(req())).status).toBe(403);
  mocks.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});expect((await supply(req())).status).toBe(403);
  expect((await supply(req("supply",decision,{"X-Expected-User-ID":"other"}))).status).toBe(409);
  expect(mocks.supply).not.toHaveBeenCalled();
 });
 it("requires a valid idempotency key and matching revision",async()=>{
  expect((await supply(req("supply",decision,{"Idempotency-Key":"invalid"}))).status).toBe(400);
  expect((await supply(req("supply",decision,{"If-Match":'"3"'}))).status).toBe(400);
  expect(mocks.supply).not.toHaveBeenCalled();
 });
 it("rejects financial or non-review commands and caller tenant fields",async()=>{
  expect((await ecology(req("ecology",{...ecoDecision,action:"refund-approve"}))).status).toBe(400);
  expect((await supply(req("supply",{...decision,action:"publish"}))).status).toBe(400);
  expect((await supply(req("supply",{...decision,tenantId:"other"}))).status).toBe(400);
  expect(mocks.eco).not.toHaveBeenCalled();expect(mocks.supply).not.toHaveBeenCalled();
 });
 it("preserves revision conflict without retry",async()=>{
  mocks.supply.mockResolvedValueOnce(Response.json({code:"CONFLICT"},{status:409}));
  const result=await supply(req());expect(result.status).toBe(409);expect(mocks.supply).toHaveBeenCalledTimes(1);
 });
 it("marks unknown outcome and never retries ambiguous failure",async()=>{
  mocks.supply.mockRejectedValueOnce(Error("private upstream error"));
  const result=await supply(req());expect(result.status).toBe(502);
  expect(await result.json()).toEqual({error:"review_outcome_unknown"});expect(mocks.supply).toHaveBeenCalledTimes(1);
 });
 it("rejects mismatched receipt identity",async()=>{
  mocks.supply.mockResolvedValueOnce(Response.json({operationId,recordId:key,revision:3,replayed:false}));
  const result=await supply(req());expect(result.status).toBe(502);
 });
 it("uses independent ecology permission and minimizes the response",async()=>{
  const result=await ecology(req("ecology",ecoDecision));
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({recordId,revision:"3",state:"APPROVED"});
  expect(mocks.guard).toHaveBeenCalledWith("admin.ecology.review");
  expect(new URL(mocks.eco.mock.calls[0][0].url).pathname).toBe("/api/admin/ecoservices/applications/"+recordId+"/approve");
  expect(JSON.stringify(mocks.info.mock.calls)).not.toContain("PRIVATE");
 });
});

it("separates publication privilege and preserves original version/key",async()=>{
 for(const action of ["publish","revoke"]){
  const result=await publish(req("supply",{action,id:recordId,expectedRevision:2}));
  expect(result.status).toBe(200);expect(mocks.guard).toHaveBeenLastCalledWith("admin.supply.publish");
  expect(mocks.supply.mock.calls.at(-1)?.[0].headers.get("Idempotency-Key")).toBe(key);
 }
 expect((await publish(req())).status).toBe(400);
});

it("allows original evaluation and catalog plan actions only through supply review",async()=>{
 for(const action of ["evaluate","confirm_plan","close"]){
  const response=await supply(req("supply",{...decision,action}));expect(response.status).toBe(200);expect(mocks.guard).toHaveBeenLastCalledWith("admin.supply.review");
 }
 expect((await publish(req("supply",{...decision,action:"evaluate"}))).status).toBe(400);
});

it("denies all review and publication writes until explicitly enabled",async()=>{
 for(const value of [undefined,"false","TRUE"]){
  vi.stubEnv("SHUOMI_ADMIN_REVIEW_WRITES_ENABLED",value);
  for(const [handler,request] of [[supply,req()],[ecology,req("ecology",ecoDecision)],[publish,req("supply",{action:"publish",id:recordId,expectedRevision:2})]] as const){
   const response=await handler(request);expect(response.status).toBe(403);expect(await response.json()).toEqual({error:"admin_review_writes_disabled"});
  }
 }
 expect(mocks.supply).not.toHaveBeenCalled();expect(mocks.eco).not.toHaveBeenCalled();
});
