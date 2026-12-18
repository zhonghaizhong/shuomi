import { describe, expect, it } from "vitest";
import {credentialsReady,credentialEvidenceValid,validCredentialPolicy,type CredentialPolicy,type CredentialApproval} from "./ecology-credentials";
import { ecologyLocalityRank, rankEcologyDispatchCandidates, evaluateEcologyDispatchWindow, ecologyQualifiedCandidates, ecologyCanViewAssignedOrder, ecologyCoverageAllows, ecologyPoolCandidates, ecologySupplierPoolProjection, type EcologyPoolOrder } from "./ecology-dispatch-region";

const candidate = (providerId: string, verifiedLocation: string, eligible = true) =>
  ({ providerId, qualificationId: "q-" + providerId, verifiedLocation, eligible });

describe("ecology dispatch locality", () => {
  it("ranks same city, province, country, then other countries", () => {
    const rows = [candidate("us", "US-NY-NYC"), candidate("sz", "CN-GD-SZX"),
      candidate("hz", "CN-ZJ-HGH"), candidate("yw", "CN-ZJ-YIW"),
      candidate("invalid", "CN-ZJ-YIW", false)];
    expect(rankEcologyDispatchCandidates(rows, "customer", "CN-ZJ-YIW", "US")
      .map(r => [r.providerId, r.rank])).toEqual([["yw",3],["hz",2],["sz",1],["us",0]]);
  });
  it("allows qualified foreign suppliers when service target differs", () => {
    const rows = [candidate("cn", "CN-ZJ-YIW"), candidate("us", "US-NY-NYC")];
    expect(rankEcologyDispatchCandidates(rows,"service",undefined,"US").map(r=>r.providerId))
      .toEqual(["us","cn"]);
  });
  it("does not infer unverified or missing locations or global codes", () => {
    expect(ecologyLocalityRank("CN-ZJ-YIW",undefined)).toBe(0);
    expect(ecologyLocalityRank("ANY","CN")).toBe(0);
    expect(ecologyLocalityRank("CN-ZJ-YIW","CN-ZJ")).toBe(2);
    expect(ecologyLocalityRank("CN-ZJ-YIW","CN-ZJ-YIW2")).toBe(2);
  });
  it("pool mode gives no geographic preference", () => {
    const rows = [candidate("a","US"),candidate("b","CN-ZJ-YIW")];
    expect(rankEcologyDispatchCandidates(rows,"pool","CN-ZJ-YIW").map(r=>r.rank)).toEqual([0,0]);
  });
});

describe("ecology dispatch window", () => {
  const started = "2026-01-01T00:00:00Z";
  const now = (minutes: number) => Date.parse(started) + minutes * 60000;
  const policy = { priority: "customer" as const, waitMinutes: 30, expand: true };
  const rows = [candidate("city","CN-ZJ-YIW"),candidate("province","CN-ZJ-HGH"),
    candidate("country","CN-GD-SZX"),candidate("foreign","US"),
    candidate("denied","CN-ZJ-YIW",false)];
  const run = (minutes: number) => evaluateEcologyDispatchWindow(rows,policy,started,now(minutes),"CN-ZJ-YIW","US");
  it("expands at exact boundaries without admitting ineligible suppliers", () => {
    expect(run(0).candidates.map(c=>c.providerId)).toEqual(["city"]);
    expect(run(29.99).candidates.map(c=>c.providerId)).toEqual(["city"]);
    expect(run(30).candidates.map(c=>c.providerId)).toEqual(["city","province"]);
    expect(run(60).candidates.map(c=>c.providerId)).toEqual(["city","province","country"]);
    expect(run(90).candidates.map(c=>c.providerId)).toEqual(["city","province","country","foreign"]);
    expect(run(90).state).toBe("pool");
  });
  it("does not expand when disabled", () => {
    const result=evaluateEcologyDispatchWindow(rows,{...policy,expand:false},started,now(180),"CN-ZJ-YIW");
    expect(result.candidates.map(c=>c.providerId)).toEqual(["city"]);
  });
  it("waits if a later tier has candidates and sends no eligible candidates to manual allocation", () => {
    expect(evaluateEcologyDispatchWindow([rows[3]],policy,started,now(0),"CN-ZJ-YIW").state).toBe("waiting");
    expect(evaluateEcologyDispatchWindow([rows[4]],policy,started,now(180),"CN-ZJ-YIW").state).toBe("manual");
    expect(evaluateEcologyDispatchWindow([rows[3]],{...policy,expand:false},started,now(180),"CN-ZJ-YIW").state).toBe("manual");
  });
  it("does not use an unverified customer location for priority", () => {
    const result=evaluateEcologyDispatchWindow(rows,policy,started,now(0),undefined,"US");
    expect(result.state).toBe("pool");
    expect(result.candidates).toHaveLength(4);
    expect(result.candidates.every(c=>c.rank===0)).toBe(true);
  });
  it("fails closed for invalid time or policy", () => {
    for(const result of [
      evaluateEcologyDispatchWindow(rows,policy,"invalid",now(0),"CN"),
      evaluateEcologyDispatchWindow(rows,policy,started,now(-1),"CN"),
      evaluateEcologyDispatchWindow(rows,{...policy,waitMinutes:0},started,now(0),"CN"),
      evaluateEcologyDispatchWindow(rows,{...policy,waitMinutes:1.5},started,now(0),"CN"),
    ]) {expect(result.state).toBe("review");expect(result.candidates).toEqual([]);}
  });
});

