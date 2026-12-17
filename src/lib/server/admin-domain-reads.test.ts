// @vitest-environment node
import {beforeEach,describe,it,expect,vi} from "vitest";
const m=vi.hoisted(()=>({guard:vi.fn(),billing:vi.fn(),overview:vi.fn(),audit:vi.fn(),supply:vi.fn(),eco:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/admin-access",()=>({requireAdminReadAccess:m.guard,adminResponse:(body:unknown,status=200)=>Response.json(body,{status})}));
vi.mock("@/lib/server/commercial-billing-proxy",()=>({proxyCommercialBilling:m.billing}));
vi.mock("@/lib/server/commercial-proxy",()=>({proxyCommercialRead:m.overview}));
vi.mock("@/lib/server/account-audit-proxy",()=>({proxyAccountAuditSummary:m.audit}));
vi.mock("@/lib/server/supply-market-proxy",()=>({proxySupplyMarket:m.supply}));
vi.mock("@/lib/server/ecoservices-proxy",()=>({proxyEcoservices:m.eco}));
vi.mock("@/lib/server/workbench-proxy",()=>({WORKBENCH_COOKIE_NAME:"shuomi_effective_organization"}));
import {GET as finance} from "@/app/api/admin/finance/summary/route";
import {GET as audit} from "@/app/api/admin/audit/summary/route";
import {GET as receipt} from "@/app/api/admin/receipts/supply/route";
import {readAdminEcologyAfterSale} from "@/lib/server/admin-ecology-aftersale";
import {readAdminReviewDetail} from "@/lib/server/admin-review-detail";
import {readAdminReviewQueue} from "@/lib/server/admin-review-queue";
const actor={tenantId:"platform",userId:"actor"},key="22222222-2222-4222-8222-222222222222",recordId="11111111-1111-4111-8111-111111111111",operationId="33333333-3333-4333-8333-333333333333",now="2026-12-05T00:00:00Z";
const req=(suffix="")=>new Request("https://app.example.invalid/api/admin/finance/summary"+suffix,{headers:{"X-Expected-User-ID":"actor","X-Expected-Organization-ID":"foreign",cookie:"shuomi_effective_organization=foreign",Authorization:"Bearer forged"}});
const wallet=(org="platform")=>({organization_id:org,currency:"CNY",available_minor:"9007199254740993",reserved_minor:"0",debt_minor:"0",lifetime_topup_minor:"9007199254740993",lifetime_spend_minor:"0",version:"1",observed_at:now});
beforeEach(()=>{
 m.guard.mockReset().mockResolvedValue({actor,token:"PRIVATE-TOKEN"});
 m.billing.mockReset().mockImplementation((r:Request)=>Promise.resolve(new URL(r.url).pathname.endsWith("/wallet")?Response.json(wallet()):Response.json({},{status:503})));
 m.overview.mockReset().mockImplementation(()=>Promise.resolve(Response.json({},{status:503})));
 m.audit.mockReset().mockImplementation(()=>Promise.resolve(Response.json({schemaVersion:"account-audit-summary-v1",userId:"actor",effectiveOrganizationId:"platform",coverage:"current_account_audit_committed_events",window:{from:"2026-11-05T00:00:00Z",asOf:now},counts:{operations:"2",members:"1",permissions:"1",resources:"1"}})));
 m.supply.mockReset().mockImplementation(()=>Promise.resolve(Response.json({operationId,recordId,revision:3,replayed:true})));
});
describe("V8 domain reads",()=>{
 it("preserves exact amounts and ignores caller-selected tenant",async()=>{
  const result=await finance(req());expect(result.status).toBe(200);const body=await result.json();
  expect(body.wallet.value.availableMinor).toBe("9007199254740993");expect(body.storage.status).toBe("unavailable");
  for(const [request,token] of [...m.billing.mock.calls,...m.overview.mock.calls]){
   expect(request.method).toBe("GET");expect(request.headers.get("X-Expected-Organization-ID")).toBe("platform");expect(request.headers.get("cookie")).toBe("shuomi_effective_organization=platform");expect(request.headers.get("Authorization")).toBeNull();expect(token).toBe("PRIVATE-TOKEN");
  }
  expect(JSON.stringify(body)).not.toContain("PRIVATE-TOKEN");
 });
 it("does not accept mismatched wallet or turn missing data into zero",async()=>{
  m.billing.mockImplementation((r:Request)=>Promise.resolve(new URL(r.url).pathname.endsWith("/wallet")?Response.json(wallet("other")):Response.json({},{status:403})));
  const result=await finance(req());expect(result.status).toBe(503);expect(await result.json()).toMatchObject({wallet:{status:"unavailable"},resources:{status:"denied"}});
 });
 it("refuses caller scope and missing grants",async()=>{
  expect((await finance(req("?tenantId=foreign"))).status).toBe(400);
  m.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});expect((await audit(req())).status).toBe(403);expect(m.billing).not.toHaveBeenCalled();expect(m.audit).not.toHaveBeenCalled();
 });
 it("reads existing committed audit summary",async()=>{
  const result=await audit(req());expect(result.status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.audit.read");expect(await result.json()).toMatchObject({audit:{status:"available",value:{counts:{operations:"2"}}}});
 });
 it("recovers only the matching receipt via GET without replay",async()=>{
  const result=await receipt(req("?key="+key+"&recordId="+recordId));expect(result.status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.supply.receipt.read");expect(m.supply.mock.calls[0][0].method).toBe("GET");expect(await result.json()).toMatchObject({receipt:{status:"available",value:{recordId,operationId}}});
  m.supply.mockResolvedValueOnce(Response.json({operationId,recordId:key,revision:3,replayed:true}));
  expect((await receipt(req("?key="+key+"&recordId="+recordId))).status).toBe(503);
 });
});

describe("formal review queue read boundaries",()=>{
 const listReq=(suffix="",actorId="actor")=>new Request("https://app.example.invalid/api/admin/reviews/supply"+suffix,{headers:{"X-Expected-User-ID":actorId,"Authorization":"Bearer forged","X-Expected-Organization-ID":"foreign"}});
 it("does not dispatch if the reviewer lacks permission",async()=>{
  m.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});
  expect((await readAdminReviewQueue(listReq(),"supply")).status).toBe(403);
  expect(m.guard).toHaveBeenCalledWith("admin.supply.review");expect(m.supply).not.toHaveBeenCalled();
 });
 it("rejects stale identity, arbitrary tenant, repeated query and missing history target",async()=>{
  expect((await readAdminReviewQueue(listReq("","other"),"supply")).status).toBe(409);
  expect((await readAdminReviewQueue(listReq("?tenantId=foreign"),"supply")).status).toBe(400);
  expect((await readAdminReviewQueue(listReq("?kind=selected&kind=official"),"supply")).status).toBe(400);
  expect((await readAdminReviewQueue(listReq(),"history")).status).toBe(400);
  expect(m.supply).not.toHaveBeenCalled();
 });
 it("reads original supply records and exposes only necessary fields",async()=>{
  m.supply.mockResolvedValueOnce(Response.json({items:[{id:recordId,kind:"connection",connection:{name:"Fixture",website:"https://example.com",contact:"PRIVATE-CONTACT",telephone:"PRIVATE-PHONE",categories:"test"},disclosure:true,stage:"SUBMITTED",revision:2,cooperationConfirmed:false,createdAt:now}],total:1}));
  const result=await readAdminReviewQueue(listReq("?kind=connection"),"supply");expect(result.status).toBe(200);
  const body=await result.json();expect(body.items[0]).toMatchObject({id:recordId,title:"Fixture",revision:"2",state:"SUBMITTED"});
  expect(JSON.stringify(body)).not.toContain("PRIVATE-");const [upstream,token]=m.supply.mock.calls[0];expect(upstream.method).toBe("GET");expect(upstream.headers.get("Authorization")).toBeNull();expect(token).toBe("PRIVATE-TOKEN");
 });
 it("enforces separate publication permission and fails closed on malformed data",async()=>{
  m.supply.mockResolvedValueOnce(Response.json({items:[],total:0}));
  expect((await readAdminReviewQueue(listReq(),"publication")).status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.supply.publish");
  m.supply.mockResolvedValueOnce(Response.json({unexpected:true}));expect((await readAdminReviewQueue(listReq(),"supply")).status).toBe(503);
 });
 it("reads matching history without replay and rejects a mismatched event",async()=>{
  const event={id:key,recordId,actorId:"operator",action:"approve",note:"fixture",stage:"APPROVED",createdAt:now};
  m.supply.mockResolvedValueOnce(Response.json({items:[event],total:1}));
  const result=await readAdminReviewQueue(listReq("?recordId="+recordId),"history");expect(result.status).toBe(200);expect((await result.json()).items[0]).toMatchObject({recordId,action:"approve"});
  m.supply.mockResolvedValueOnce(Response.json({items:[{...event,recordId:key}],total:1}));
  expect((await readAdminReviewQueue(listReq("?recordId="+recordId),"history")).status).toBe(503);
 });
 it("reads only ecology applications rather than financial or identity data",async()=>{
  m.eco.mockReset().mockResolvedValueOnce(Response.json({total:"1",applications:[{id:recordId,companyName:"Fixture",registrationNumber:"PRIVATE-REGISTRATION",categories:["STORE_OPENING"],regions:[],fileIds:[],state:"SUBMITTED",version:"2",agreementVersion:"v1",agreementAccepted:false,onboardingState:"",reviewReason:"",updatedAt:now}]}));
  const result=await readAdminReviewQueue(listReq("?page=2"),"ecology");expect(result.status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.ecology.review");const body=await result.json();expect(body.items[0]).toMatchObject({id:recordId,revision:"2",title:"Fixture"});expect(JSON.stringify(body)).not.toContain("PRIVATE-REGISTRATION");
 });
});

describe("formal review detail and attachments",()=>{
 const request=(suffix="",user="actor")=>new Request("https://app.example.invalid/api/admin/reviews/supply/detail?recordId="+recordId+"&revision=2"+suffix,{headers:{"X-Expected-User-ID":user}});
 const supplyRecord={id:recordId,kind:"selected",disclosure:true,stage:"SUBMITTED",revision:2,cooperationConfirmed:false,createdAt:now,fileIds:[key]};
 const product={title:"fixture",images:["https://example.com/a.png"]},supply={stock:1,minimumQuantity:1,leadDays:1,province:"test",city:"test"};
 it("rechecks role and exact record identity before accessing original detail",async()=>{
  m.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});
  expect((await readAdminReviewDetail(request(),"supply")).status).toBe(403);expect(m.supply).not.toHaveBeenCalled();
  m.supply.mockResolvedValueOnce(Response.json({...supplyRecord,id:key}));expect((await readAdminReviewDetail(request(),"supply")).status).toBe(503);
 });
 it("returns authorized detail and refuses stale version or caller identity",async()=>{
  m.supply.mockResolvedValueOnce(Response.json(supplyRecord));expect((await (await readAdminReviewDetail(request(),"supply")).json()).fileIds).toEqual([key]);
  m.supply.mockResolvedValueOnce(Response.json({...supplyRecord,revision:3}));expect((await readAdminReviewDetail(request(),"supply")).status).toBe(409);
  expect((await readAdminReviewDetail(request("","other"),"supply")).status).toBe(409);
 });
 it("does not download an attachment outside current record membership",async()=>{
  m.supply.mockResolvedValueOnce(Response.json(supplyRecord));expect((await readAdminReviewDetail(request("&fileId="+operationId),"supply","file")).status).toBe(403);expect(m.supply).toHaveBeenCalledTimes(1);
 });
 it("downloads bound files as attachments without caching",async()=>{
  m.supply.mockResolvedValueOnce(Response.json(supplyRecord)).mockResolvedValueOnce(new Response("fixture",{headers:{"Content-Type":"application/pdf"}}));
  const result=await readAdminReviewDetail(request("&fileId="+key),"supply","file");
  expect(result.status).toBe(200);expect(result.headers.get("Content-Disposition")).toContain("attachment;");expect(result.headers.get("Cache-Control")).toContain("no-store");
 });
 it("uses separate publication authority and real release active flag",async()=>{
  m.supply.mockResolvedValueOnce(Response.json({...supplyRecord,stage:"APPROVED"})).mockResolvedValueOnce(Response.json({items:[{id:key,channel:"selected",product,supply,revision:3,active:false,publishedAt:now}],total:1}));
  const result=await readAdminReviewDetail(request(),"publication","releases");
  expect(result.status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.supply.publish");expect((await result.json()).items[0]).toMatchObject({active:false,id:key});
  expect((await readAdminReviewDetail(request("&fileId="+key),"publication","file")).status).toBe(403);
 });
 it("fails closed when ecology application is no longer on the original page",async()=>{
  m.eco.mockReset().mockResolvedValueOnce(Response.json({applications:[],total:"0"}));
  expect((await readAdminReviewDetail(request("&page=2"),"ecology")).status).toBe(409);expect(m.guard).toHaveBeenCalledWith("admin.ecology.review");
 });
});

describe("formal ecology aftersale read boundary",()=>{
 const request=(suffix="",user="actor")=>new Request("https://app.example.invalid/api/admin/aftersale/ecology?"+suffix,{headers:{"X-Expected-User-ID":user}});
 const service={id:recordId,listingId:key,listingVersion:"1",title:"Fixture",category:"STORE_OPENING",description:"PRIVATE-DESCRIPTION",fileIds:[],state:"ACCEPTED",version:"2",orderId:operationId,acceptedDeliveryVersion:"1",financialHold:false,financialState:"paid",financialReason:"",createdAt:now,updatedAt:now,side:"",refund:{version:"1",amountMinor:"9007199254740993",reason:"fixture",buyerConfirmed:true,providerConfirmed:true,state:"APPROVED"}};
 const financial={grossMinor:"9007199254740993",refundedMinor:"1",chargedBackMinor:"0",platformMinor:"2",providerMinor:"3",sharedMinor:"0",returnedMinor:"0",releasedMinor:"0",channelFeeMinor:"0",channelFeeObserved:false,reconciliationReason:""};
 beforeEach(()=>m.eco.mockReset());
 it("denies absent grants and stale identity before dispatch",async()=>{
  m.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});expect((await readAdminEcologyAfterSale(request(),"list")).status).toBe(403);
  expect((await readAdminEcologyAfterSale(request("","other"),"list")).status).toBe(409);expect(m.eco).not.toHaveBeenCalled();
 });
 it("reads only original service and refund fields without floating point conversion",async()=>{
  m.eco.mockResolvedValueOnce(Response.json({requests:[service],total:"1"}));const result=await readAdminEcologyAfterSale(request("view=requests"),"list");expect(result.status).toBe(200);expect(m.guard).toHaveBeenCalledWith("admin.ecology.aftersale.read");const body=await result.json();expect(body.items[0].refund.amountMinor).toBe("9007199254740993");expect(JSON.stringify(body)).not.toContain("PRIVATE-DESCRIPTION");
 });
 it("requires matching original page record and version before financial lookup",async()=>{
  m.eco.mockResolvedValueOnce(Response.json({requests:[service],total:"1"}));expect((await readAdminEcologyAfterSale(request("id="+recordId+"&version=3"),"financial")).status).toBe(409);expect(m.eco).toHaveBeenCalledTimes(1);
 });
 it("returns exact channel amounts with unobserved fee distinguished",async()=>{
  m.eco.mockResolvedValueOnce(Response.json({requests:[service],total:"1"})).mockResolvedValueOnce(Response.json(financial));const res=await readAdminEcologyAfterSale(request("id="+recordId+"&version=2"),"financial");expect(res.status).toBe(200);expect((await res.json()).financial).toMatchObject({grossMinor:"9007199254740993",channelFeeObserved:false});expect(m.eco.mock.calls.every(c=>c[0].method==="GET")).toBe(true);
 });
 it("rejects arbitrary scope and fails closed on missing source",async()=>{
  expect((await readAdminEcologyAfterSale(request("tenant=other"),"list")).status).toBe(400);m.eco.mockResolvedValueOnce(Response.json({total:"0"}));expect((await readAdminEcologyAfterSale(request(),"list")).status).toBe(503);
 });
});
