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
   expect(preferredAdminEndpoint(url,"https://example.test/api/v1")).toBeNull();
  }
  expect(preferredAdminEndpoint("https://example.test/api/v1/admin/supply-market/preferred","https://example.test/api/v1")?.pathname).toBe("/api/v1/admin/supply-market/preferred");
  expect(preferredAdminEndpoint("https://example.test/api/v1/admin/supply-market/preferred","https://other.test/api/v1")).toBeNull();
  expect(preferredAdminEndpoint("https://example.test/admin","https://example.test/api/v1")).toBeNull();
  expect(preferredAdminEndpoint("https://example.test/api/v1/admin/supply-market/preferred",undefined)).toBeNull();
 });
 it("does not forward when service or identity is unavailable",async()=>{
  const send=vi.fn<typeof fetch>();
  expect((await forwardPreferredAdmin(null,"session",{action:"categories"},send)).status).toBe(503);
  expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"",{action:"categories"},send)).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
 });
 it("forwards only validated command and server token without redirect or cache",async()=>{
  const send=vi.fn<typeof fetch>().mockResolvedValue(Response.json({previewId:"P1",operation:"publish",lines:[{productId:"P",issues:[]}]}));
  const command=preferredAdminRequest.parse({action:"preview",operation:"publish",productIds:["P"]});
  const response=await forwardPreferredAdmin(new URL("https://example.test/admin"),"server-session",command,send);
  expect(response).toEqual({status:200,body:{previewId:"P1",operation:"publish",lines:[{productId:"P",issues:[]}]}});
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
  for(const response of [new Response("ok"),Response.json([]),Response.json(null),Response.json({success:true}),new Response('{"revision":0,"revision":1,"items":[]}',{headers:{"Content-Type":"application/json"}})]){
   const send=vi.fn<typeof fetch>().mockResolvedValue(response);
   expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"session",{action:"categories"},send)).status).toBe(502);
  }
  const failed=vi.fn<typeof fetch>().mockRejectedValue(new Error("connection failed"));
  expect((await forwardPreferredAdmin(new URL("https://example.test/admin"),"session",{action:"categories"},failed)).status).toBe(502);
 });
});

it("rejects unrelated preview rows, wrong pages and unbound receipts",async()=>{
 const endpoint=new URL("https://example.test/api/v1/admin/supply-market/preferred");
 const pairs=[
  [{action:"preview",operation:"publish",productIds:["P"]},{previewId:"P1",operation:"publish",lines:[{productId:"OTHER",issues:[]}]}],
  [{action:"products",page:1,pageSize:10,query:"",categoryId:"C"},{page:1,pageSize:10,total:1,items:[{id:"P",name:"商品",categoryId:"OTHER",status:"published",revision:1}]}],
  [{action:"execute",previewId:"P1"},{previewId:"OTHER",results:[{productId:"P",status:"success",publicationRevision:1}]}],
  [{action:"category-change",expectedRevision:2,command:{kind:"delete",id:"C"}},{revision:2,items:[]}],
 ];
 for(const [request,body] of pairs){
  const parsed=preferredAdminRequest.parse(request);
  const send=vi.fn<typeof fetch>().mockResolvedValue(Response.json(body));
  const r=await forwardPreferredAdmin(endpoint,"session",parsed,send);
  expect(r.status).toBe(502);
  if(parsed.action==="execute"||parsed.action==="category-change")expect(r.body).toEqual({error:"outcome_unknown"});
 }
});
it("returns outcome unknown when a dispatched write loses its response",async()=>{
 const send=vi.fn<typeof fetch>().mockRejectedValue(Error("network"));
 const r=await forwardPreferredAdmin(new URL("https://example.test/api/v1/admin/supply-market/preferred"),"session",{action:"execute",previewId:"P1"},send);
 expect(r).toEqual({status:502,body:{error:"outcome_unknown"}});
});
