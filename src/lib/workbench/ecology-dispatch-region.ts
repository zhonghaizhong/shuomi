/** Pure candidate ranking for ecology dispatch; callers must supply verified eligibility.
 * Region codes are hierarchical country / province / city identifiers from a shared directory.
 * No automatic assignment or identity authorization is performed here.
 */
export type EcologyDispatchPriority = "customer" | "service" | "pool";
export type EcologyDispatchCandidate = {
  providerId: string;
  qualificationId: string;
  eligible: boolean;
  verifiedLocation?: string;
};
const validLocation = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Z]{2}(?:-[A-Z0-9]{1,8}){0,2}$/.test(v);

export function ecologyLocalityRank(target: unknown, location: unknown): number {
  if (!validLocation(target) || !validLocation(location)) return 0;
  const a = target.split("-"), b = location.split("-");
  let rank = 0;
  while (rank < Math.min(a.length, b.length) && a[rank] === b[rank]) rank++;
  return rank;
}

export function rankEcologyDispatchCandidates(
  candidates: readonly EcologyDispatchCandidate[],
  priority: EcologyDispatchPriority,
  verifiedCustomerRegion?: string,
  serviceTargetRegion?: string,
) {
  const target = priority === "customer" ? verifiedCustomerRegion :
    priority === "service" ? serviceTargetRegion : undefined;
  return candidates.filter(c => c.eligible === true && !!c.providerId && !!c.qualificationId)
    .map(c => ({ ...c, rank: ecologyLocalityRank(target, c.verifiedLocation) }))
    .sort((a,b) => b.rank - a.rank || a.providerId.localeCompare(b.providerId) ||
      a.qualificationId.localeCompare(b.qualificationId));
}

/** Evaluate an explicit, immutable order policy against current eligible candidates.
 * The caller must recheck the result under the order's claim transaction.
 * No qualified candidates means manual allocation; a timeout never relaxes eligibility.
 */
export type EcologyDispatchPolicy = {
  priority: EcologyDispatchPriority;
  waitMinutes: number;
  expand: boolean;
};
export function evaluateEcologyDispatchWindow(
  candidates: readonly EcologyDispatchCandidate[],
  policy: EcologyDispatchPolicy,
  startedAt: string,
  nowMs: number,
  verifiedCustomerRegion?: string,
  serviceTargetRegion?: string,
) {
  const ranked = rankEcologyDispatchCandidates(candidates, policy.priority,
    verifiedCustomerRegion, serviceTargetRegion);
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started) || !Number.isFinite(nowMs) || nowMs < started ||
      !Number.isSafeInteger(policy.waitMinutes) || policy.waitMinutes < 1 ||
      policy.waitMinutes > 10080 || typeof policy.expand !== "boolean" ||
      !["customer","service","pool"].includes(policy.priority)) {
    return { state: "review" as const, candidates: [] as typeof ranked };
  }
  if (!ranked.length) return { state: "manual" as const, candidates: ranked };
  const target = policy.priority === "customer" ? verifiedCustomerRegion :
    policy.priority === "service" ? serviceTargetRegion : undefined;
  if (policy.priority === "pool" || !validLocation(target))
    return { state: "pool" as const, candidates: ranked };
  const depth = target.split("-").length;
  const elapsed = Math.floor((nowMs - started) / (policy.waitMinutes * 60000));
  const minimumRank = policy.expand ? Math.max(0, depth - elapsed) : depth;
  const available = ranked.filter(c => c.rank >= minimumRank);
  return {
    state: available.length ? (minimumRank === 0 ? "pool" as const : "priority" as const) :
      policy.expand ? "waiting" as const : "manual" as const,
    candidates: available,
  };
}

/** Identity-aware candidate projection for the future shared procurement adapter.
 * A caller must obtain identities and qualifications from trusted records, not request payloads.
 * Never treats a matching geography as an authorization.
 */
export type EcologyProviderIdentity = { organizationId:string; memberId:string; providerId:string };
export type EcologyProviderQualification = EcologyProviderIdentity & {
  qualificationId:string; serviceId:string; supplierCents:number;
  status:string; confirmedAt?:string; approvedRegionCode?:string; verifiedLocation?:string;
};
export type EcologyProcurementScope = {
  serviceId:string; supplierCents:number; requiredRegion?:string;
  assignee?:EcologyProviderIdentity & {qualificationId:string};
};
const identityFields = (p:EcologyProviderIdentity) => [p.organizationId,p.memberId,p.providerId];
const completeIdentity = (p:EcologyProviderIdentity) => identityFields(p).every(v=>typeof v==="string"&&v.trim().length>0);
export const sameEcologyIdentity = (a:EcologyProviderIdentity,b:EcologyProviderIdentity) =>
  completeIdentity(a)&&completeIdentity(b)&&identityFields(a).every((v,i)=>v===identityFields(b)[i]);
