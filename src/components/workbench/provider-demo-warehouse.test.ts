// @vitest-environment node
import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {requestDemoReplenishment,readDemoReplenishmentsStrict,demoInboundAccepted,dispatchDemoReplenishment} from "./provider-demo-warehouse";
vi.mock("./provider-demo-sku-operations",()=>({skuOperationLock:"SKU-LOCK",skuReplenishmentStopped:()=>false}));
const org="SM-ENT-000001",member="admin",pid="OWN-DEMO-P",app="APP-1",key="shuomi:demo-replenishment-v1:"+org+":"+member;
let values:Map<string,string>;
const put=(k:string,v:unknown)=>values.set(k,JSON.stringify(v));
const rows=()=>readDemoReplenishmentsStrict(org,member);
const date="2099-01-01";
beforeEach(()=>{
 values=new Map();
 vi.stubGlobal("localStorage",{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)});
 vi.stubGlobal("window",{dispatchEvent:()=>true});
 vi.stubGlobal("navigator",{locks:{request:async(_key:string,run:()=>unknown)=>run()}});
 put("shuomi:preferred-publication-source-demo-v1:"+encodeURIComponent(pid),{schema:1,organizationId:org,memberId:member,applicationId:app,productId:pid,name:"新验收商品",skuCount:2,platformSkuIds:["SKU-A","SKU-B"],optimizationComplete:true,hasProductMaterials:true});
 put("shuomi:admin-review-demo-v1:selection:"+app,{schema:1,section:"selectionReview",id:app,organizationId:org,memberId:member,status:"已通过"});
});
afterEach(()=>vi.unstubAllGlobals());
describe("new platform warehouse replenishment source",()=>{
 it("pins exact approved application and SKU scope; reserves no accepted stock before inspection",async()=>{
  const row=await requestDemoReplenishment(org,member,pid,[{sku:"SKU-B",quantity:5}],date,"演示");
  expect(row.source).toEqual({applicationId:app,productName:"新验收商品",skuIds:["SKU-A","SKU-B"]});
  expect(rows()).toHaveLength(1);expect(demoInboundAccepted(org,member,pid,"SKU-B")).toBe(0);
  await expect(requestDemoReplenishment(org,member,pid,[{sku:"SKU-A",quantity:1}],date,"")).rejects.toThrow("进行中的补货单");
  put(key,[{...row,status:"待供应商发货",revision:2}]);
  const shipped=await dispatchDemoReplenishment(org,member,row.id,2,"演示快递","DEMO-TRACK");
  expect(shipped.status).toBe("运输中");expect(demoInboundAccepted(org,member,pid,"SKU-B")).toBe(0);
  put(key,[{...shipped,status:"已入库",received:[{sku:"SKU-B",quantity:4}],accepted:[{sku:"SKU-B",quantity:3}]}]);
  expect(demoInboundAccepted(org,member,pid,"SKU-B")).toBe(3);
  expect(demoInboundAccepted(org,member,"SMYX-DEMO-001","SKU-B")).toBe(0);
  put(key,[{...shipped,status:"已入库",received:[{sku:"SKU-B",quantity:4}],accepted:[{sku:"SKU-B",quantity:5}]}]);
  expect(()=>rows()).toThrow("补货记录异常");
 });
 it("rejects unapproved SKU, wrong organization and missing approval without ledger changes",async()=>{
  await expect(requestDemoReplenishment(org,member,pid,[{sku:"OTHER",quantity:2}],date,"")).rejects.toThrow("补货SKU");
  await expect(requestDemoReplenishment("OTHER",member,pid,[{sku:"SKU-A",quantity:2}],date,"")).rejects.toThrow();
  values.delete("shuomi:admin-review-demo-v1:selection:"+app);
  await expect(requestDemoReplenishment(org,member,pid,[{sku:"SKU-A",quantity:2}],date,"")).rejects.toThrow("待核实");
  expect(values.has(key)).toBe(false);
 });
});
