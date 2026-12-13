import { describe, expect, it } from "vitest";
import { ecologyLocalityRank, rankEcologyDispatchCandidates } from "./ecology-dispatch-region";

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
