import {describe,it,expect,vi} from "vitest";
import {preferredAdminRequest,preferredAdminEndpoint,forwardPreferredAdmin} from "./preferred-admin-proxy";
describe("preferred supply admin BFF contract",()=>{
 it("rejects untrusted client facts, roles and arbitrary action names",()=>{
  for(const body of [{action:"execute",previewId:"P",actor:"admin"},{action:"execute",previewId:"P",price:1},{action:"preview",operation:"publish",productIds:["P","P"]},{action:"preview",operation:"publish",productIds:["P"],approved:true},{action:"publish"},{action:"category-change",expectedRevision:0,command:{kind:"assign",categoryId:"C",productIds:[]}}]){
   expect(preferredAdminRequest.safeParse(body).success).toBe(false);
  }
  expect(preferredAdminRequest.safeParse({action:"execute",previewId:"P"}).success).toBe(true);
 });
 it("requires an explicitly configured HTTPS endpoint",()=>{
  for(const url of [undefined,"","http://example.test/admin","https://user:pass@example.test/admin","https://example.test/admin?token=secret","https://example.test/admin#fragment"]){
   expect(preferredAdminEndpoint(url)).toBeNull();
  }
  expect(preferredAdminEndpoint("https://example.test/admin")?.pathname).toBe("/admin");
 });
 it("does not forward when service or identity is unavailable",async()=>{
  const send=vi.fn<typeof fetch>();
  expect((await forwardPreferredAdmin(null,"session",{action:"categories"},send)).status).toBe(503);
  expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"",{action:"categories"},send)).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
 });
 it("forwards only validated command and server token without redirect or cache",async()=>{
  const send=vi.fn<typeof fetch>().mockResolvedValue(Response.json({previewId:"P1"}));
  const command=preferredAdminRequest.parse({action:"preview",operation:"publish",productIds:["P"]});
  const response=await forwardPreferredAdmin(new URL("https://example.test/admin"),"server-session",command,send);
  expect(response).toEqual({status:200,body:{previewId:"P1"}});
  expect(send).toHaveBeenCalledWith(new URL("https://example.test/admin"),expect.objectContaining({method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer server-session"},body:JSON.stringify(command),cache:"no-store",redirect:"error"}));
 });
 it("preserves access denial and stale-source conflict without exposing upstream errors",async()=>{
  for(const status of [401,403,409,500]){
   const send=vi.fn<typeof fetch>().mockResolvedValue(Response.json({private:"details"},{status}));
   const result=await forwardPreferredAdmin(new URL("https://example.test/admin"),"session",{action:"execute",previewId:"P"},send);
   expect(result.status).toBe(status===500?502:status);
   expect(result.body).not.toHaveProperty("private");
  }
 });
 it("does not convert invalid upstream responses or connection failures to success",async()=>{
  for(const response of [new Response("ok"),Response.json([]),Response.json(null)]){
   const send=vi.fn<typeof fetch>().mockResolvedValue(response);
   expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"session",{action:"categories"},send)).status).toBe(502);
  }
  const failed=vi.fn<typeof fetch>().mockRejectedValue(new Error("connection failed"));
  expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"session",{action:"categories"},failed)).status).toBe(502);
 });
});
