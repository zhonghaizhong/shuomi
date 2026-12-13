import {describe,it,expect} from "vitest";
import {claimProcurement,procurementNeedsDispatchReview,type Procurement,type ClaimActor,type ClaimQualification} from "./ecology-procurement-admission";
const now="2026-12-13T06:00:00Z";
const order:Procurement={id:"PO-1",serviceId:"shuomi-cn-company",buyerOrg:"buyer",customerCents:50000,supplierCents:35000,paid:true,held:false,version:0,status:"open",dispatch:{mode:"pool"}};
const actor:ClaimActor={org:"supplier-a",member:"a1",active:true,canClaim:true};
const q:ClaimQualification={id:"Q-A",org:"supplier-a",serviceId:order.serviceId,confirmedCents:35000,active:true,confirmed:true};
const cmd={requestId:"request-a",expectedVersion:0};
describe("fixed price procurement admission reference",()=>{
 it("preserves original prices and accepts only one claimant against current version",()=>{
  const a=claimProcurement(order,actor,q,cmd,now);
  expect(a.order).toMatchObject({customerCents:50000,supplierCents:35000,version:1,status:"claimed",assignment:{org:"supplier-a"}});
  expect(order.status).toBe("open");
  expect(()=>claimProcurement(a.order,{...actor,org:"supplier-b"},{...q,org:"supplier-b",id:"Q-B"},{requestId:"request-b",expectedVersion:0},now)).toThrow();
 });
 it("replays original receipt and rejects request reuse by another actor",()=>{
  const a=claimProcurement(order,actor,q,cmd,now);
  expect(claimProcurement(a.order,actor,q,cmd,now,a.receipt)).toMatchObject({replayed:true,receipt:a.receipt});
  expect(()=>claimProcurement(a.order,{...actor,member:"a2"},q,cmd,now,a.receipt)).toThrow("幂等");
 });
 it("rejects same organization and unauthorized or disabled members",()=>{
  for(const a of [{...actor,org:"buyer"},{...actor,active:false},{...actor,canClaim:false}])expect(()=>claimProcurement(order,a,q,cmd,now)).toThrow();
 });
 it("rejects unpaid, held, stale version, paused and unmatched qualification",()=>{
  for(const o of [{...order,paid:false},{...order,held:true},{...order,version:1},{...order,dispatch:{mode:"paused" as const}}])expect(()=>claimProcurement(o,actor,q,cmd,now)).toThrow();
  for(const v of [{...q,confirmedCents:36000},{...q,confirmed:false},{...q,active:false},{...q,org:"supplier-b"},{...q,serviceId:"other"}])expect(()=>claimProcurement(order,actor,v,cmd,now)).toThrow();
 });
 it("honors reservation and configured deadline without inventing an SLA",()=>{
  expect(()=>claimProcurement({...order,dispatch:{mode:"reserved",targetOrg:"supplier-b",targetQualificationId:"Q-B"}},actor,q,cmd,now)).toThrow();
  expect(claimProcurement({...order,dispatch:{mode:"reserved",targetOrg:actor.org,targetQualificationId:q.id}},actor,q,cmd,now).order.status).toBe("claimed");
  const expired:Procurement={...order,dispatch:{mode:"pool",deadline:now}};
  expect(procurementNeedsDispatchReview(expired,now)).toBe(true);
  expect(()=>claimProcurement(expired,actor,q,cmd,now)).toThrow("超时");
  expect(procurementNeedsDispatchReview(order,now)).toBe(false);
  expect(procurementNeedsDispatchReview({...expired,held:true},now)).toBe(false);
 });
});
