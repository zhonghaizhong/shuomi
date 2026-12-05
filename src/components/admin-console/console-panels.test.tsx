import {describe,it,expect} from "vitest";
import {allowedSections,buildConsolePanels} from "./console-panels";
describe("formal admin console projections",()=>{
 it("shows only explicitly permitted sections",()=>{expect(allowedSections(["admin.access.read","admin.audit.read"]).map(s=>s.id)).toEqual(["audit"]);expect(allowedSections(["admin.access.read"])).toEqual([])});
 it("distinguishes real zero, unavailable and denial",()=>{
  const panels=buildConsolePanels("operations",{scope:"platform-aggregate",mode:"read-only",ecology:{status:"available",total:"0"},supplyMarket:{status:"denied"}});
  expect(panels?.[0].rows[0].value).toBe("0");expect(panels?.[1].status).toBe("无权限");
  expect(buildConsolePanels("operations",{ecology:{total:"0"}})).toBeNull();
 });
 it("preserves exact money without using floating point",()=>{
  const unavailable={status:"unavailable"};
  const panels=buildConsolePanels("finance",{scope:"verified-platform-organization",mode:"read-only",overview:unavailable,storage:unavailable,resources:unavailable,wallet:{status:"available",value:{currency:"CNY",availableMinor:"9007199254740993",reservedMinor:"0",debtMinor:"0",lifetimeTopupMinor:"9007199254740993",lifetimeSpendMinor:"0",observedAt:"2026-12-05T00:00:00Z"}}});
  expect(panels?.[1].rows[0].value).toBe("¥90,071,992,547,409.93");
  expect(panels?.[0].status).toBe("来源不可用");
 });
});