function coverageCodes(value:unknown):string[]|undefined {
  if(typeof value!=="string")return undefined;
  const codes=value.split(",");
  return codes.length<=50&&new Set(codes).size===codes.length&&codes.every(c=>c==="ANY"||validLocation(c))&&(!codes.includes("ANY")||codes.length===1)?codes:undefined;
}
export function ecologyCoverageAllows(required?:string,approved?:string):boolean {
  if(required===undefined||required==="ANY")return true;
  const targets=coverageCodes(required),scope=coverageCodes(approved);
  return !!targets&&!!scope&&targets.every(t=>scope.some(s=>s==="ANY"||s===t||t.startsWith(s+"-")));
}
export function ecologyQualifiedCandidates(order:EcologyProcurementScope,identities:readonly EcologyProviderIdentity[],qualifications:readonly EcologyProviderQualification[]){
  if(order.assignee||!order.serviceId||!Number.isSafeInteger(order.supplierCents)||order.supplierCents<=0)return [];
  return qualifications.filter(q=>completeIdentity(q)&&!!q.qualificationId&&
    qualifications.filter(x=>x.qualificationId===q.qualificationId).length===1&&
    identities.filter(p=>p.providerId===q.providerId).length===1&&
    identities.some(p=>sameEcologyIdentity(p,q))&&q.serviceId===order.serviceId&&
    (q.status==="可接单"&&!!q.confirmedAt&&Number.isFinite(Date.parse(q.confirmedAt))||q.status==="待确认结算价")&&
    ecologyCoverageAllows(order.requiredRegion,q.approvedRegionCode))
    .map(q=>({...q,eligible:true as const}));
}
export function ecologyCanViewAssignedOrder(order:EcologyProcurementScope,identity:EcologyProviderIdentity){
  return !!order.assignee&&!!order.assignee.qualificationId&&sameEcologyIdentity(order.assignee,identity);
}

/** Shared procurement projection: buyer scope remains the canonical order owner.
 * The supplier receives only its own procurement fields, not buyer payment or contact data.
 * The persistence adapter must lock the canonical order and re-evaluate on every claim.
 */
export type EcologyPoolOrder = EcologyProcurementScope & {
  id:string; buyerOrganizationId:string; buyerMemberId:string;
  paid:boolean; held:boolean; status:string; startedAt:string;
  policy:EcologyDispatchPolicy; verifiedCustomerRegion?:string; serviceTargetRegion?:string;
  reservation?:EcologyProviderIdentity & {qualificationId:string};
};
export function ecologyPoolCandidates(order:EcologyPoolOrder,identities:readonly EcologyProviderIdentity[],qualifications:readonly EcologyProviderQualification[],nowMs:number){
  if(!order.id||!order.buyerOrganizationId||!order.buyerMemberId||order.paid!==true||order.held!==false||order.status!=="待接单"||order.assignee)return [];
  // A buyer cannot assign its own enterprise to fulfill its order, including through another member.
  const qualified=ecologyQualifiedCandidates(order,identities,qualifications)
    .filter(q=>q.organizationId!==order.buyerOrganizationId);
  const reservation=order.reservation;
  if(reservation)return qualified.filter(q=>sameEcologyIdentity(q,reservation)&&q.qualificationId===reservation.qualificationId);
  const window=evaluateEcologyDispatchWindow(qualified,order.policy,order.startedAt,nowMs,order.verifiedCustomerRegion,order.serviceTargetRegion);
  return qualified.filter(q=>window.candidates.some(c=>c.providerId===q.providerId&&c.qualificationId===q.qualificationId));
}
export function ecologySupplierPoolProjection(orders:readonly EcologyPoolOrder[],identity:EcologyProviderIdentity,identities:readonly EcologyProviderIdentity[],qualifications:readonly EcologyProviderQualification[],nowMs:number){
  if(!completeIdentity(identity)||identities.filter(p=>p.providerId===identity.providerId).length!==1||!identities.some(p=>sameEcologyIdentity(p,identity)))return [];
  return orders.filter(o=>orders.filter(other=>other.id===o.id).length===1).flatMap(o=>{
    const assigned=ecologyCanViewAssignedOrder(o,identity);
    const candidate=assigned?undefined:ecologyPoolCandidates(o,identities,qualifications,nowMs).find(q=>sameEcologyIdentity(q,identity));
    return assigned||candidate?[{id:o.id,serviceId:o.serviceId,supplierCents:o.supplierCents,status:o.status,held:o.held,serviceTargetRegion:o.serviceTargetRegion,qualificationId:assigned?o.assignee!.qualificationId:candidate!.qualificationId,canClaim:!!candidate}]:[];
  });
}