describe("multi-provider identity and authorization boundaries",()=>{
 const a={organizationId:"org-a",memberId:"member-a",providerId:"provider-a"};
 const b={organizationId:"org-b",memberId:"member-b",providerId:"provider-b"};
 const qa={...a,qualificationId:"q-a",serviceId:"us-company",supplierCents:35000,status:"可接单",confirmedAt:"2026-01-01T00:00:00Z",approvedRegionCode:"US",verifiedLocation:"CN-ZJ-YIW"};
 const qb={...qa,...b,qualificationId:"q-b",verifiedLocation:"US-CA"};
 const order={serviceId:"us-company",supplierCents:35000,requiredRegion:"US-CA,US-NY"};
 it("allows two different qualified suppliers, regardless of country of establishment",()=>{
  expect(ecologyQualifiedCandidates(order,[a,b],[qa,qb]).map(q=>q.providerId)).toEqual([a.providerId,b.providerId]);
 });
 it("excludes forged identities, paused qualifications and partial coverage",()=>{
  for(const invalid of [{...qb,organizationId:a.organizationId},{...qb,status:"已暂停"},{...qb,approvedRegionCode:"US-CA"},{...qb,confirmedAt:"invalid"}]){
   expect(ecologyQualifiedCandidates(order,[a,b],[qa,invalid]).map(q=>q.providerId)).toEqual([a.providerId]);
  }
 });
 it("rejects ambiguous duplicated provider and qualification IDs",()=>{
  expect(ecologyQualifiedCandidates(order,[a,{...b,providerId:a.providerId}],[qa])).toEqual([]);
  expect(ecologyQualifiedCandidates(order,[a,b],[qa,{...qb,qualificationId:qa.qualificationId}])).toEqual([]);
 });
 it("only exposes assigned orders to their exact assignee and never redispatches them",()=>{
  const assigned={...order,assignee:{...a,qualificationId:qa.qualificationId}};
  expect(ecologyCanViewAssignedOrder(assigned,a)).toBe(true);
  expect(ecologyCanViewAssignedOrder(assigned,b)).toBe(false);
  expect(ecologyCanViewAssignedOrder(assigned,{...a,memberId:b.memberId})).toBe(false);
  expect(ecologyQualifiedCandidates(assigned,[a,b],[qa,qb])).toEqual([]);
 });
 it("rejects invalid and mixed global region coverage",()=>{
  expect(ecologyCoverageAllows("US-CA,US-NY","US")).toBe(true);
  expect(ecologyCoverageAllows("US-CA,US-NY","US-CA")).toBe(false);
  expect(ecologyCoverageAllows("US-CA","ANY,US")).toBe(false);
  expect(ecologyCoverageAllows("UNVERIFIED","ANY")).toBe(false);
 });
});

