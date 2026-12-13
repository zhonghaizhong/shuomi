/** Pure candidate ranking for ecology dispatch; callers must supply verified eligibility.
 * Region codes are hierarchical country / province / city identifiers from a shared directory.
 * No automatic assignment, identity authorization or timeout expansion is performed here.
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
