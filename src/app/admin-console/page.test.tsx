// @vitest-environment node
import {renderToStaticMarkup} from "react-dom/server";
import {beforeEach,describe,it,expect,vi} from "vitest";
const m=vi.hoisted(()=>({auth:vi.fn(),ops:vi.fn(),finance:vi.fn(),audit:vi.fn(),security:vi.fn()}));
vi.mock("@/lib/server/admin-access",()=>({requireAdminReadAccess:m.auth}));
vi.mock("@/app/api/admin/operations/summary/route",()=>({GET:m.ops}));
vi.mock("@/app/api/admin/finance/summary/route",()=>({GET:m.finance}));
vi.mock("@/app/api/admin/audit/summary/route",()=>({GET:m.audit}));
vi.mock("@/app/api/admin/security/route",()=>({GET:m.security}));
vi.mock("@/components/admin-console/review-workspace",()=>({ReviewWorkspace:({mode}:{mode:string})=><div>review workspace {mode}</div>}));
vi.mock("@/components/admin-console/ecology-aftersale",()=>({EcologyAfterSale:()=> <div>aftersale workspace</div>}));
import AdminConsole from "./page";
import {normalizeReturnTo} from "@/lib/server/login-entry";
const page=async(section?:string)=>renderToStaticMarkup(await AdminConsole({searchParams:Promise.resolve({section})}));
beforeEach(()=>{for(const f of Object.values(m))f.mockReset();m.auth.mockResolvedValue({actor:{userId:"actor-fixture",permissions:["admin.access.read","admin.operations.read"]},token:"secret-fixture"});m.ops.mockResolvedValue(Response.json({scope:"platform-aggregate",mode:"read-only",ecology:{status:"available",total:"7"},supplyMarket:{status:"unavailable"}}))});
describe("protected formal management page",()=>{
 it("does not dispatch business data for unauthenticated or forbidden users",async()=>{
  m.auth.mockResolvedValueOnce({response:new Response(null,{status:401})});expect(await page()).toContain("请先登录");
  m.auth.mockResolvedValueOnce({response:new Response(null,{status:403})});expect(await page()).toContain("没有管理权限");
  expect(m.ops).not.toHaveBeenCalled();expect(m.finance).not.toHaveBeenCalled();
 });
 it("renders authorized source counts but never token or unauthorized tabs",async()=>{
  const html=await page();expect(html).toContain("生态服务订单");expect(html).toContain("来源不可用");expect(html).not.toContain("secret-fixture");expect(html).not.toContain("企业钱包");expect(m.ops).toHaveBeenCalledTimes(1);
 });
 it("rejects direct navigation to ungranted sections",async()=>{
  expect(await page("finance")).toContain("未获得查看授权");expect(m.finance).not.toHaveBeenCalled();expect(m.ops).not.toHaveBeenCalled();
 });
 it("handles revocation during data retrieval without rendering stale data",async()=>{
  m.ops.mockResolvedValueOnce(new Response(null,{status:403}));expect(await page()).toContain("当前授权已失效");
 });
 it("shows only granted review workspace and never dispatches an aggregate read",async()=>{
  m.auth.mockResolvedValueOnce({actor:{userId:"actor-fixture",permissions:["admin.access.read","admin.supply.review"]},token:"secret-fixture"});
  const html=await page("supply");expect(html).toContain("供应链审核");expect(html).toContain("review workspace supply");expect(html).not.toContain("生态服务商审核");expect(html).not.toContain("发布管理");expect(html).not.toContain("secret-fixture");expect(m.ops).not.toHaveBeenCalled();
 });
 it("allows only the exact new login return path",()=>{
  expect(normalizeReturnTo("/admin-console?section=finance")).toBe("/admin-console?section=finance");
  expect(normalizeReturnTo("/admin-console/extra")).toBe("/");
 });
});

it("grants ecology aftersale separately from application review and finance summary",async()=>{
 m.auth.mockResolvedValueOnce({actor:{userId:"actor-fixture",permissions:["admin.access.read","admin.ecology.aftersale.read"]},token:"secret-fixture"});
 const html=await page("aftersale");expect(html).toContain("生态服务售后与资金");expect(html).toContain("aftersale workspace");expect(html).not.toContain("生态服务商审核");expect(html).not.toContain("secret-fixture");
});