describe("shared procurement pool",()=>{
 const a={organizationId:"org-a",memberId:"member-a",providerId:"a"},b={organizationId:"org-b",memberId:"member-b",providerId:"b"};
 const identities=[a,b],startedAt="2026-01-01T00:00:00Z",now=Date.parse(startedAt);
 const qa={...a,qualificationId:"qa",serviceId:"us-company",supplierCents:35000,status:"可接单",confirmedAt:startedAt,approvedRegionCode:"US",verifiedLocation:"CN-ZJ-YIW"};
 const qb={...qa,...b,qualificationId:"qb",verifiedLocation:"US-CA"};
 const qualifications=[qa,qb];
 const order:EcologyPoolOrder={id:"PO-1",buyerOrganizationId:"buyer-org",buyerMemberId:"buyer-member",serviceId:"us-company",supplierCents:35000,requiredRegion:"US",paid:true,held:false,status:"待接单",startedAt,policy:{priority:"customer",waitMinutes:30,expand:true},verifiedCustomerRegion:"CN-ZJ-YIW",serviceTargetRegion:"US"};
 it("shows the order to the nearest eligible provider, then expands the pool",()=>{
  expect(ecologyPoolCandidates(order,identities,qualifications,now).map(q=>q.providerId)).toEqual(["a"]);
  expect(ecologyPoolCandidates(order,identities,qualifications,now+90*60000).map(q=>q.providerId)).toEqual(["a","b"]);
 });
 it("excludes unpaid, held, assigned and unavailable orders",()=>{
  for(const o of [{...order,paid:false},{...order,held:true},{...order,status:"已完成"},{...order,assignee:{...a,qualificationId:"qa"}}])expect(ecologyPoolCandidates(o,identities,qualifications,now)).toEqual([]);
 });
 it("reserves only the exact qualified identity without relaxing eligibility",()=>{
  const reserved={...order,reservation:{...b,qualificationId:"qb"}};
  expect(ecologyPoolCandidates(reserved,identities,qualifications,now).map(q=>q.providerId)).toEqual(["b"]);
  expect(ecologyPoolCandidates(reserved,identities,[qa,{...qb,status:"已暂停"}],now)).toEqual([]);
  expect(ecologyPoolCandidates({...reserved,reservation:{...b,memberId:a.memberId,qualificationId:"qb"}},identities,qualifications,now)).toEqual([]);
 });
 it("excludes the buyer enterprise even through another member or a reservation",()=>{
  const own={...a,organizationId:order.buyerOrganizationId,memberId:"another-member"};
  const ownQualification={...qa,...own};
  const providers=[own,b],qs=[ownQualification,qb];
  expect(ecologyPoolCandidates(order,providers,qs,now+90*60000).map(q=>q.providerId)).toEqual(["b"]);
  const reserved={...order,reservation:{...own,qualificationId:ownQualification.qualificationId}};
  expect(ecologyPoolCandidates(reserved,providers,qs,now+90*60000)).toEqual([]);
  expect(ecologySupplierPoolProjection([reserved],own,providers,qs,now+90*60000)).toEqual([]);
 });
 it("projects only supplier fields and never leaks buyer identity, contact or payment",()=>{
  const rows=ecologySupplierPoolProjection([{...order}],a,identities,qualifications,now);
  expect(rows).toEqual([{id:"PO-1",serviceId:"us-company",supplierCents:35000,status:"待接单",held:false,serviceTargetRegion:"US",qualificationId:"qa",canClaim:true}]);
  expect(ecologySupplierPoolProjection([order],b,identities,qualifications,now)).toEqual([]);
  expect(ecologySupplierPoolProjection([order],{...a,memberId:"forged"},identities,qualifications,now)).toEqual([]);
  expect(ecologySupplierPoolProjection([order,order],a,identities,qualifications,now)).toEqual([]);
 });
 it("keeps a claimed order visible only to its owner and disables another claim",()=>{
  const assigned={...order,status:"服务中",assignee:{...a,qualificationId:"qa"}};
  expect(ecologySupplierPoolProjection([assigned],a,identities,qualifications,now)[0]?.canClaim).toBe(false);
  expect(ecologySupplierPoolProjection([assigned],b,identities,qualifications,now+90*60000)).toEqual([]);
 });
});

describe("optional professional credentials are independent of location",()=>{
 const now=Date.parse("2026-12-13T12:00:00Z");
 const policy:CredentialPolicy={requirements:[{id:"cred-a",name:"演示专项证明",description:"仅模拟",expiryRequired:true},{id:"cred-b",name:"演示授权",description:"仅模拟",expiryRequired:false}]};
 const approval:CredentialApproval={policy,reviewedAt:"2026-12-01T00:00:00Z",evidence:[{requirementId:"cred-a",demoAttachment:true,expiresOn:"2026-12-13"},{requirementId:"cred-b",demoAttachment:true}]};
 it("does not require credentials for ordinary services",()=>{
  expect(credentialsReady(undefined,undefined,now)).toBe(true);
  expect(credentialsReady({requirements:[]},undefined,now)).toBe(true);
 });
 it("requires every proof, valid expiry and explicit approval",()=>{
  expect(validCredentialPolicy(policy)).toBe(true);
  expect(credentialsReady(policy,undefined,now)).toBe(false);
  expect(credentialEvidenceValid(policy,approval.evidence.slice(0,1),now)).toBe(false);
  expect(credentialEvidenceValid(policy,[{requirementId:"cred-a",demoAttachment:true},approval.evidence[1]],now)).toBe(false);
  expect(credentialsReady(policy,approval,now)).toBe(true);
  expect(credentialsReady(policy,approval,Date.parse("2026-12-14T00:00:00Z"))).toBe(false);
 });
 it("requires re-review when current policy differs from the approved snapshot",()=>{
  expect(credentialsReady({requirements:policy.requirements.map(r=>({...r,description:"新版要求"}))},approval,now)).toBe(false);
  expect(credentialEvidenceValid(policy,[{...approval.evidence[0],expiresOn:"2027-02-30"},approval.evidence[1]],now)).toBe(false);
 });
});

// A qualification authorizes the service, not a price. The order retains its own price snapshot.
it("does not revoke approved service access when the catalog price changes",()=>{
 const identity={organizationId:"o",memberId:"m",providerId:"p"};
 const q={...identity,qualificationId:"q",serviceId:"s",supplierCents:35000,status:"可接单",confirmedAt:"2026-01-01T00:00:00Z"};
 expect(ecologyQualifiedCandidates({serviceId:"s",supplierCents:32000},[identity],[q])).toHaveLength(1);
});
