import { describe, expect, it } from "vitest";
import { ecologyLocalityRank, rankEcologyDispatchCandidates, evaluateEcologyDispatchWindow } from "./ecology-dispatch-region";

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
