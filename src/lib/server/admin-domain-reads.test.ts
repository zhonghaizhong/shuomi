// @vitest-environment node
import {beforeEach,describe,it,expect,vi} from "vitest";
const m=vi.hoisted(()=>({guard:vi.fn(),billing:vi.fn(),overview:vi.fn(),audit:vi.fn(),supply:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/admin-access",()=>({requireAdminReadAccess:m.guard,adminResponse:(body:unknown,status=200)=>Response.json(body,{status})}));
vi.mock("@/lib/server/commercial-billing-proxy",()=>({proxyCommercialBilling:m.billing}));
vi.mock("@/lib/server/commercial-proxy",()=>({proxyCommercialRead:m.overview}));
vi.mock("@/lib/server/account-audit-proxy",()=>({proxyAccountAuditSummary:m.audit}));
vi.mock("@/lib/server/supply-market-proxy",()=>({proxySupplyMarket:m.supply}));
vi.mock("@/lib/server/workbench-proxy",()=>({WORKBENCH_COOKIE_NAME:"shuomi_effective_organization"}));
import {GET as finance} from "@/app/api/admin/finance/summary/route";
import {GET as audit} from "@/app/api/admin/audit/summary/route";
import {GET as receipt} from "@/app/api/admin/receipts/supply/route";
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
