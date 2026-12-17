// @vitest-environment node
import {describe,it,expect,vi,beforeEach} from "vitest";
const mocks=vi.hoisted(()=>({eco:vi.fn(),supply:vi.fn(),guard:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/ecoservices-proxy",()=>({proxyEcoservices:mocks.eco}));
vi.mock("@/lib/server/supply-market-proxy",()=>({proxySupplyMarket:mocks.supply}));
vi.mock("@/lib/server/admin-access",()=>({requireAdminReadAccess:mocks.guard,adminResponse:(body:unknown,status=200)=>Response.json(body,{status})}));
import {GET} from "@/app/api/admin/operations/summary/route";
import {readAdminOperationsSummary} from "./admin-operations-summary";
const actor={tenantId:"platform",userId:"actor",permissions:["admin.access.read","admin.operations.read"] as const};
const request=(query="")=>new Request("https://app.example.invalid/api/admin/operations/summary"+query,{headers:{"X-Expected-User-ID":"forged","X-Requested-Organization-ID":"foreign","Authorization":"Bearer forged"}});
beforeEach(()=>{
 mocks.guard.mockReset().mockResolvedValue({actor,token:"test-token"});
 mocks.eco.mockReset().mockResolvedValue(Response.json({requests:[],total:"12"}));
 mocks.supply.mockReset().mockResolvedValue(Response.json({items:[],total:7}));
});
describe("V8 domain-authoritative aggregate read",()=>{
 it("requests explicit operations permission and exposes only totals",async()=>{
  const result=await GET(request());
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({scope:"platform-aggregate",mode:"read-only",ecology:{status:"available",total:"12"},supplyMarket:{status:"available",total:"7"}});
  expect(mocks.guard).toHaveBeenCalledWith("admin.operations.read");
  for(const mock of [mocks.eco,mocks.supply]){
   const [req,token,userId]=mock.mock.calls[0];
   expect(req.method).toBe("GET");expect(req.headers.get("X-Expected-User-ID")).toBe("actor");
   expect(req.headers.get("X-Requested-Organization-ID")).toBeNull();expect(req.headers.get("Authorization")).toBeNull();
   expect(token).toBe("test-token");expect(userId).toBe("actor");
  }
 });
 it("does not dispatch domain calls for denied or caller-scoped requests",async()=>{
  mocks.guard.mockResolvedValueOnce({response:Response.json({error:"denied"},{status:403})});
  expect((await GET(request())).status).toBe(403);
  expect((await GET(request("?tenantId=foreign"))).status).toBe(400);
  expect(mocks.eco).not.toHaveBeenCalled();expect(mocks.supply).not.toHaveBeenCalled();
 });
 it("rejects a direct call without its specific capability",async()=>{
  await expect(readAdminOperationsSummary({...actor,permissions:["admin.access.read"]},"test-token",request().signal)).rejects.toThrow("permission denied");
 });
 it("distinguishes actual zero from unavailable or denied source",async()=>{
  mocks.eco.mockResolvedValueOnce(Response.json({requests:[],total:"0"}));
  mocks.supply.mockResolvedValueOnce(Response.json({error:"denied"},{status:403}));
  const result=await GET(request());expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ecology:{status:"available",total:"0"},supplyMarket:{status:"denied"}});
 });
 it("fails closed for malformed or unavailable domain data",async()=>{
  mocks.eco.mockResolvedValueOnce(Response.json({applications:[],total:"12"}));
  mocks.supply.mockRejectedValueOnce(Error("private upstream details"));
  const result=await GET(request());expect(result.status).toBe(503);
  expect(await result.json()).toMatchObject({ecology:{status:"unavailable"},supplyMarket:{status:"unavailable"}});
 });
});
