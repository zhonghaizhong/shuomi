import {expect,test,type Page,type BrowserContext} from "@playwright/test";
const base="/shuomi/#/workbench";
const prefix="shuomi:admin-review-demo-v1:";
async function decide(page:Page,context:BrowserContext,module:string,section:string,approved:boolean){
 const id=await page.evaluate(({prefix,section})=>sessionStorage.getItem(prefix+"current:"+section),{prefix,section});
 expect(id).toBeTruthy();
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#"+module+"/"+section);
  const row=admin.locator("#tablearea tr").filter({hasText:id!});
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("待审核");
  await row.getByRole("button",{name:"去审核"}).click();
  await expect(admin.locator("#dialog [data-application-review-tab]")).toHaveText(["申请信息","提交资料","审核记录"]);
  await admin.getByRole("tab",{name:"提交资料",exact:true}).click();
  await expect(admin.locator("#applicationReviewPanel1")).toBeVisible();
  await admin.getByRole("tab",{name:"审核记录",exact:true}).click();
  await expect(admin.locator("#applicationReviewPanel2")).toBeVisible();
  await admin.getByRole("tab",{name:"申请信息",exact:true}).click();
  if(section==="providerReview"){await expect(admin.locator("#dialog")).toContainText("验收机构");await expect(admin.locator("#dialog")).toContainText("演示服务能力");await expect(admin.locator("#dialog")).toContainText("验收 test@example.com");}
  if(!approved){await admin.locator("#reject").click();await expect(admin.locator("#reason")).toBeVisible();await expect(row).toContainText("待审核")}
  await admin.locator("#reason").fill(approved?"验收通过":"验收：请补充资料");
  await admin.locator(approved?"#approve":"#reject").click();
  await expect(row).toContainText(approved?"审核通过":"已驳回");
  await expect(row.getByRole("button",{name:"去审核"})).toHaveCount(0);
  const data=await admin.evaluate(({prefix,section,id})=>JSON.parse(localStorage.getItem(prefix+section+":"+encodeURIComponent(id!))||"null"),{prefix,section,id});
  expect(data.status).toBe(approved?"已通过":"未通过");
  expect(Object.keys(data).sort()).toEqual(["schema","section","id","organizationId","memberId","status","createdAt","updatedAt","reviewNote","reviewedAt","reviewer",...(section==="providerReview"?["providerSnapshot"]:[])].sort());
  if(section==="providerReview")expect(data.providerSnapshot).toMatchObject({company:expect.any(String),category:expect.any(String),description:expect.any(String)});
 }finally{await admin.close()}
}
test("V5 catalog request: backend rejection and resubmission",async({page,context})=>{
 await page.goto(base+"/supply/catalogs/apply");
 const root=page.locator('[data-catalog-apply]');
 await root.getByRole("textbox",{name:/货盘名称/}).fill("验收货盘");
 await root.getByRole("textbox",{name:/货盘网址/}).fill("https://example.com");
 await root.getByRole("textbox",{name:/对接联系人/}).fill("验收 test@example.com");
 await root.getByRole("textbox",{name:/主要商品类目/}).fill("家居");
 await root.getByRole("button",{name:"提交对接申请"}).click();
 await page.getByRole("button",{name:"关闭操作弹窗"}).click();
 const firstId=await page.evaluate(p=>sessionStorage.getItem(p+"current:catalogReview"),prefix);
 await decide(page,context,"supply","catalogReview",false);
 await expect(root).toContainText("后台初审未通过");
 await expect(root).toContainText("验收：请补充资料");
 await root.getByRole("button",{name:"提交对接申请"}).click();
 await page.getByRole("button",{name:"关闭操作弹窗"}).click();
 await decide(page,context,"supply","catalogReview",true);
 await expect(root).toContainText("后台初审通过");
 const history=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).map(k=>JSON.parse(localStorage.getItem(k)!)),prefix);
 expect(history).toHaveLength(2);
 expect(history.find(r=>r.id===firstId)).toMatchObject({status:"未通过",reviewNote:"验收：请补充资料"});
 expect(history.find(r=>r.id!==firstId)).toMatchObject({status:"已通过",reviewNote:"验收通过"});
});
for(const [kind,module,section] of [["tool","tools","toolCustom"],["agent","agents","agentCustom"]] as const){
 test("V5 "+kind+" customization admin review",async({page,context})=>{
  await page.goto(base+"/"+module+"/custom/new");
  const root=page.locator(kind==="tool"?"[data-tool-custom-page]":"[data-agent-customization]");
  await root.getByRole("textbox",{name:kind==="tool"?"工具需求名称":"需求名称",exact:true}).fill("验收需求");
  if(kind==="tool")await root.getByRole("textbox",{name:"使用场景",exact:true}).fill("测试场景");
  else await root.getByRole("combobox",{name:"主要使用场景"}).selectOption("商品与供应链管理");
  await root.getByRole("textbox",{name:kind==="tool"?"工具功能与执行规则":"希望智能体完成什么？"}).fill("验收流程");
  await root.getByRole("textbox",{name:"联系人",exact:true}).fill("验收联系人");
  await root.getByRole("textbox",{name:"手机或微信",exact:true}).fill("test@example.com");
  await root.getByRole("checkbox").check();
  await root.getByRole("button",{name:"提交定制需求"}).click();
  await page.getByRole("button",{name:"确认保存演示记录"}).click();
  await expect(page).toHaveURL(/custom\/progress/);
  await decide(page,context,module,section,true);
  await root.getByRole("button",{name:"本地演示记录"}).click();
  await expect(root).toContainText("后台初审通过");
  await expect(root).toContainText("验收通过");
 });
}
test("V5 provider review: rejection returns to supplement, approval requires agreement",async({page,context})=>{
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await dialog.getByRole("textbox",{name:/机构名称/}).fill("验收机构");
 await dialog.getByRole("textbox",{name:/联系人及联系方式/}).fill("验收 test@example.com");
 await dialog.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await dialog.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示服务能力");
 await dialog.getByRole("button",{name:"提交入驻申请"}).click();
 // The cross-tab write lock is asynchronous: wait for the actual committed request in the UI.
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 const firstId=await page.evaluate(p=>sessionStorage.getItem(p+"current:providerReview"),prefix);
 expect(firstId).toBeTruthy();
 await decide(page,context,"ecosystem","providerReview",false);
 await expect(dialog).toContainText("待补充资料");
 await dialog.getByRole("button",{name:"补充申请资料"}).click();
 await dialog.getByRole("button",{name:"提交入驻申请"}).click();
 await expect(dialog.getByText(/后台审核编号：DEMO-/)).toBeVisible();
 await expect.poll(()=>page.evaluate(p=>sessionStorage.getItem(p+"current:providerReview"),prefix)).not.toBe(firstId);
 await decide(page,context,"ecosystem","providerReview",true);
 await expect(dialog).toContainText("审核通过");
 await expect(dialog.getByRole("button",{name:"确认签署协议"})).toBeDisabled();
 await expect(dialog).not.toContainText("已入驻");
 const history=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"providerReview:")).map(k=>JSON.parse(localStorage.getItem(k)!)),prefix);
 expect(history).toHaveLength(2);
 expect(history.find(r=>r.id===firstId)).toMatchObject({status:"未通过",reviewNote:"验收：请补充资料"});
 expect(history.find(r=>r.id!==firstId)).toMatchObject({status:"已通过",reviewNote:"验收通过"});
});
test("V5 enterprise review captures submitted form and blocks unsupported verification approval",async({page,context})=>{
 await page.goto(base+"/account/profile/verification");
 const root=page.locator('[data-account-profile-page="verification"]');
 await root.getByRole("textbox",{name:"企业名称",exact:true}).fill("验收企业原始资料");
 await root.getByRole("button",{name:"核对认证资料"}).click();
 await expect(root).toContainText("待后台审核（演示）");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers/verify");
  const request=admin.locator("#tablearea tr").filter({hasText:"验收企业原始资料"});
  await request.getByRole("button",{name:"去审核"}).click();
  await expect(admin.locator("#dialog")).toContainText("验收企业原始资料");
  await admin.getByRole("tab",{name:"提交资料",exact:true}).click();
  await expect(admin.locator("#applicationReviewPanel1")).toContainText("未取得上传文件记录");
  await admin.locator("#applicationReviewMaximize").click();
  await expect(admin.locator("#dialog")).toHaveClass(/application-review-maximized/);
  await admin.locator("#applicationReviewMaximize").click();
  await admin.locator("#approve").click();
  await expect(request).toContainText("待审核");
  await admin.locator("#reason").fill("验收：缺少原件");
  await admin.locator("#reject").click();
  await expect(request).toContainText("已驳回");
  await expect(root).toContainText("验收：缺少原件");
 }finally{await admin.close()}
});

test("V5 simultaneous tabs cannot create duplicate catalog requests or overwrite a decision",async({page,context})=>{
 const other=await context.newPage(),admin1=await context.newPage(),admin2=await context.newPage();
 try{
  for(const client of [page,other]){
   await client.goto(base+"/supply/catalogs/apply");
   const root=client.locator("[data-catalog-apply]");
   await root.getByRole("textbox",{name:/货盘名称/}).fill("并发验收货盘");
   await root.getByRole("textbox",{name:/货盘网址/}).fill("https://example.com");
   await root.getByRole("textbox",{name:/对接联系人/}).fill("验收 test@example.com");
   await root.getByRole("textbox",{name:/主要商品类目/}).fill("家居");
  }
  await Promise.all([page,other].map(client=>client.locator("[data-catalog-apply]").getByRole("button",{name:"提交对接申请"}).click()));
  await expect.poll(async()=>await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).length,prefix)).toBe(1);
  const id=await page.evaluate(p=>Object.keys(localStorage).filter(k=>k.startsWith(p+"catalogReview:")).map(k=>JSON.parse(localStorage.getItem(k)!).id)[0],prefix);
  expect(id).toBeTruthy();
  for(const admin of [admin1,admin2]){
   await admin.goto("/shuomi/admin/#supply/catalogReview");
   await admin.locator("#tablearea tr").filter({hasText:id}).getByRole("button",{name:"去审核"}).click();
  }
  await admin1.locator("#reason").fill("并发验收通过");
  await admin2.locator("#reason").fill("并发验收驳回");
  await Promise.all([admin1.locator("#approve").click(),admin2.locator("#reject").click()]);
  const getDecision=()=>page.evaluate(({p,id})=>JSON.parse(localStorage.getItem(p+"catalogReview:"+encodeURIComponent(id))!),{p:prefix,id});
  await expect.poll(async()=>(await getDecision()).status).not.toBe("待审核");
  const winner=await getDecision();
  expect(winner.reviewNote).toBe(winner.status==="已通过"?"并发验收通过":"并发验收驳回");
  for(const admin of [admin1,admin2]){
   const row=admin.locator("#tablearea tr").filter({hasText:id});
   await expect(row).toContainText(winner.status==="已通过"?"审核通过":"已驳回");
   await expect(row.getByRole("button",{name:"去审核"})).toHaveCount(0);
  }
  expect(await getDecision()).toEqual(winner);
 }finally{await Promise.all([other,admin1,admin2].map(p=>p.close()))}
});

test("organization IDs and demo certification are scoped, review decision updates the same client organization",async({page,context})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 const table=page.locator(".customer-table"),main=table.getByRole("row").filter({hasText:"SM-ENT-000001"}),a=table.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"}),b=table.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-MEMBER"});
 await expect(table.getByRole("columnheader",{name:"组织编号",exact:true})).toBeVisible();
 await expect(main.locator("td").nth(1)).toHaveText("SM-ENT-000001");
 await expect(table.locator("tbody tr")).toHaveCount(6);
 await expect(main.locator("td").nth(2)).toHaveText("企业");
 await expect(table.getByRole("row").filter({hasText:"SIM-ORG-PERSONAL-01"}).locator("td").nth(2)).toHaveText("个人");
 await page.getByRole("button",{name:/个人主体/}).click();
 await expect(table.locator("tbody tr")).toHaveCount(3);
 await page.locator("#customerCertFilter").selectOption("pending");
 await page.locator("#customerFind").click();
 await expect(table.locator("tbody tr")).toHaveCount(1);
 await expect(table.locator("tbody")).toContainText("模拟个人运营团队");
 await page.getByRole("button",{name:/全部组织/}).click();
 await page.locator("#customerCertFilter").selectOption("all");
 await page.locator("#customerFind").click();
 await expect(a.locator("td").nth(3)).toHaveText("待审核");
 await expect(b.locator("td").nth(3)).toHaveText("审核未通过");
 await expect(main.locator("td").nth(3)).toHaveText("已认证");
 await page.locator("#customerCertFilter").selectOption("pending");
 await page.locator("#customerFind").click();
 await expect(table.locator("tbody tr")).toHaveCount(2);
 await expect(a).toBeVisible();
 await page.locator("#customerCertFilter").selectOption("all");
 await page.locator("#customerFind").click();
 await a.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("待审核（演示）");
 await page.locator("#customerClose").click();
 const client=await context.newPage();
 try{
  await client.goto(base);
  await client.evaluate(()=>sessionStorage.setItem("shuomi-showcase-active-identity-v1",JSON.stringify({organizationId:"SIM-ORG-COLLEAGUE-ADMIN",memberId:"SIM-COLLEAGUE-01"})));
  await client.reload();
  await expect(client.locator("[data-external-certification]")).toHaveText("主体认证：待审核（演示）");
  await page.goto("/shuomi/admin/#customers/verify");
  const request=page.locator("#tablearea tr").filter({hasText:"DEMO-VERIFY-ORG-A-01"});
  await expect(request).toHaveCount(1);
  await request.getByRole("button",{name:"查看",exact:true}).click();
  await expect(page.locator("#dialog")).toContainText("无客户端原始表单快照");
  await expect(page.locator("#approve")).toHaveCount(0);
  await page.locator("#dialog").getByRole("button",{name:"关闭",exact:true}).last().click();
  await expect(client.locator("[data-external-certification]")).toHaveText("主体认证：待审核（演示）");
  await page.goto("/shuomi/admin/#customers/companies");
  await expect(a.locator("td").nth(3)).toHaveText("待审核");
  await expect(b.locator("td").nth(3)).toHaveText("审核未通过");
  await expect(main.locator("td").nth(3)).toHaveText("已认证");
 }finally{await client.close()}
});
test("customer directory unifies navigation and preserves multi-organization roles without cross-tenant resources",async({page})=>{
 await page.goto("/shuomi/admin/#customers");
 await expect(page.getByRole("heading",{name:"客户列表"})).toBeVisible();
 await expect(page.getByRole("tab",{name:"组织列表"})).toHaveAttribute("aria-selected","true");
 await expect(page.locator("#nav [data-sub]")).toHaveCount(3);
 await page.getByRole("tab",{name:"用户列表"}).click();
 const colleague=page.getByRole("row").filter({hasText:"SIM-COLLEAGUE-01"});
 await expect(colleague.locator(".customer-org-count-cell")).toHaveText("3");
 await colleague.getByRole("button",{name:"模拟同事01",exact:true}).click();
 const dialog=page.locator("#dialog");
 await expect(dialog).toContainText("模拟企业A（运营公司）");
 await expect(dialog).toContainText("模拟企业B（供应链公司）");
 await expect(dialog.getByRole("row").filter({hasText:"模拟企业A（运营公司）"})).toContainText("管理员");
 await expect(dialog.getByRole("row").filter({hasText:"模拟企业B（供应链公司）"})).toContainText("子账号");
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.getByRole("tab",{name:"组织列表"}).click();
 await page.locator("[data-customer-org=SIM-ORG-COLLEAGUE-ADMIN]").click();
 await expect(dialog).toContainText("该组织尚未接入独立业务快照");
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",role:"管理员",status:"正常"},{id:"custom-test",name:"客户端新增人员",email:"custom@example.test",role:"运营",status:"已停用"}]})));
 await page.reload();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await page.locator("#customerSearch").fill("客户端新增人员");
 await page.locator("#customerFind").click();
 await expect(page.getByRole("row").filter({hasText:"custom-test"})).toBeVisible();
 await page.locator("[data-customer-user=custom-test]").click();
 await expect(dialog).toContainText("已停用");
});
test("customer relation dialogs expose account, role, membership status and actual join dates without horizontal overflow",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"}),dialog=page.locator("#dialog");
 await main.getByRole("button",{name:"4 人"}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.locator(".customer-relation-summary")).toContainText("成员 4 人");
 await expect(dialog.locator(".customer-relation-summary")).toContainText("管理员 1 人");
 for(const name of ["成员姓名","用户编号","邮箱","手机号码","组织角色","成员状态","加入时间"])await expect(dialog.getByRole("columnheader",{name,exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-relation-avatar")).toHaveCount(0);
 const member=dialog.getByRole("row").filter({hasText:"模拟同事01"});
 await expect(member.locator("td").nth(1)).toHaveText("SIM-COLLEAGUE-01");
 await expect(member.locator("td").nth(2)).toHaveText("c***@example.test");
 await expect(member.locator("td").nth(3)).toHaveText("—");
 await expect(member.locator("td").nth(6)).toHaveText("2026-11-22");
 const noOverflow=()=>dialog.locator(".customer-relation-table").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelector("table")!.scrollWidth<=el.clientWidth+1);
 expect(await noOverflow()).toBeTruthy();
 await member.getByRole("button",{name:"模拟同事01",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"用户详情 · 模拟同事01"})).toBeVisible();
 for(const name of ["组织名称","组织编号","主体类型","组织角色","成员状态","加入时间"])await expect(dialog.getByRole("columnheader",{name,exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-relation-avatar")).toHaveCount(0);
 const org=dialog.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"});
 await expect(org.locator("td").nth(1)).toHaveText("SIM-ORG-COLLEAGUE-ADMIN");
 await expect(org.locator("td").nth(2)).toHaveText("企业");
 await expect(org).toContainText("管理员");
 await expect(org.locator("td").last()).toHaveText("—");
 await org.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-overview-header")).toContainText("模拟企业A（运营公司）");
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await dialog.getByRole("button",{name:"返回",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"用户详情 · 模拟同事01",exact:true})).toBeVisible();
 await dialog.getByRole("button",{name:"返回",exact:true}).click();
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.locator("#customerBack")).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 expect(await noOverflow()).toBeTruthy();
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await page.locator("[data-customer-user=SIM-COLLEAGUE-01]").click();
 await expect(dialog.getByRole("heading",{name:"用户详情 · 模拟同事01",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-relation-summary")).toContainText("所属组织 3 个");
 expect(await noOverflow()).toBeTruthy();
});
test("customer directory uses one name entry per row, organization names and independent certification filter",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await expect(page.locator(".customer-table").getByRole("columnheader",{name:"操作",exact:true})).toHaveCount(0);
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await expect(page.locator("#dialog").getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await page.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.locator(".customer-table").getByRole("columnheader",{name:"操作",exact:true})).toHaveCount(0);
 const row=page.getByRole("row").filter({hasText:"SIM-COLLEAGUE-01"});
 await expect(row).toContainText("武汉硕米电子商务有限公司");
 await expect(row.locator(".customer-org-count-cell")).toHaveText("3");
 await expect(row.locator("[data-customer-user]")).toHaveCount(1);
 await expect(row.locator("[data-customer-org], [data-customer-user-orgs]")).toHaveCount(0);
 await expect(row.locator(".customer-org-name")).toHaveText("武汉硕米电子商务有限公司");
 await expect(page.locator(".customer-user-list").getByRole("columnheader",{name:"组织数量",exact:true})).toBeVisible();
 const orgDialog=page.locator("#dialog");
 await row.getByRole("button",{name:"模拟同事01",exact:true}).click();
 await expect(orgDialog.getByRole("heading",{name:"用户详情 · 模拟同事01",exact:true})).toBeVisible();
 await expect(orgDialog.locator(".customer-membership-org-table tbody tr")).toHaveCount(3);
 await orgDialog.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
 await expect(orgDialog.locator(".customer-overview-header")).toContainText("模拟企业A（运营公司）");
 await orgDialog.getByRole("button",{name:"返回",exact:true}).click();
 await expect(orgDialog.getByRole("heading",{name:"用户详情 · 模拟同事01",exact:true})).toBeVisible();
 await orgDialog.locator("#customerClose").click();
 await expect(row).toBeVisible();
 await expect(page.locator("#customerNext")).toHaveCount(0);
 await page.locator("#customerCertFilter").selectOption("verified");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(1);
 await expect(page.locator(".customer-table tbody tr")).toContainText("林晨");
 await page.locator("#customerCertFilter").selectOption("unknown");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(3);
 await row.getByRole("button",{name:"模拟同事01",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("所属组织 3 个");
});
test("platform admin directory displays full contacts without duplicating user details",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",phone:"2025550142",role:"管理员",status:"正常"}]})));
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.getByRole("row").filter({hasText:"SM-ENT-000001"}).getByRole("button",{name:"4 人"}).click();
 await expect(dialog).toContainText("202****0142");
 await expect(dialog).not.toContainText("2025550142");
 await dialog.getByRole("button",{name:"林晨",exact:true}).click();
 await expect(dialog).not.toContainText("202****0142");
 await expect(dialog.locator("[data-customer-reveal]")).toHaveCount(0);
 await expect(dialog.getByRole("button",{name:"上一页",exact:true})).toBeDisabled();
 await expect(dialog.getByRole("button",{name:"下一页",exact:true})).toBeDisabled();
 await dialog.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 const user=page.getByRole("row").filter({hasText:"SM-USER-000001"});
 await expect(user.locator("td").nth(1)).toHaveText("SM-USER-000001");
 await expect(user.locator("td").nth(2)).toHaveText("admin@example.com");
 await expect(user.locator("td").nth(3)).toHaveText("2025550142");
 await expect(user.locator("[data-customer-reveal]")).toHaveCount(0);
 await page.locator("#customerSearch").fill("2025550142");
 await page.locator("#customerFind").click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(1);
});
test("customer permission preview respects assigned organization, field levels, revoked role and disabled accounts",async({page})=>{
 await page.goto("/shuomi/admin/#system/admins");
 await page.evaluate(()=>{
  localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",phone:"2025550142",role:"管理员",status:"正常"}]}));
  localStorage.setItem("shuomi:admin-subaccount-config-demo-v1",JSON.stringify({schema:2,roles:[{id:"R",name:"验收客服",permissions:["menu:companies","menu:users"],customerAccess:{scope:"assigned",orgs:[],fields:{phone:"full",email:"masked",wallet:"none",spent:"none"}}}],accounts:[{id:"A",name:"验收客服",login:"test-support",role:"R",enabled:true}],warehouseAssignments:[],customerAssignments:[{accountId:"A",orgId:"SM-ENT-000001"}]}));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-scope=A]").click();
 await dialog.locator("#customerScopePreview").click();
 await expect(dialog).toContainText("武汉硕米电子商务有限公司");
 await expect(dialog).not.toContainText("模拟企业A");
 await expect(dialog).toContainText("202****0142");
 await expect(dialog).not.toContainText("2025550142");
 await expect(dialog.locator("[data-preview-field=email]")).toHaveCount(0);
 await dialog.locator("[data-preview-field=phone]").click();
 await expect(dialog).toContainText("2025550142");
 await dialog.locator("#customerPreviewClose").click();
 await page.evaluate(()=>{const k="shuomi:admin-subaccount-config-demo-v1",v=JSON.parse(localStorage.getItem(k)!);v.accounts[0].enabled=false;localStorage.setItem(k,JSON.stringify(v))});
 await page.reload();
 await page.locator("[data-customer-scope=A]").click();
 await dialog.locator("#customerScopePreview").click();
 await expect(dialog).toContainText("无授权客户记录");
 await expect(dialog).not.toContainText("2025550142");
});
test("customer summaries refresh from the actual cockpit ledger and keep other organizations independent",async({page,context})=>{
 await page.goto(base);
 const summaryKey="shuomi:admin-customer-summary-v1:SM-ENT-000001";
 await expect.poll(()=>page.evaluate(key=>{const e=JSON.parse(localStorage.getItem(key)||"null");return e?JSON.parse(e.payload).wallet:null},summaryKey)).toBe(8161);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers");
  const main=admin.getByRole("row").filter({hasText:"SM-ENT-000001"}),a=admin.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"}),b=admin.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-MEMBER"});
  await expect(main.locator("td").nth(7)).toHaveText("¥8161.00");
  await expect(main.locator("td").nth(8)).toHaveText("¥1839.00");
  await expect(a.locator("td").nth(4)).toHaveText("模拟同事01");
  await expect(a.locator("td").nth(7)).toHaveText("—");
  await expect(b.locator("td").nth(7)).toHaveText("—");
  await page.evaluate(()=>{
   localStorage.setItem("shuomi-showcase-plans-direct-purchases-v1",JSON.stringify([{id:"TEST-TOPUP",at:new Date().toISOString(),type:"账户充值",quantity:100,amountCny:100,detail:"test",balanceAfter:8261,status:"模拟充值成功"}]));
   window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SM-ENT-000001"}));
  });
  await expect(main.locator("td").nth(7)).toHaveText("¥8261.00");
  await page.evaluate(()=>{
   const key="shuomi-showcase-plans-direct-purchases-v1",rows=JSON.parse(localStorage.getItem(key)||"[]");rows[0].balanceAfter=1;localStorage.setItem(key,JSON.stringify(rows));window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SM-ENT-000001"}));
  });
  await expect(main.locator("td").nth(7)).toHaveText("待核对");
  await expect(main.locator("td").nth(8)).toHaveText("¥1839.00");
  await page.evaluate(()=>sessionStorage.setItem("shuomi-showcase-active-identity-v1",JSON.stringify({organizationId:"SIM-ORG-COLLEAGUE-ADMIN",memberId:"SIM-COLLEAGUE-01"})));
  await page.reload();
  await expect(a.locator("td").nth(7)).toHaveText("¥0.00");
  await expect(a.locator("td").nth(6)).toHaveText("0 家");
  await expect(b.locator("td").nth(7)).toHaveText("—");
  await page.evaluate(()=>{localStorage.setItem("shuomi-showcase-plans-direct-purchases-v1-SIM-ORG-COLLEAGUE-ADMIN",JSON.stringify([{id:"ORG-A-TOPUP",at:new Date().toISOString(),type:"账户充值",quantity:200,amountCny:200,detail:"test",balanceAfter:200,status:"模拟充值成功"}]));window.dispatchEvent(new CustomEvent("shuomi-demo-purchases-changed",{detail:"SIM-ORG-COLLEAGUE-ADMIN"}))});
  await expect(a.locator("td").nth(7)).toHaveText("¥200.00");
  await a.getByRole("button",{name:"模拟企业A（运营公司）",exact:true}).click();
  const dialog=admin.locator("#dialog");
  await dialog.getByRole("tab",{name:"钱包与账单",exact:true}).click();
  await expect(dialog).toContainText("ORG-A-TOPUP");
  await expect(dialog).not.toContainText("TEST-TOPUP");
  await dialog.locator("#customerClose").click();
  await expect(b.locator("td").nth(7)).toHaveText("—");

 }finally{await admin.close()}
});
test("customer directory paginates and counts accepted memberships without mistaking invitations for users",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>localStorage.setItem("shuomi-demo-account-suite-SM-ENT-000001-v1",JSON.stringify({members:[{id:"admin",name:"林晨",email:"admin@example.com",role:"管理员",status:"正常"},...Array.from({length:12},(_,i)=>({id:"TEST-"+i,name:"分页用户"+i,email:"u"+i+"@example.test",role:"子账号",status:"正常"})),{id:"INVITE",name:"待接受邀请",email:"invite@example.test",role:"子账号",status:"邀请中"}]})));
 await page.reload();
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"});
 await expect(main.locator("td").nth(5)).toHaveText("16 人");
 await main.getByRole("button",{name:"16 人"}).click();
 await expect(page.locator("#dialog")).toContainText("待接受邀请 1 人");
 await expect(page.locator("#dialog .customer-members-table tbody tr")).toHaveCount(10);
 await page.locator("#dialog").getByRole("button",{name:"下一页",exact:true}).click();
 await expect(page.locator("#dialog .customer-members-table tbody tr")).toHaveCount(7);
 await expect(page.locator("#dialog")).toContainText("邀请中");
 await page.locator("#customerClose").click();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(10);
 await page.getByRole("button",{name:"下一页"}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(6);
 await page.getByRole("button",{name:/多组织用户/}).click();
 await expect(page.locator(".customer-table tbody tr")).toHaveCount(3);
 await expect(page.locator(".customer-table tbody")).toContainText("SIM-COLLEAGUE-01");
});
test("organization shop dialog separates connection and service states, filters, paginates and traces original records",async({page,context})=>{
 await page.goto(base);
 const key="shuomi:admin-customer-summary-v1:SM-ENT-000001";
 await expect.poll(()=>page.evaluate(key=>{const e=JSON.parse(localStorage.getItem(key)||"null");return e?JSON.parse(e.payload).shops?.length:0},key)).toBe(11);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers/companies");
  const row=admin.getByRole("row").filter({hasText:"SM-ENT-000001"}),dialog=admin.locator("#dialog");
  await row.getByRole("button",{name:"11 家",exact:true}).click();
  await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
  await expect(dialog.getByRole("tab",{name:"绑定店铺",exact:true})).toHaveAttribute("aria-selected","true");
  for(const name of ["店铺名称","店铺编号","平台","站点","类型","负责人","连接状态","服务状态","到期时间"])await expect(dialog.getByRole("columnheader",{name,exact:true})).toBeVisible();
  await expect(dialog.locator(".customer-shop-table tbody tr")).toHaveCount(10);
  const filterLayout=()=>dialog.locator(".customer-shop-filters").evaluate(el=>{const boxes=[...el.children].map(x=>x.getBoundingClientRect());return boxes.length===3&&boxes.every(b=>Math.abs(b.top-boxes[0].top)<=1&&b.width>0)&&boxes[2].right<=el.getBoundingClientRect().right+1});
  expect(await filterLayout()).toBeTruthy();
  await admin.setViewportSize({width:390,height:844});
  expect(await filterLayout()).toBeTruthy();
  await admin.setViewportSize({width:1280,height:900});
  const pager=dialog.locator("#dialogFoot #customerShopPagination");
  await expect(pager).toBeInViewport();
  await expect(pager).toContainText("共 11 家");
  await expect(pager.locator(".customer-shop-page-number")).toHaveText("1 / 2");
  await expect(pager.getByRole("button",{name:"上一页",exact:true})).toBeDisabled();
  await pager.getByRole("button",{name:"下一页",exact:true}).click();
  await expect(dialog.locator(".customer-shop-table tbody tr")).toHaveCount(1);
  await expect(pager.locator(".customer-shop-page-number")).toHaveText("2 / 2");
  await expect(pager.getByRole("button",{name:"下一页",exact:true})).toBeDisabled();
  await pager.getByRole("button",{name:"上一页",exact:true}).click();
  await expect(dialog.locator(".customer-shop-table tbody tr")).toHaveCount(10);
  await expect(pager.locator(".customer-shop-page-number")).toHaveText("1 / 2");
  await dialog.getByRole("button",{name:/连接异常/}).click();
  const errors=dialog.locator(".customer-shop-table tbody tr");
  await expect(errors).toHaveCount(2);
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(0)).toHaveText("管理员演示店铺04");
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(1)).toHaveText("SIM-ADMIN-04");
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(6)).toHaveText("连接异常");
  await expect(errors.filter({hasText:"SIM-ADMIN-04"}).locator("td").nth(5)).toHaveText("林晨");
  await dialog.getByRole("button",{name:/全部店铺/}).click();
  await dialog.getByRole("searchbox",{name:"搜索店铺"}).fill("SIM-ADMIN-EXPIRED-01");
  await dialog.getByRole("button",{name:"确定",exact:true}).click();
  await expect(errors).toHaveCount(1);
  await expect(errors.first().locator("td").nth(7)).toHaveText("已到期");
  await expect(errors.first().locator("td").nth(8)).toHaveText("2026-10-31");
  await expect(errors.first().getByRole("button",{name:"查看",exact:true})).toHaveCount(0);
  await expect(dialog).toContainText("SIM-ADMIN-EXPIRED-01");
  await expect(dialog).not.toContainText("DEMO_ONLY_");
  await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
  await dialog.getByRole("tab",{name:"绑定店铺",exact:true}).click();
  await expect(dialog.locator("#customerBack")).toHaveCount(0);
  await expect(dialog.getByRole("searchbox",{name:"搜索店铺"})).toHaveValue("SIM-ADMIN-EXPIRED-01");
  expect(await dialog.locator(".customer-shop-table").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 }finally{await admin.close()}
});
test("organization store table restores names and independent statuses from scoped operations snapshot",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>{
  const storeSummary={id:"TEST-STORE",name:"验收独立店铺",platform:"SHEIN",region:"美国站",type:"全托管",ownerMemberId:"admin",connection:"连接异常",service:"已到期",expiresAt:"2026-10-31T00:00:00.000Z",status:"连接异常"};
  localStorage.removeItem("shuomi:admin-customer-summary-v1:SM-ENT-000001");
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",JSON.stringify({updatedAt:new Date().toISOString(),payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows:[{id:"shops:TEST-STORE",section:"shops",name:"店铺 TEST-STORE",fields:["SHEIN","已绑定","连接异常"],status:"连接异常",description:"演示",storeSummary}]})}));
 });
 await page.reload();
 await page.getByRole("row").filter({hasText:"SM-ENT-000001"}).getByRole("button",{name:"1 家",exact:true}).click();
 const dialog=page.locator("#dialog"),row=dialog.locator(".customer-shop-table tbody tr");
 await expect(row.locator("td").nth(0)).toHaveText("验收独立店铺");
 await expect(row.locator("td").nth(1)).toHaveText("TEST-STORE");
 await expect(row.locator("td").nth(3)).toHaveText("美国站");
 await expect(row.locator("td").nth(5)).toHaveText("林晨");
 await expect(row.locator("td").nth(6)).toHaveText("连接异常");
 await expect(row.locator("td").nth(7)).toHaveText("已到期");
 await expect(row.locator("td").nth(8)).toHaveText("2026-10-31");
 await expect(dialog.getByRole("button",{name:/服务到期/})).toContainText("1");
 await dialog.getByRole("searchbox",{name:"搜索店铺"}).fill("验收独立店铺");
 await dialog.getByRole("button",{name:"确定",exact:true}).click();
 await expect(row).toHaveCount(1);
});
test("organization referral tab uses member-scoped source records and read-only pagination",async({page,context})=>{
 await page.goto(base);
 const key="shuomi:admin-referral-summary-v1:SM-ENT-000001";
 await expect.poll(()=>page.evaluate(key=>{const e=JSON.parse(localStorage.getItem(key)||"null");return e?JSON.parse(e.payload).members?.length:0},key)).toBe(4);
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#customers/companies");
  const dialog=admin.locator("#dialog");
  await admin.locator("[data-customer-org=SM-ENT-000001]").click();
  await dialog.getByRole("tab",{name:"推广与收益",exact:true}).click();
  await expect(dialog.locator(".customer-overview-grid")).toContainText("累计收益");
  await expect(dialog.getByRole("columnheader",{name:"推广人",exact:true})).toBeVisible();
  await expect(dialog.locator("#customerReferralPagination")).toBeInViewport();
  await expect(dialog.locator(".customer-referral-table tbody tr")).toHaveCount(10);
  await dialog.locator("#customerReferralPagination").getByRole("button",{name:"下一页"}).click();
  await expect(dialog.locator("#customerReferralPagination .customer-shop-page-number")).toContainText("2 /");
  await dialog.getByRole("button",{name:"收益明细",exact:true}).click();
  await expect(dialog.getByRole("columnheader",{name:"收益金额",exact:true})).toBeVisible();
  for(const viewport of [{width:1600,height:900},{width:1280,height:720}]){
   await admin.setViewportSize(viewport);
   const body=dialog.locator("#dialogBody"),footer=dialog.locator("#dialogFoot");
   const last=dialog.locator(".customer-referral-table tbody tr").last();
   await expect(footer).toBeInViewport();
   await expect(dialog.locator("#referralExtra")).toHaveCSS("min-width","168px");
   await expect(dialog.locator('[data-detail-search="referral"] input, [data-detail-search="referral"] select').first()).toHaveAttribute("id","referralSearch");
   expect((await dialog.boundingBox())!.width).toBeGreaterThan(viewport.width-150);
   await body.evaluate(el=>{el.scrollTop=el.scrollHeight});
   await expect(last).toBeInViewport();
   const rects=await last.evaluate(el=>{const row=el.getBoundingClientRect(),body=document.querySelector("#dialogBody")!.getBoundingClientRect(),foot=document.querySelector("#dialogFoot")!.getBoundingClientRect();return {top:row.top,bottom:row.bottom,bodyTop:body.top,bodyBottom:body.bottom,footerTop:foot.top}});
   expect(rects.top).toBeGreaterThanOrEqual(rects.bodyTop-1);
   expect(rects.bottom).toBeLessThanOrEqual(Math.min(rects.bodyBottom,rects.footerTop)+1);
   await expect(footer).toBeInViewport();
   await body.evaluate(el=>{el.scrollTop=0});
  }
  await dialog.getByRole("button",{name:"提现记录",exact:true}).click();
  await expect(dialog.getByRole("columnheader",{name:"提现方式",exact:true})).toBeVisible();
  await expect(dialog.getByRole("button",{name:/申请提现|去审核/})).toHaveCount(0);
  await dialog.locator("#customerClose").click();
  await admin.locator("[data-customer-org=SIM-ORG-PERSONAL-02]").click();
  await dialog.getByRole("tab",{name:"推广与收益",exact:true}).click();
  await expect(dialog).toContainText("暂无完整的本组织推广快照");
  await expect(dialog.locator(".customer-referral-table")).toHaveCount(0);
  await dialog.locator("#customerClose").click();
  await admin.evaluate(()=>{const key="shuomi:admin-referral-summary-v1:SIM-ORG-PERSONAL-02",source=localStorage.getItem("shuomi:admin-referral-summary-v1:SM-ENT-000001");if(source)localStorage.setItem(key,source)});
  await admin.locator("[data-customer-org=SIM-ORG-PERSONAL-02]").click();
  await dialog.getByRole("tab",{name:"推广与收益",exact:true}).click();
  await expect(dialog).toContainText("暂无完整的本组织推广快照");
  await expect(dialog.locator(".customer-referral-table")).toHaveCount(0);
 }finally{await admin.close()}
});
test("primary referral can read the original local demo source without a client tab",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>localStorage.removeItem("shuomi:admin-referral-summary-v1:SM-ENT-000001"));
 const exported=await page.evaluate(async()=>{const path="/shuomi/assets/admin-read-model.js";const m=await import(path);return [typeof m.readPrimaryReferralProjection,typeof m.inspectWallet]});
 expect(exported).toEqual(["function","function"]);
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 const dialog=page.locator("#dialog");
 await dialog.getByRole("tab",{name:"推广与收益",exact:true}).click();
 await expect(dialog.getByRole("columnheader",{name:"推广人",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-referral-table tbody tr")).toHaveCount(10);
 await dialog.getByRole("button",{name:"收益明细",exact:true}).click();
 await expect(dialog.getByRole("columnheader",{name:"佣金比例",exact:true})).toBeVisible();
 await dialog.locator("#referralExtra").selectOption("SIM-COLLEAGUE-01");
 await dialog.locator("#referralFind").click();
 await expect(dialog.locator(".customer-referral-table tbody tr")).toHaveCount(6);
 await expect(dialog.locator(".customer-referral-table tbody")).not.toContainText("林晨");
});
test("organization overview avoids duplicated member tables and reuses scoped finance, resource and shop details",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>{
  const at=new Date().toISOString(),wrap=(rows:unknown[])=>JSON.stringify({updatedAt:at,payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})});
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",wrap([
   {id:"cost:wallet-reconcile",section:"cost",name:"演示钱包对账",fields:["模拟钱包","累计至当前快照","¥336.00"],status:"对账一致",at,description:"演示"},
   {id:"cost:gross-purchases",section:"cost",name:"模拟购买支出",fields:["资源购买","累计至当前快照","¥168.00"],status:"仅模拟",at,description:"演示"},
   {id:"topup:TEST-TOPUP",section:"topup",name:"充值 TEST-TOPUP",fields:["模拟钱包","¥100.00","模拟已到账"],status:"模拟已到账",at,description:"演示"},
   {id:"consumption:TEST-SPENT",section:"consumption",name:"购买 TEST-SPENT",fields:["店铺服务","一次购买","¥168.00"],status:"模拟扣款",at,description:"演示"},
   {id:"enterpriseResources:ai",section:"enterpriseResources",name:"AI积分",fields:["企业资源 · 积分","总量 100 / 分配 20","可分配 79"],status:"当前额度",at,description:"已消耗 1 积分"},
   {id:"metering:TEST-AI",section:"metering",name:"AI积分 TEST-AI",fields:["AI积分","积分","-1"],status:"已计量",at,description:"演示"},
   {id:"resourceChanges:TEST-ALLOC",section:"resourceChanges",name:"资源变动 TEST-ALLOC",fields:["AI积分","分配","-20 积分"],status:"已记录",at,description:"",actorId:"admin",targetName:"模拟同事01"}
  ]));
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",wrap([{id:"shops:TEST-STORE",section:"shops",name:"店铺 TEST-STORE",fields:["SHEIN","已绑定","服务有效"],status:"服务有效",description:"演示"}]));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await expect(dialog.locator(".customer-org-overview")).toBeVisible();
 await expect(dialog.locator(".customer-overview-grid>*")).toHaveCount(4);
 await expect(dialog.locator(".customer-relation-table")).toHaveCount(0);
 await expect(dialog.locator("#customerResources")).toHaveCount(0);
 await expect(dialog.locator("[data-overview-action=wallet]")).toContainText("¥336.00");
 await expect(dialog.getByRole("tab")).toHaveCount(6);
 await expect(dialog.getByRole("button",{name:"查看详情",exact:true})).toHaveCount(0);
 await dialog.locator("[data-overview-action=wallet]").click();
 await expect(dialog.getByRole("tab",{name:"钱包与账单",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog.getByRole("columnheader",{name:"交易金额",exact:true})).toBeVisible();
 await expect(dialog.getByRole("columnheader",{name:"交易时间（北京时间）",exact:true})).toBeVisible();
 await expect(dialog.getByRole("row").filter({hasText:"TEST-TOPUP"}).locator("td").nth(3)).toHaveText("+¥100.00");
 await expect(dialog.getByRole("row").filter({hasText:"TEST-SPENT"}).locator("td").nth(3)).toHaveText("-¥168.00");
 await expect(dialog).toContainText("TEST-TOPUP");
 await expect(dialog).toContainText("TEST-SPENT");
 await dialog.getByRole("button",{name:"充值记录",exact:true}).click();
 await expect(dialog).not.toContainText("TEST-SPENT");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=spent]").click();
 await expect(dialog).toContainText("TEST-SPENT");
 await expect(dialog).not.toContainText("TEST-TOPUP");
 await expect(dialog.locator("[data-overview-record]")).toHaveCount(0);
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-resource=ai]").click();
 await expect(dialog.getByRole("tab",{name:"资源与权益",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog).toContainText("79 积分");
 await expect(dialog.getByRole("columnheader",{name:"已使用",exact:true})).toBeVisible();
 await expect(dialog.locator(".customer-resource-table tbody tr")).toHaveCount(1);
 await expect(dialog.locator(".customer-resource-table tbody tr").first().locator("td").nth(3)).toHaveText("1 积分");
 await expect(dialog).toContainText("TEST-AI");
 await expect(dialog.getByRole("columnheader",{name:"变动类型",exact:true})).toBeVisible();
 await expect(dialog.getByRole("row").filter({hasText:"TEST-ALLOC"})).toContainText("模拟同事01");
 await dialog.locator("#resourceExtra").selectOption("分配");
 await dialog.locator("#resourceFind").click();
 await expect(dialog.locator(".customer-movement-table tbody tr")).toHaveCount(1);
 await expect(dialog.locator(".customer-movement-table tbody tr")).toContainText("TEST-ALLOC");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=members]").click();
 await expect(dialog.getByRole("tab",{name:"组织成员",exact:true})).toHaveAttribute("aria-selected","true");
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await dialog.locator("[data-overview-action=shops]").click();
 await expect(dialog.getByRole("tab",{name:"绑定店铺",exact:true})).toHaveAttribute("aria-selected","true");
 await expect(dialog).toContainText("TEST-STORE");
 await expect(dialog.locator("#customerBack")).toHaveCount(0);
 await expect(dialog.getByRole("heading",{name:"组织详情",exact:true})).toBeVisible();
 await dialog.getByRole("tab",{name:"组织概况",exact:true}).click();
 await expect(dialog.locator(".customer-org-overview")).toBeVisible();
 await dialog.locator("#customerClose").click();
 await page.locator("[data-customer-org=SIM-ORG-COLLEAGUE-ADMIN]").click();
 await expect(dialog.locator("[data-overview-action=wallet]")).toHaveCount(0);
 await expect(dialog.locator("[data-overview-resource]")).toHaveCount(0);
 await expect(dialog).not.toContainText("¥336.00");
 await expect(dialog).not.toContainText("79 积分");
});
test("customer tables use only organization-scoped wallet and shop snapshots",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await expect(page.getByRole("columnheader",{name:"钱包余额"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"累计消费"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"当前套餐"})).toHaveCount(0);
 const main=page.getByRole("row").filter({hasText:"SM-ENT-000001"});
 const other=page.getByRole("row").filter({hasText:"SIM-ORG-COLLEAGUE-ADMIN"});
 await expect(main.locator("td").nth(7)).toHaveText("—");
 await expect(page.getByRole("columnheader",{name:"组织状态",exact:true})).toHaveCount(0);
 await expect(page.getByRole("columnheader",{name:"创建时间",exact:true})).toHaveCount(0);
 await page.evaluate(()=>{
  const at=new Date().toISOString(),wrap=(rows:unknown[])=>JSON.stringify({updatedAt:at,payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})});
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",wrap([
   {id:"cost:wallet-reconcile",section:"cost",name:"演示钱包对账",fields:["模拟钱包","累计至当前快照","¥336.00"],status:"对账一致",at,description:"演示"},
   {id:"cost:gross-purchases",section:"cost",name:"模拟购买支出",fields:["资源购买","累计至当前快照","¥168.00"],status:"仅模拟",at,description:"演示"}
  ]));
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",wrap([{id:"shops:TEST-STORE",section:"shops",name:"店铺 TEST-STORE",fields:["SHEIN","已绑定","服务有效"],status:"服务有效",description:"演示"}]));
 });
 await page.reload();
 await expect(main.locator("td").nth(7)).toHaveText("¥336.00");
 await expect(main.locator("td").nth(8)).toHaveText("¥168.00");
 await expect(other.locator("td").nth(6)).toHaveText("—");
 await expect(other.locator("td").nth(7)).toHaveText("—");
 await expect(other.locator("td").nth(8)).toHaveText("—");
 await main.getByRole("button",{name:"1 家"}).click();
 await expect(page.locator("#dialog")).toContainText("TEST-STORE");
 await page.locator("#customerClose").click();
 await page.locator("#customerCertFilter").selectOption("verified");
 await page.locator("#customerFind").click();
 await expect(other).toHaveCount(0);
 await expect(main).toBeVisible();
 await page.getByRole("tab",{name:"用户列表"}).click();
 await expect(page.getByRole("columnheader",{name:"实名认证"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"钱包余额"})).toHaveCount(0);
 await expect(page.getByRole("row").filter({hasText:"SM-USER-000001"})).toContainText("2026-11-21");
 await expect(page.locator(".customer-metrics")).toContainText("全部用户");
 await expect(page.locator(".customer-metrics")).not.toContainText("全部组织");
});
test("subaccounts inherit roles; warehouse assignment is maintained from warehouse management",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 await page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"}).getByRole("button",{name:"分配人员",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("暂无可分配人员");
 await expect(page.locator("#whStaffSave")).toHaveCount(0);
 await page.locator("#whStaffGoAccounts").click();
 await expect(page).toHaveURL(/#system\/admins$/);
 await expect(page.locator("#dialog")).not.toBeVisible();
 await expect(page.locator("#subAdd")).toBeVisible();
 await page.locator("#subAdd").click();
 const dialog=page.locator("#dialog");
 await expect(dialog.getByRole("heading",{name:"创建子账号"})).toBeVisible();
 await expect(dialog.locator("#subTree")).toHaveCount(0);
 await expect(dialog.locator("#subScope")).toHaveCount(0);
 await expect(dialog.locator("#subExecutor")).toHaveCount(0);
 await dialog.locator("#subName").fill("验收仓库人员");
 await dialog.locator("#subLogin").fill("warehouse-test");
 await dialog.locator("#subRole").selectOption("warehouse");
 await dialog.locator("#subSave").click();
 await expect(dialog).not.toBeVisible();
 const first=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(first.schema).toBe(2);
 expect(first.accounts[0]).not.toHaveProperty("permissions");
 expect(first.accounts[0]).not.toHaveProperty("warehouses");
 expect(first.warehouseAssignments).toEqual([]);
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 const warehouse=page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"});
 await warehouse.getByRole("button",{name:"分配人员",exact:true}).click();
 await dialog.getByRole("checkbox",{name:"验收仓库人员"}).check();
 await dialog.locator("#whStaffSave").click();
 await expect(warehouse).toContainText("验收仓库人员");
 const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(saved.warehouseAssignments).toEqual([{accountId:first.accounts[0].id,warehouseId:"DEMO-SHUOMI-WH-YIWU"}]);
 await page.goto("/shuomi/admin/#system/admins");
 const account=page.getByRole("row").filter({hasText:"warehouse-test"});
 await account.getByRole("button",{name:"编辑",exact:true}).click();
 await dialog.locator("#subName").fill("验收仓库人员更新");
 await dialog.locator("#subSave").click();
 await expect(account).toContainText("验收仓库人员更新");
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).warehouseAssignments,key)).toEqual(saved.warehouseAssignments);
});
test("demo staff generation preserves existing configuration and is idempotent",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.goto("/shuomi/admin/#system/admins");
 await page.locator("#subAdd").click();
 await page.locator("#subName").fill("保留原有人员");
 await page.locator("#subLogin").fill("existing-user");
 await page.locator("#subRole").selectOption("warehouse");
 await page.locator("#subSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 for(let i=0;i<2;i++){
  await page.locator("#subSeed").click();
  await page.locator("#seedSubConfirm").click();
  await expect(page.locator("#dialog")).not.toBeVisible();
 }
 const after=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(after.roles).toEqual(before.roles);
 expect(after.accounts).toHaveLength(8);
 expect(after.accounts[0]).toEqual(before.accounts[0]);
 expect(after.warehouseAssignments).toHaveLength(4);
 expect(after.accounts.find((a:{id:string})=>a.id==="demo-staff-v1:disabled").enabled).toBe(false);
 expect(after.warehouseAssignments.some((a:{accountId:string})=>a.accountId==="demo-staff-v1:unassigned")).toBe(false);
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 const warehouse=page.getByRole("row").filter({hasText:"DEMO-SHUOMI-WH-YIWU"});
 await expect(warehouse).toContainText("演示·义乌操作员");
 await expect(warehouse).not.toContainText("演示·自有仓操作员");
 await warehouse.getByRole("button",{name:"分配人员",exact:true}).click();
 await expect(page.locator("#dialog").getByRole("checkbox",{name:"演示·义乌操作员",exact:true})).toBeChecked();
 await expect(page.locator("#dialog").getByRole("checkbox",{name:"演示·自有仓操作员",exact:true})).not.toBeChecked();
});
test("legacy account override migrates without privilege expansion or losing warehouse assignment",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({roles:[{id:"warehouse",name:"仓库操作员",permissions:["warehouse.orders.read","warehouse.ship","warehouse.tracking"]}],accounts:[{id:"old",name:"旧账号",login:"old-user",role:"warehouse",enabled:true,permissions:["warehouse.orders.read"],warehouses:["DEMO-SHUOMI-WH-YIWU"]}]}))},key);
 await page.goto("/shuomi/admin/#system/admins");
 await page.getByRole("row").filter({hasText:"old-user"}).getByRole("button",{name:"编辑",exact:true}).click();
 await page.locator("#subSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const v=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
 expect(v.schema).toBe(2);
 expect(v.roles.find((r:{id:string})=>r.id===v.accounts[0].role).permissions).toEqual(["warehouse.orders.read"]);
 expect(v.warehouseAssignments).toEqual([{accountId:"old",warehouseId:"DEMO-SHUOMI-WH-YIWU"}]);
 expect(v.accounts[0]).not.toHaveProperty("permissions");
});

test("role deletion is guarded and linked accounts can be inspected",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({schema:2,roles:[{id:"warehouse",name:"仓库操作员",permissions:["warehouse.stock.read"]},{id:"unused",name:"待删除角色",permissions:[]}],accounts:[{id:"A",name:"验收人员",login:"scope-user",role:"warehouse",enabled:false}],warehouseAssignments:[]}))},key);
 await page.goto("/shuomi/admin/#system/roles");
 const role=page.getByRole("row").filter({hasText:"仓库操作员"});
 await expect(page.getByRole("columnheader",{name:"功能权限",exact:true})).toHaveCount(0);
 await expect(role.getByRole("button",{name:"删除",exact:true})).toBeDisabled();
 await expect(page.getByRole("columnheader",{name:"使用人数",exact:true})).toBeVisible();
 await expect(role.getByRole("button",{name:"查看 仓库操作员 使用人员",exact:true})).toHaveText("1 人");
 await role.getByRole("button",{name:"查看 仓库操作员 使用人员",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("验收人员");
 await expect(page.locator("#dialog")).toContainText("已停用");
 await page.locator("#roleAccountsClose").click();
 const unused=page.getByRole("row").filter({hasText:"待删除角色"});
 await expect(unused.getByText("0 人",{exact:true})).toBeVisible();
 await expect(unused.locator("[data-role-accounts]")).toHaveCount(0);
 await unused.getByRole("button",{name:"删除",exact:true}).click();
 await page.locator("#roleDeleteCancel").click();
 await expect(unused).toHaveCount(1);
 await unused.getByRole("button",{name:"删除",exact:true}).click();
 await page.locator("#roleDeleteConfirm").click();
 await expect(unused).toHaveCount(0);
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).roles.map((r:{id:string})=>r.id),key)).toEqual(["warehouse"]);
});
test("warehouse scope preview excludes other warehouses and revoked or disabled roles",async({page})=>{
 const key="shuomi:admin-subaccount-config-demo-v1";
 await page.addInitScript(k=>{
  if(localStorage.getItem(k))return;
  localStorage.setItem(k,JSON.stringify({schema:2,roles:[{id:"R",name:"仓库操作员",permissions:["warehouse.stock.read","warehouse.orders.read"]}],accounts:[{id:"A",name:"甲仓人员",login:"scope-a",role:"R",enabled:true},{id:"B",name:"未分配人员",login:"scope-b",role:"R",enabled:true}],warehouseAssignments:[{accountId:"A",warehouseId:"DEMO-SHUOMI-WH-YIWU"}]}));
  const make=(warehouseId:string,skuId:string,productName:string)=>({warehouseId,skuId,productId:"P",productName,supplierId:"S",supplierName:"供应商",skuLabel:skuId,position:{valid:true,opening:10,accepted:0,returned:0,outbound:0,adjustments:0,onHand:10,reserved:1,available:9,incoming:0}});
  localStorage.setItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",updatedAt:new Date().toISOString(),payload:JSON.stringify([make("DEMO-SHUOMI-WH-YIWU","SCOPE-A","本仓商品"),make("DEMO-SUP-A-WH","SCOPE-B","他仓商品")])}));
 },key);
 await page.goto("/shuomi/admin/#system/admins");
 const dialog=page.locator("#dialog");
 const row=page.getByRole("row").filter({hasText:"scope-a"});
 await row.getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).toContainText("本仓商品");
 await expect(dialog).not.toContainText("他仓商品");
 await expect(dialog.locator("#scopeWarehouse option")).toHaveCount(2);
 await dialog.locator("#scopeClose").click();
 await page.getByRole("row").filter({hasText:"scope-b"}).getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).toContainText("当前账号未获授权仓库数据");
 await dialog.locator("#scopeClose").click();
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k)!);d.roles[0].permissions=[];localStorage.setItem(k,JSON.stringify(d))},key);
 await row.getByRole("button",{name:"查看工作范围"}).click();
 await expect(dialog).not.toContainText("本仓商品");
 await expect(dialog).toContainText("当前账号未获授权仓库数据");
});

test("wallet statement distinguishes all income sources and never treats external refunds as wallet receipts",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>{
  const at=new Date().toISOString();
  const rows=["referral","preferred","ecology"].map((kind,i)=>({id:"billing:WALLET-CREDIT-DEMO-"+kind+":TEST-"+i,section:"billing",name:"收益转入",fields:["收益转入钱包","¥10.00","已转入钱包"],status:"模拟成功",at,description:"测试凭证",balanceAfter:100+i*10}));
  const external={id:"refund:EXTERNAL-TEST",section:"refund",name:"扫码退款",fields:["扫码退款","¥10.00","已退款"],status:"已退款",at,description:"退回原支付账户"};
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",JSON.stringify({updatedAt:at,payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows:[...rows,external]})}));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await dialog.getByRole("tab",{name:"钱包与账单",exact:true}).click();
 await dialog.getByRole("group",{name:"账单类型"}).getByRole("button",{name:"收益转入",exact:true}).click();
 const rows=dialog.locator(".customer-billing-table tbody tr");
 await expect(rows).toHaveCount(3);
 for(const [kind,label] of [["referral","推广收益转入"],["preferred","供货收益转入"],["ecology","服务收益转入"]]){
  await dialog.getByLabel("收益来源",{exact:true}).selectOption(kind);
  await dialog.locator("#financeFind").click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator("td").nth(1)).toHaveText(label);
 }
 await dialog.getByRole("button",{name:"退款记录",exact:true}).click();
 await expect(rows).toHaveCount(0);
 await expect(dialog).toContainText("扫码退款不计入钱包");
 await expect(dialog).not.toContainText("EXTERNAL-TEST");
});

test("resource operation filter follows selected resource and expired storage uses its original period",async({page})=>{
 await page.goto("/shuomi/admin/#customers/companies");
 await page.evaluate(()=>{
  const at="2025-01-01T00:00:00.000Z",expiresAt="2025-01-31T00:00:00.000Z";
  const rows=[{id:"storage:TEST-EXPIRED",section:"storage",name:"扩容 TEST-EXPIRED",fields:["SM-ENT-000001","GiB","5"],status:"已到期",at,expiresAt,description:"原始扩容记录"}];
  localStorage.setItem("shuomi:admin-commercial-demo-v1:SM-ENT-000001",JSON.stringify({updatedAt:new Date().toISOString(),payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})}));
 });
 await page.reload();
 const dialog=page.locator("#dialog");
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 await dialog.getByRole("tab",{name:"资源与权益",exact:true}).click();
 const group=dialog.getByRole("group",{name:"资源类型"}),select=dialog.locator("#resourceExtra");
 for(const [key,expected] of [["store",["全部变动","购买","分配","收回","开通","续费"]],["ai",["全部变动","购买","分配","收回","使用"]],["data",["全部变动","购买","分配","收回","使用"]],["storage",["全部变动","扩容","分配","收回","占用","释放","到期"]]] as const){
  await group.locator('[data-filter-value="'+key+'"]').click();
  await expect(select.locator("option")).toHaveText([...expected]);
  await expect(select).toHaveValue("all");
 }
 await select.selectOption("到期");
 await dialog.locator("#resourceFind").click();
 const rows=dialog.locator(".customer-movement-table tbody tr");
 await expect(rows).toHaveCount(1);
 await expect(rows.first()).toContainText("TEST-EXPIRED:expiry");
 await expect(rows.first()).toContainText("-5 GiB");
 await expect(rows.first()).toContainText("2025-01-31");
 await group.locator('[data-filter-value="ai"]').click();
 await expect(select).toHaveValue("all");
 await expect(select.locator('option[value="到期"]')).toHaveCount(0);
 await expect(rows).toHaveCount(0);
});

test("organization resource filters are aligned on desktop and search precedes operation selector",async({page})=>{
 await page.setViewportSize({width:1280,height:720});
 await page.goto("/shuomi/admin/#customers/companies");
 await page.locator("[data-customer-org=SM-ENT-000001]").click();
 const dialog=page.locator("#dialog");
 await dialog.getByRole("tab",{name:"资源与权益",exact:true}).click();
 const toolbar=dialog.locator('[data-detail-search="resource"]');
 await expect(toolbar.locator("input,select,button").first()).toHaveAttribute("id","resourceSearch");
 await expect(toolbar.locator("input,select,button").nth(1)).toHaveAttribute("id","resourceExtra");
 const bounds=await toolbar.evaluate(el=>Array.from(el.children).map(x=>{const r=x.getBoundingClientRect();return {top:r.top,height:r.height,left:r.left,right:r.right,width:r.width}}));
 expect(bounds[1].width).toBeGreaterThanOrEqual(168);
 expect(bounds[0].right).toBeLessThan(bounds[1].left);
 for(const b of bounds.filter((_,i)=>i!==3))expect(Math.abs(b.top-bounds[0].top)).toBeLessThan(2);
 await expect(toolbar.locator("#resourceExtra")).toHaveValue("all");
 await page.setViewportSize({width:390,height:844});
 await expect(toolbar.locator("#resourceSearch")).toBeVisible();
 await expect(toolbar.locator("#resourceFind")).toBeVisible();
 expect(await toolbar.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
});


test("official resources expose all tabs and preserve actual published version content",async({page})=>{
 await page.goto("/shuomi/admin/#workbench/knowledge");
 const tabs=page.locator(".resource-tabs");
 await expect(tabs.getByRole("tab")).toHaveCount(3);
 for(const name of ["官方知识库","官方技能库","项目模板"]){const tab=tabs.getByRole("tab",{name,exact:true});await expect(tab).toBeVisible();await tab.click();const actionRow=page.locator(".resource-actions").first();if(await actionRow.count()){await expect(actionRow.locator("button")).toHaveText(["查看","编辑","版本记录",/发布|下架/]);await expect.poll(()=>actionRow.locator("button").evaluateAll(els=>{const rects=els.map(el=>el.getBoundingClientRect());return rects.length===4&&rects.every((r,i)=>Math.abs(r.height-30)<1&&Math.abs(r.y-rects[0].y)<1&&(i===0||Math.abs(r.left-rects[i-1].right-6)<1));})).toBe(true);}}
 await tabs.getByRole("tab",{name:"项目模板",exact:true}).click();
 await page.locator("#add").click();
 await page.locator("#nameInput").fill("官方模板版本验收");
 await page.locator("#field0").fill("选品");
 await page.locator("#field1").fill("验收资源");
 for(const [i,value] of ["完成选品分析","1. 调研市场\n2. 整理候选商品","验收知识库","核对实际输出"].entries())await page.locator("#resourcePart"+i).fill(value);
 await page.locator("#dialog").getByRole("button",{name:"保存",exact:true}).click();
 const row=page.locator("#tablearea tr").filter({hasText:"官方模板版本验收"});
 await row.getByRole("button",{name:"发布",exact:true}).click();await page.locator("#confirm").click();
 await expect(row).toContainText("已发布");
 await row.getByRole("button",{name:"编辑",exact:true}).click();
 await page.locator("#resourcePart1").fill("1. 调研市场\n2. 整理候选商品\n3. 核对利润");
 await page.locator("#dialog").getByRole("button",{name:"保存",exact:true}).click();
 await expect(row).toContainText("旧版已发布");
 await expect(row.getByRole("button",{name:"下架旧版",exact:true})).toBeVisible();
 await expect.poll(()=>row.locator(".resource-actions button").evaluateAll(els=>{const rects=els.map(el=>el.getBoundingClientRect());return rects.length===5&&rects.every((r,i)=>Math.abs(r.height-30)<1&&Math.abs(r.y-rects[0].y)<1&&(i===0||Math.abs(r.left-rects[i-1].right-6)<1));})).toBe(true);
 const prior=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi-admin-public-catalog-v1")!).entries.find((e:{current:{name:string}})=>e.current?.name==="官方模板版本验收"));
 expect(prior.current.version).toBe(1);expect(prior.current.description).not.toContain("核对利润");
 await row.getByRole("button",{name:"发布",exact:true}).click();await page.locator("#confirm").click();await expect(row).toContainText("已发布");
 await row.getByRole("button",{name:"版本记录",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("V1 · 官方模板版本验收");await expect(page.locator("#dialog")).toContainText("V2 · 官方模板版本验收");
 await page.locator("#dialog").getByRole("button",{name:"查看",exact:true}).last().click();await expect(page.locator("#dialog")).not.toContainText("核对利润");
});

test("obsolete official guide admin link returns to core resources",async({page})=>{await page.goto("/shuomi/admin/#workbench/guides");await expect(page.locator(".resource-tabs").getByRole("tab")).toHaveCount(3);await expect(page).toHaveURL(/#workbench\/knowledge$/);});

test("historical demo verification gallery switches images, zooms and returns to details without enabling approval",async({page})=>{
 await page.goto("/shuomi/admin/#customers/verify");
 const row=page.locator("#tablearea tr").filter({hasText:"DEMO-VERIFY-ORG-A-01"});
 await row.getByRole("button",{name:"查看",exact:true}).click();
 const detail=page.locator("#dialog"),thumbnails=detail.locator("[data-material-preview]");
 await detail.getByRole("tab",{name:"提交资料",exact:true}).click();
 await expect(detail.locator("#applicationReviewPanel1")).toBeVisible();
 await expect(thumbnails).toHaveCount(3);
 const thumbnail=thumbnails.nth(1);
 await thumbnail.click();
 const preview=page.getByRole("dialog",{name:"演示材料大图"});
 await expect(preview).toBeVisible();
 await expect(preview).toContainText("非认证凭证");
 await expect(preview).toContainText("2 / 3");
 const main=preview.locator("[data-gallery-main]");
 await expect(main).toHaveAttribute("alt","身份材料正面（演示）");
 await expect.poll(()=>main.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
 await preview.getByRole("button",{name:"下一张",exact:true}).click();
 await expect(preview).toContainText("3 / 3");
 await expect(preview.getByRole("button",{name:"下一张",exact:true})).toBeDisabled();
 await preview.getByRole("button",{name:"切换到企业资质材料（演示）"}).click();
 await expect(main).toHaveAttribute("alt","企业资质材料（演示）");
 await expect(preview.getByRole("button",{name:"上一张",exact:true})).toBeDisabled();
 await preview.getByRole("button",{name:"放大图片",exact:true}).click();
 await expect(preview).toContainText("125%");
 const viewport=preview.locator(".gallery-viewport");
 await viewport.hover();await page.mouse.wheel(0,-120);
 await expect(preview).toContainText("150%");
 const rect=await viewport.boundingBox();
 if(!rect)throw Error("missing image viewport");
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+30,rect.y+rect.height/2+20);await page.mouse.up();
 await expect(main).toHaveCSS("transform","matrix(1.5, 0, 0, 1.5, 30, 20)");
 await page.keyboard.press("ArrowRight");
 await expect(main).toHaveAttribute("alt","身份材料正面（演示）");
 await expect(preview).toContainText("100%");
 await page.keyboard.press("Escape");
 await expect(preview).toHaveCount(0);
 await expect(detail).toBeVisible();
 await expect(thumbnail).toBeFocused();
 await expect(detail.locator("#approve")).toHaveCount(0);
});

test("AI runtime monitoring reuses scoped metering and hides private chat content",async({page})=>{
 await page.goto("/shuomi/admin/#workbench/chatRuns");
 const main=page.locator("#main");
 await expect(main.getByRole("heading",{name:"AI运行监控",exact:true})).toBeVisible();
 await expect(main).toContainText("尚无指定客户端快照");
 await page.evaluate(()=>{
  const rows=[
   {id:"calls:meter-1",section:"calls",name:"计量 meter-1",fields:["2026-12-11T10:00:00Z","未记录","81"],status:"已计量（演示）",description:"来源：计量回执"},
   {id:"chatRuns:chat-1",section:"chatRuns",name:"PRIVATE_TITLE_DO_NOT_SHOW",fields:["admin","2026-12-11T10:01:00Z","2"],status:"已保存（演示）",description:"PRIVATE_BODY_DO_NOT_SHOW"},
   {id:"recovery:task:task-1",section:"recovery",name:"任务异常 task-1",fields:["执行或来源核对","任务中心","原会话处理"],status:"需处理",description:"来源待核对"},
  ];
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",JSON.stringify({updatedAt:"2026-12-11T10:02:00Z",sessionId:"runtime-test",payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})}));
 });
 await page.reload();
 await expect(main).not.toContainText("PRIVATE_TITLE_DO_NOT_SHOW");
 await expect(main).not.toContainText("PRIVATE_BODY_DO_NOT_SHOW");
 await main.locator("[data-ai-meta]").click();
 const dialog=page.getByRole("dialog");
 await expect(dialog).toContainText("会话元数据");
 await expect(dialog).not.toContainText("PRIVATE_BODY_DO_NOT_SHOW");
 await dialog.getByRole("button",{name:"关闭",exact:true}).click();
 await main.getByRole("tab",{name:"调用与积分"}).click();
 await expect(main.locator(".ai-runtime-table")).toContainText("81");
 await expect(main.locator(".ai-runtime-table")).toContainText("未记录");
 await expect(main).toContainText("任务异常 task-1");
 await main.getByRole("tab",{name:"成本监控"}).click();
 await expect(main).toContainText("不能由演示积分推算");
 await expect(main).not.toContainText("¥0");
 await main.getByRole("button",{name:"任务监控",exact:true}).click();
 await expect(page).toHaveURL(/#workbench\/tasks$/);
});

test("execution monitoring distinguishes business waiting from failures and paginates source rows",async({page})=>{
 await page.goto("/shuomi/admin/#workbench/projects");
 await page.evaluate(()=>{
  const rows=Array.from({length:12},(_,i)=>({id:"projects:MON-"+i,section:"projects",name:"监控验收项目 "+i,status:i===0?"待确认":i===1?"异常":"进行中",fields:["指定演示企业","1/3 项","33%"],description:i===1?"执行失败来源说明":"监控验收",locatable:false}));
  rows.push({id:"tasks:MON-T",section:"tasks",name:"监控任务",status:"待我确认",fields:["MON-0","项目","0%"],description:"用户确认",locatable:false},{id:"scheduledTasks:MON-S",section:"scheduledTasks",name:"监控定时任务",status:"已暂停",fields:["MON-0","每天","—"],description:"暂停",locatable:false},{id:"reports:MON-R",section:"reports",name:"监控报告",status:"已生成",fields:["分析报告","MON-0","—"],description:"已生成",locatable:false});
  localStorage.setItem("shuomi:admin-operations-demo-v1:SM-ENT-000001",JSON.stringify({updatedAt:new Date().toISOString(),payload:JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows})}));
 });
 await page.reload();
 const cards=page.locator("[data-execution-card]");
 await expect(cards.locator(".number")).toHaveText(["12","10","1","1"]);
 const org=page.locator("#executionOrg"),user=page.locator("#executionUser");
 await org.locator("summary").click();
 await org.getByRole("searchbox").fill("NOT-FOUND");
 await expect(org.locator(".monitor-filter-options")).toContainText("未找到匹配记录");
 await org.getByRole("searchbox").fill("SM-ENT-000001");
 await org.getByRole("button",{name:/指定演示企业/}).click();
 await expect(org.locator("summary")).toContainText("指定演示企业");
 await user.locator("summary").click();
 await user.getByRole("searchbox").fill("admin");
 await user.getByRole("button",{name:"admin",exact:true}).click();
 await expect(user.locator("summary")).toContainText("admin");
 await page.locator("#reset").click();
 await expect(org.locator("summary")).toContainText("全部组织");
 await expect(page.locator(".monitor-progress-track").first()).toBeVisible();
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(10);
 await page.locator("#executionNext").click();
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(2);
 await cards.filter({hasText:"待用户处理"}).click();
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(1);
 await expect(page.locator("#tablearea tbody tr")).toContainText("待确认");
 await cards.filter({hasText:"执行异常"}).click();
 await expect(page.locator("#tablearea tbody tr")).toContainText("MON-1");
 await expect(page.locator('#tablearea [title="projects:MON-1"]')).toBeVisible();
 await page.locator("#tablearea").getByRole("button",{name:"查看",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("执行失败来源说明");
 await expect(page.locator("#dialog")).toContainText("实际发起人");
 await expect(page.locator("#dialog .monitor-detail-grid")).toBeVisible();
 await expect(page.locator("#dialog")).toContainText("项目任务执行情况");
 await page.locator("#monitorMaximize").click();
 await expect(page.locator("#dialog")).toHaveClass(/monitor-maximized/);
 await page.locator("#monitorMaximize").click();

 await page.locator("#closeDialog").click();
 await page.getByRole("tab",{name:"任务监控",exact:true}).click();
 await expect(cards.locator(".number")).toHaveText(["1","0","1","0"]);
 await page.getByRole("tab",{name:"定时任务",exact:true}).click();
 await expect(cards.locator(".number")).toHaveText(["1","0","1","0"]);
 await page.getByRole("tab",{name:"报告生成",exact:true}).click();
 await expect(cards.locator(".number")).toHaveText(["1","0","1","0"]);
});

test("platform cockpit groups actionable counts and navigates to scoped source pages",async({page})=>{
 await page.goto("/shuomi/admin/");
 await expect(page.getByRole("heading",{name:"平台驾驶舱",exact:true})).toBeVisible();
 await expect(page.locator(".dashboard-metrics .metric")).toHaveCount(8);
 await expect(page.getByRole("heading",{name:"异常与风险预警"})).toBeVisible();
 await expect(page.locator(".dashboard-trend")).toContainText("尚无正式经营账本");
 const support=page.locator('[data-dashboard-section="support"][data-dashboard-filter="待处理"]');
 await expect(support).toContainText("3");
 await support.click();
 await expect(page).toHaveURL(/#customers\/support$/);
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(3);
 await page.goto("/shuomi/admin/");
 await page.locator('[data-dashboard-section="verify"][data-dashboard-filter="待审核"]').click();
 await expect(page).toHaveURL(/#customers\/verify$/);
 await expect(page.locator("[data-verify-status].customer-selected")).toContainText("待审核");
});

test("supplier hub joins explicit organization identities without merging unrelated supplier configurations",async({page})=>{
 await page.goto("/shuomi/admin/");
 await page.evaluate(()=>{
  const org="SM-ENT-000001",member="admin",prefix="shuomi:admin-review-demo-v1:";
  const source={schema:1,organizationId:org,memberId:member,status:"已通过",createdAt:"2026-12-12T01:00:00Z",updatedAt:"2026-12-12T02:00:00Z"};
  localStorage.setItem(prefix+"selection:SUPPLIER-HUB-GOODS",JSON.stringify({...source,id:"SUPPLIER-HUB-GOODS",section:"selectionReview",productCount:1,skuCount:1}));
  localStorage.setItem(prefix+"providerReview:SUPPLIER-HUB-ECO",JSON.stringify({...source,id:"SUPPLIER-HUB-ECO",section:"providerReview"}));
 });
 await page.reload();
 await page.getByRole("button",{name:"供应商管理",exact:true}).click();
 await expect(page).toHaveURL(/#supply\/supplierDirectoryView$/);
 const row=page.locator("#main tbody tr").filter({hasText:"SM-ENT-000001"});
 await expect(row).toHaveCount(1);
 await expect(row.locator(".supplier-type-tag")).toHaveText(["商品供应","生态服务"]);
 await expect(page.locator("[data-supplier-type]").locator(".muted").first()).toHaveText("供应商总数");
 await expect(page.locator('[data-supplier-type="both"]')).toHaveCount(0);
 await expect(row).toContainText("商品审核通过");
 await expect(row).toContainText("入驻审核通过");
 await row.getByRole("button",{name:"查看",exact:true}).click();
 await page.getByRole("tab",{name:"合作管理",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("商品供应合作");
 await expect(page.locator("#dialog")).toContainText("生态服务合作");
 await expect(page.locator("#dialog")).toContainText("SUPPLIER-HUB-GOODS");
 await expect(page.locator("#dialog")).toContainText("SUPPLIER-HUB-ECO");
 await page.locator("#cancel").click();
 await page.locator('[data-supplier-type="ecology"]').click();
 await expect(page.locator("#main tbody tr")).toHaveCount(1);
 await page.locator('[data-supplier-type="goods"]').click();
 await expect(row).toHaveCount(1);
 await page.locator("#supplierHubStatus").selectOption("待核实");
 await page.locator("#supplierHubFind").click();
 await expect(row).toHaveCount(1);
 await page.locator("#supplierHubReset").click();
 await page.getByRole("button",{name:"入驻审核",exact:true}).click();
 await expect(page).toHaveURL(/#supply\/supplierAdmission$/);
 const admission=page.locator("#tablearea tr").filter({hasText:"SUPPLIER-HUB-ECO"});
 await expect(admission).toHaveCount(1);
 await expect(page.locator("#tablearea tr").filter({hasText:"SUPPLIER-HUB-GOODS"})).toHaveCount(0);
 await admission.getByRole("button",{name:"查看",exact:true}).click();
 await page.getByRole("tab",{name:"提交资料",exact:true}).click();
 await expect(page.locator("#applicationReviewPanel1")).toContainText("历史申请未保留提交资料");
 await expect(page.locator("#dialog [data-supplier-price]")).toHaveCount(0);
 await page.locator("#cancel").click();
 await expect(page.locator("#nav [data-module=\"supplierHub\"]")).toHaveClass(/active/);
 await expect(page.locator("#nav [data-module=\"supplierHub\"] + .nav-sub button")).toHaveText(["供应商列表","入驻审核"]);
 await page.goto("/shuomi/admin/#supply/supplierCooperation");
 await expect(page).toHaveURL(/#supply\/supplierDirectoryView$/);
 await page.locator("tbody tr").filter({hasText:"SM-ENT-000001"}).getByRole("button",{name:"查看",exact:true}).click();
 await expect(page.locator("#dialog [role=tab]")).toHaveText(["基本资料","合作管理","供应业务","业务订单","结算信息"]);
 await expect(page.locator("#dialog")).toContainText("企业基本信息");
 await expect(page.locator("#dialog")).toContainText("关联记录");
 await expect(page.locator("#dialog [data-supplier-copy]").first()).toBeVisible();
 await page.getByRole("tab",{name:"供应业务",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("仓储与履约关系");
 await expect(page.locator("#dialog")).toContainText("生态服务");
 await page.getByRole("tab",{name:"业务订单",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("商品采购订单");
 await expect(page.locator("#dialog")).toContainText("生态服务订单");
 await page.locator("#supplierMaximize").click();
 await expect(page.locator("#dialog")).toHaveClass(/supplier-maximized/);
 await page.locator("#supplierMaximize").click();
 await expect(page.locator("#dialog")).not.toHaveClass(/supplier-maximized/);
 await page.getByRole("tab",{name:"结算信息",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("结算");
 await page.locator("#cancel").click();
 await page.locator("#main tbody tr").filter({hasText:"织造工厂"}).getByRole("button",{name:"查看",exact:true}).click();
 await page.getByRole("tab",{name:"供应业务",exact:true}).click();
 await expect(page.locator("#supplierDetailContent")).toContainText("仓储与履约关系");
 await expect(page.locator("#supplierDetailContent")).not.toContainText("生态服务");
 await page.getByRole("tab",{name:"业务订单",exact:true}).click();
 await expect(page.locator("#supplierDetailContent")).not.toContainText("生态服务订单");
 await page.locator("#cancel").click();
});

test("supply navigation preserves product, review, catalog and purchase boundaries",async({page})=>{
 await page.goto("/shuomi/admin/#supply/owned");
 await expect(page.getByRole("tab",{name:"硕米自营",exact:true})).toBeVisible();
 await page.getByRole("tab",{name:"硕米优选",exact:true}).click();
 await expect(page).toHaveURL(/#supply\/selected$/);
 await expect(page.locator(".supply-list-table")).toBeVisible();
 await expect(page.locator("#supplyListNext")).toBeDisabled();
 await page.locator("#nav [data-sub='selectionReview']").click();
 await expect(page.getByRole("tab",{name:"商品变更审核",exact:true})).toBeVisible();
 await page.locator("#nav [data-sub='catalogs']").click();
 await expect(page.getByRole("tab",{name:"货盘对接审核",exact:true})).toBeVisible();
 await page.locator("#nav [data-sub='purchase']").click();
 await expect(page.locator("[data-purchase-card]")).toHaveCount(5);
 await page.locator("[data-purchase-card='risk']").click();
 await expect(page.locator("[data-purchase-card='risk']")).toHaveClass(/customer-selected/);
 await expect(page.locator("#purchaseNext")).toBeDisabled();
});

test("purchase detail navigates to the exact store and source order, not an unrelated matching number",async({page})=>{
 await page.goto("/shuomi/admin/");
 await page.evaluate(()=>{
  const now="2026-12-12T01:00:00.000Z",base={purchaseId:"PU-SCOPE",orderId:"ORDER-SCOPE",storeId:"STORE-A",productId:"PRODUCT-A",skuId:"SKU-A",providerId:"PROVIDER-A",applicationId:"APP-A",ruleVersion:"V1",status:"待发货",paidAt:now,blocked:false,quantity:1,customerGoodsCents:1200,supplierGoodsCents:900,deliveryCents:100,totalCents:1300,warehouseKind:"platform",warehouseId:"WH-A",warehouseName:"验收仓库",warehouseRevision:"V1",carrier:"",tracking:"",executorMode:"platform"};
  localStorage.setItem("shuomi:admin-purchase-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",updatedAt:now,payload:JSON.stringify([base])}));
  localStorage.setItem("shuomi:demo-platform-outbound-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,rows:[{...base,warehouse:"验收仓库"},{...base,storeId:"STORE-B",skuId:"UNRELATED-SKU",warehouse:"其他仓库"}]}));
  localStorage.setItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,books:{preferred:{providerId:"PROVIDER-A",kind:"preferred",currency:"CNY",lines:[{id:"L1",orderId:"PU-SCOPE",kind:"settlement",amountCents:900,refundIds:[],at:now},{id:"L2",orderId:"PU-SCOPE",kind:"refund_adjustment",amountCents:-100,refundIds:["REF-A"],at:now},{id:"L3",orderId:"OTHER-PU",kind:"settlement",amountCents:9900,refundIds:[],at:now}],statements:[{id:"ST-SCOPE",lineIds:["L1","L2"]},{id:"ST-OTHER",lineIds:["L3"]}]}}}));
 });
 await page.goto("/shuomi/admin/#supply/purchase");
 await page.locator("[data-purchase-view]").click();
 await expect(page.locator("#dialog")).toContainText("PRODUCT-A");
 await expect(page.locator("#dialog")).toContainText("关联结算明细");
 await expect(page.locator("#dialog")).toContainText("ST-SCOPE");
 await expect(page.locator("#dialog")).not.toContainText("ST-OTHER");
 await page.locator("#puOutbound").click();
 await expect(page.locator("[data-outbound]")).toHaveCount(1);
 await expect(page.locator("#main")).not.toContainText("UNRELATED-SKU");
 await page.locator("#outClearScope").click();
 await expect(page.locator("[data-outbound]")).toHaveCount(2);
 await page.goto("/shuomi/admin/#supply/purchase");
 await page.locator("[data-purchase-view]").click();
 await page.locator("#puAftercare").click();
 await expect(page.locator("#afterClearScope")).toBeVisible();
 await expect(page.locator("#main")).toContainText("当前仅显示采购单 PU-SCOPE");
});


test("independent ecology navigation and product supply preserve existing section routes",async({page})=>{
 await page.goto("/shuomi/admin/#supply/owned");
 await expect(page.locator('#nav [data-module="supply"]')).toHaveAttribute("aria-label","商品供应管理");
 await expect(page.locator('#nav [data-module="supply"] + .nav-sub button')).toHaveText(["商品管理","商品审核","货盘对接","采购管理"]);
 await expect(page.locator('#main [data-tab="suppliers"]')).toHaveCount(0);
 await page.locator('#nav [data-module="ecosystem"]').click();
 await expect(page).toHaveURL(/#ecosystem\/services$/);
 await expect(page.locator('#nav [data-module="ecosystem"] + .nav-sub button')).toHaveText(["服务管理","服务承接管理","订单管理"]);
 await expect(page.locator('#main [data-tab="providers"]')).toHaveCount(0);
 await expect(page.locator('#main [data-tab="ecologyCategories"]')).toBeVisible();
 await page.goto("/shuomi/admin/#ecosystem/providers");
 await expect(page).toHaveURL(/#ecosystem\/services$/);
 await expect(page.locator('#main [data-tab="services"]')).toBeVisible();
 await expect(page.locator("#ecoQualificationLink")).toHaveCount(0);
 await page.locator('#nav [data-sub="ecologyQualifications"]').click();
 await expect(page).toHaveURL(/#ecosystem\/ecologyQualifications$/);
 await page.getByRole("button",{name:"历史记录",exact:true}).click();await expect(page).toHaveURL(/#ecosystem\/ecologyExpansion$/);await page.getByRole("button",{name:"返回承接审核",exact:true}).click();
 await page.locator('#nav [data-sub="serviceOrders"]').click();
 await expect(page).toHaveURL(/#ecosystem\/serviceOrders$/);
 await expect(page.getByRole("button",{name:"查看售后管理",exact:true})).toHaveCount(0);
 await page.getByRole("tab",{name:"采购订单",exact:true}).click();await expect(page).toHaveURL(/#ecosystem\/serviceProcurements$/);
 await expect(page.locator('#nav [data-sub="serviceOrders"]')).toHaveClass(/active/);await expect(page.locator('#nav [data-sub="serviceProcurements"]')).toHaveCount(0);
 await page.goto("/shuomi/admin/#supply/suppliers");
 await expect(page).toHaveURL(/#supply\/supplierDirectoryView$/);
 await expect(page.locator('#nav [data-module="supplierHub"]')).toHaveClass(/active/);
 await expect(page.locator('#main [data-tab="suppliers"]')).toHaveCount(0);
 await expect(page.locator("#main table")).toBeVisible();
 await expect(page.locator("#main table")).toContainText("织造工厂");
 await expect(page.locator("#main table")).toContainText("生活用品");
 await expect(page.locator('#nav [data-sub="supplierAdmission"]')).toBeVisible();
});


test("warehouse default rules generate versioned SKU batch drafts without changing approval or prior orders",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const rows=["SMYX-001-BK-M","SMYX-001-BK-L"].map(skuId=>({productId:"SMYX-DEMO-001",productName:"批量履约验收T恤",supplierId:"DEMO-SUP-A",supplierName:"验收供应商",skuId,skuLabel:skuId,warehouseId:"DEMO-SHUOMI-WH-YIWU",position:{valid:true,opening:5,accepted:0,returned:0,outbound:0,adjustments:0,onHand:5,reserved:0,available:5,incoming:0},checkout:{supplierCents:800,customerCents:1200,labeling:50,inspection:50,packing:100}}));localStorage.setItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",payload:JSON.stringify(rows),updatedAt:new Date().toISOString()}))});
 await page.goto("/shuomi/admin/#supply/warehouseRegistry");
 await expect(page.locator("#nav [data-module=warehouse]")).toHaveClass(/active/);
 await page.locator('[data-wh-rule="DEMO-SHUOMI-WH-YIWU"]').click();
 for(const [key,price] of [["labeling","0.5"],["inspection","0.5"],["packing","1"],["dispatch","0"]]){await page.locator("#wrSale-"+key).fill(price);await page.locator("#wrCost-"+key).fill("0")}
 await page.locator("#saveWarehouseRule").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 await page.goto("/shuomi/admin/#supply/selected");
 await expect(page.locator('#main [data-tab="skuFulfillmentTerms"]')).toHaveCount(0);
 const product=page.locator("#fulfillmentProductTable tr").filter({hasText:"批量履约验收T恤"});
 await expect(product).toContainText("自动匹配仓库规则 V1");
 await product.getByRole("checkbox").check();
 await page.locator("#batchFulfillment").click();
 await expect(page.locator("#batchPreview")).toContainText("可生成 2 个配置");
 await page.locator("#batchSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:admin-supply-agreements-demo-v1")||"null"));
 expect(saved.versions).toHaveLength(2);expect(saved.versions.every((v:{ruleSource:string;ruleVersion:number;supplierCents:number;customerCents:number})=>v.ruleSource==="warehouse"&&v.ruleVersion===1&&v.supplierCents===800&&v.customerCents===1200)).toBe(true);
 expect(await page.evaluate(()=>localStorage.getItem("shuomi:admin-official-fulfillment-approval-demo-v1"))).toBeNull();
 await product.getByRole("button",{name:"查看履约",exact:true}).click();
 await expect(page.locator("#productFulfillmentSku option")).toHaveCount(2);
 await expect(page.locator("#productFulfillmentBody")).toContainText("未批准");
 await page.locator("#productSkuHistory").click();await expect(page.locator("#dialog")).toContainText("仓库默认 V1");
});


test("product management uses one list, retains unknown sources and removes arbitrary preferred creation",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await expect(page.locator("#main .supply-list-table")).toHaveCount(1);
 await expect(page.locator("#main #add")).toHaveCount(0);
 await expect(page.locator("#main [data-tab=skuFulfillmentTerms]")).toHaveCount(0);
 await page.locator("#productSupplierSearch").fill("NO_MATCH_SUPPLIER");
 await page.locator("#fulfillmentFind").click();
 await expect(page.locator("#fulfillmentProductTable tbody tr")).toHaveCount(0);
 await page.locator("#productReset").click();
 await expect(page.locator("#fulfillmentProductTable tbody tr").first()).toContainText("未核实");
 await page.getByRole("tab",{name:"硕米自营",exact:true}).click();
 await expect(page.locator("#add")).toBeVisible();
 await expect(page.locator("#main .supply-list-table")).toHaveCount(1);
});


test("approved quote batch preview saves an idempotent candidate without changing live price",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const applicationId="PRICE-TEST-APP",itemId="PRICE-TEST-SPU:SKU1",supplierUnitCents=1000,id=["preferred",applicationId,itemId,String(supplierUnitCents)].map(encodeURIComponent).join(":");localStorage.setItem("shuomi:admin-review-demo-v1:selection:"+applicationId,JSON.stringify({schema:1,section:"selectionReview",id:applicationId,organizationId:"SM-ENT-000001",memberId:"admin",status:"已通过",productCount:1,skuCount:1,updatedAt:new Date().toISOString()}));localStorage.setItem("shuomi:provider-pricing-demo-v1:quote:"+id,JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",kind:"preferred",applicationId,itemId,currency:"CNY",supplierUnitCents,id}))});
 await page.reload();await page.locator("#productPricingWorkbench").click();
 await page.locator("#pricePlanRate").fill("20");await page.locator("#pricePlanFixed").fill("2");
 await page.locator("#pricePlanPreview").click();await expect(page.locator("#pricePlanResult")).toContainText("¥14.00");
 await page.locator("#pricePlanSave").click();await expect(page.locator("#pricePlanResult")).toContainText("候选方案已保存");
 await page.locator("#pricePlanPreview").click();await page.locator("#pricePlanSave").click();await expect(page.locator("#pricePlanResult")).toContainText("候选方案已保存");
 const result=await page.evaluate(()=>({plans:JSON.parse(localStorage.getItem("shuomi:product-pricing-candidate-v1:SM-ENT-000001:admin")!).plans,decisions:Object.keys(localStorage).filter(k=>k.startsWith("shuomi:provider-pricing-demo-v1:decision:"))}));
 expect(result.plans).toHaveLength(1);expect(result.plans[0].lines[0]).toMatchObject({supplierCents:1000,customerCents:1400,deltaCents:400});expect(result.decisions).toHaveLength(0);

 await page.locator("#pricePlanHistory").click();await page.locator("[data-price-candidate-review]").first().click();await page.locator("[data-price-candidate-line]").first().click();
 await page.locator("#priceCandidateNote").fill("验收确认");await page.locator("#priceCandidateApply").click();
 await expect(page.locator("#dialog")).toContainText("已生效");
 const applied=await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem("shuomi:product-pricing-candidate-v1:SM-ENT-000001:admin")!).plans[0];const d=JSON.parse(localStorage.getItem("shuomi:provider-pricing-demo-v1:decision:"+p.lines[0].quoteId)!);return {p,d}});
 expect(applied.d).toMatchObject({supplierUnitCents:1000,customerCents:1400,delivery:null,rule:{mode:"mixed",basisPoints:2000,fixedCents:200,fixedBasis:"unit"}});
 expect(applied.p.outcomes[0]).toMatchObject({status:"已生效",note:"验收确认"});
 await page.locator("[data-price-candidate-line]").first().click();await expect(page.locator("#priceCandidateApply")).toHaveCount(0);
});



test("versioned pricing rules match exact SKU and product scopes before supplier and platform",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const applicationId="RULE-TEST-APP";localStorage.setItem("shuomi:admin-review-demo-v1:selection:"+applicationId,JSON.stringify({schema:1,section:"selectionReview",id:applicationId,organizationId:"SM-ENT-000001",memberId:"admin",status:"已通过",productCount:2,skuCount:3,updatedAt:new Date().toISOString()}));for(const [sourceProductId,sku] of [["RULE-P1","1"],["RULE-P1","2"],["RULE-P2","1"]]){const itemId=sourceProductId+":"+sku,supplierUnitCents=1000,id=["preferred",applicationId,itemId,String(supplierUnitCents)].map(encodeURIComponent).join(":");localStorage.setItem("shuomi:provider-pricing-demo-v1:quote:"+id,JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",kind:"preferred",applicationId,itemId,sourceProductId,currency:"CNY",supplierUnitCents,id}))}});
 await page.reload();await page.locator("#productPricingWorkbench").click();await page.locator("#productRulesOpen").click();
 await expect(page.locator('#productRuleScope option[value="category"]')).toHaveJSProperty("disabled",true);
 for(const [scope,target,rate] of [["platform","platform","10"],["supplier","SM-ENT-000001","20"],["product",JSON.stringify(["SM-ENT-000001","RULE-P1"]),"30"],["sku",JSON.stringify(["RULE-TEST-APP","RULE-P1:1"]),"40"]]){
  await page.locator("#productRuleScope").selectOption(scope);await page.locator("#productRuleTarget").selectOption(target);await page.locator("#productRuleRate").fill(rate);const before=await page.locator("#dialog tbody tr").count();await page.locator("#productRuleSave").click();await expect(page.locator("#dialog tbody tr")).toHaveCount(before+1);await expect(page.locator("#toast")).toContainText("规则已保存");
 }
 await page.locator("#cancel").click();await page.locator("#pricePlanScope").selectOption("inherited");await page.locator("#pricePlanPreview").click();
 const result=page.locator("#pricePlanResult");await expect(result.locator("tr").filter({hasText:"RULE-P1:1"})).toContainText("¥14.00");await expect(result.locator("tr").filter({hasText:"RULE-P1:2"})).toContainText("¥13.00");await expect(result.locator("tr").filter({hasText:"RULE-P2:1"})).toContainText("¥12.00");
 await page.locator("#pricePlanSave").click();await expect(result).toContainText("候选方案已保存");
 const p=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:product-pricing-candidate-v1:SM-ENT-000001:admin")!).plans[0]);expect(p.lines.map((l:{effectiveRule:{scope:string}})=>l.effectiveRule.scope).sort()).toEqual(["product","sku","supplier"]);
 await page.locator("#pricePlanHistory").click();await page.locator("[data-price-candidate-review]").first().click();await page.locator("tr").filter({hasText:"RULE-P1:1"}).getByRole("button",{name:"去处理"}).click();await page.locator("#priceCandidateApply").click();await expect(page.locator("#dialog")).toContainText("已生效");
 const price=await page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith("shuomi:provider-pricing-demo-v1:decision:"));return JSON.parse(localStorage.getItem(key!)!)});
 expect(price).toMatchObject({customerCents:1400,rule:{basisPoints:4000,fixedCents:0}});
});


test("batch pricing review persists partial success and rejects stale prices without overwriting",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const applicationId="BATCH-PRICE-APP";localStorage.setItem("shuomi:admin-review-demo-v1:selection:"+applicationId,JSON.stringify({schema:1,section:"selectionReview",id:applicationId,organizationId:"SM-ENT-000001",memberId:"admin",status:"已通过",productCount:1,skuCount:2,updatedAt:new Date().toISOString()}));for(const itemId of ["BATCH-SPU:1","BATCH-SPU:2"]){const supplierUnitCents=1000,id=["preferred",applicationId,itemId,String(supplierUnitCents)].map(encodeURIComponent).join(":");localStorage.setItem("shuomi:provider-pricing-demo-v1:quote:"+id,JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",kind:"preferred",applicationId,itemId,currency:"CNY",supplierUnitCents,id}))}});
 await page.reload();await page.locator("#productPricingWorkbench").click();await page.locator("#pricePlanRate").fill("20");await page.locator("#pricePlanPreview").click();await page.locator("#pricePlanSave").click();await expect(page.locator("#pricePlanResult")).toContainText("候选方案已保存");
 await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem("shuomi:product-pricing-candidate-v1:SM-ENT-000001:admin")!).plans[0],l=p.lines.find((x:{itemId:string})=>x.itemId==="BATCH-SPU:2");localStorage.setItem("shuomi:provider-pricing-demo-v1:decision:"+l.quoteId,JSON.stringify({schema:1,quoteId:l.quoteId,currency:"CNY",supplierUnitCents:1000,customerCents:1300,delivery:null,rule:{id:"provider-item:"+l.quoteId,version:"newer",mode:"mixed",basisPoints:3000,fixedCents:0,fixedBasis:"unit"},updatedAt:new Date().toISOString()}))});
 await page.locator("#pricePlanHistory").click();await page.locator("[data-price-candidate-review]").first().click();await page.locator("#pricingBatchAll").check();await page.locator("#pricingBatchOpen").click();await expect(page.locator("#dialog")).toContainText("生效价格已变更");await page.locator("#pricingBatchConfirm").click();await expect(page.locator("#dialog")).toContainText("批量核价执行记录");
 await page.locator("[data-pricing-batch-detail]").first().click();await expect(page.locator("#pricingBatchDetails")).toContainText("生效价格已变更");
 const r=await page.evaluate(()=>({runs:JSON.parse(localStorage.getItem("shuomi:product-pricing-batch-v1:SM-ENT-000001:admin")!).runs,decisions:Object.keys(localStorage).filter(k=>k.startsWith("shuomi:provider-pricing-demo-v1:decision:")).map(k=>JSON.parse(localStorage.getItem(k)!))}));expect(r.runs[0].items.map((i:{status:string})=>i.status)).toEqual(["成功","失败"]);expect(r.decisions.map((d:{customerCents:number})=>d.customerCents).sort()).toEqual([1200,1300]);
 await page.locator("[data-pricing-batch-retry]").first().click();await expect(page.locator("#pricingBatchProgress")).toContainText("1 项");await page.locator("#pricingBatchConfirm").click();await expect(page.locator("#dialog")).toContainText("批量核价执行记录");const n=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:product-pricing-batch-v1:SM-ENT-000001:admin")!).runs.length);expect(n).toBe(2);
});


test("selected category admin creates, assigns, renames and protects linked categories",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const rows=["SMYX-001-BK-M","SMYX-001-BK-L"].map(skuId=>({productId:"SMYX-DEMO-001",productName:"批量履约验收T恤",supplierId:"DEMO-SUP-A",supplierName:"验收供应商",skuId,skuLabel:skuId,warehouseId:"DEMO-SHUOMI-WH-YIWU",position:{valid:true,opening:5,accepted:0,returned:0,outbound:0,adjustments:0,onHand:5,reserved:0,available:5,incoming:0},checkout:{supplierCents:800,customerCents:1200,labeling:50,inspection:50,packing:100}}));localStorage.setItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",payload:JSON.stringify(rows),updatedAt:new Date().toISOString()}))});
 await page.goto("/shuomi/admin/#supply/selectedCategories");
 await expect(page).toHaveURL(/#supply\/selected$/);
 await expect(page.locator('#main [data-tab="selectedCategories"]')).toHaveCount(0);
 await expect(page.locator("#dialog")).toContainText("暂无品类");
 await expect(page.locator("#dialog")).toContainText("优选品类管理");
 await page.locator("#selectedCategoryAdd").click();
 await page.locator("#selectedCategoryName").fill("自主测试品类");
 await page.locator("#selectedCategorySort").fill("3");
 await page.locator("#selectedCategorySave").click();
 await expect(page.locator("#dialog tbody")).toContainText("自主测试品类");
 await page.locator("#selectedCategorySearch").fill("不存在的品类");
 await page.locator("#selectedCategoryFind").click();
 await expect(page.locator("#dialog tbody tr")).toHaveCount(0);
 await page.locator("#selectedCategorySearch").fill("");
 await page.locator("#selectedCategoryFind").click();
 await expect(page.locator("#dialog tbody")).toContainText("自主测试品类");
 await page.locator("#cancel").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const product=page.locator("#fulfillmentProductTable tr").filter({hasText:"批量履约验收T恤"});
 await expect(product).toContainText("待归类");
 await product.getByRole("checkbox").check();
 await page.locator("#batchSelectedCategory").click();
 await page.locator("#selectedCategoryAssignSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 await expect(product).toContainText("自主测试品类");
 await page.locator("#openSelectedCategories").click();
 const row=page.locator("#dialog tbody tr").filter({hasText:"自主测试品类"});
 await expect(row.locator("td").nth(2)).toHaveText("1");
 await row.getByRole("button",{name:"停用",exact:true}).click();
 await expect(row).toContainText("已启用");
 await row.getByRole("button",{name:"删除",exact:true}).click();
 await expect(row).toContainText("已启用");
 await row.getByRole("button",{name:"编辑",exact:true}).click();
 await page.locator("#selectedCategoryName").fill("自主品类更名");
 await page.locator("#selectedCategorySave").click();
 await expect(page.locator("#dialog tbody")).toContainText("自主品类更名");
 await page.locator("#cancel").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 await expect(product).toContainText("自主品类更名");
 await page.locator("#productCategory").selectOption({label:"自主品类更名"});
 await expect(product).toBeVisible();
 await expect(page.locator("#fulfillmentProductTable tbody tr")).toHaveCount(1);
 await page.locator('#main [data-tab="owned"]').click();
 await expect(page.locator("#openSelectedCategories")).toHaveCount(0);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:selected-category-demo-v1")||"null"));
 expect(saved.assignments).toEqual([{productId:"SMYX-DEMO-001",categoryId:saved.categories[0].id}]);
 expect(saved.categories[0]).toMatchObject({name:"自主品类更名",sort:3,enabled:true});
});


test("reviewed preferred quotes can be classified and use category pricing without publishing",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selectedCategories");
 await page.locator("#selectedCategoryAdd").click();
 await page.locator("#selectedCategoryName").fill("审核自主品类");
 await page.locator("#selectedCategorySave").click();
 await expect(page.locator("#dialog tbody")).toContainText("审核自主品类");
 await page.locator("#cancel").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 await page.evaluate(()=>{
  const applicationId="CAT-APP",sourceProductId="CAT-P1";
  localStorage.setItem("shuomi:admin-review-demo-v1:selection:"+applicationId,JSON.stringify({schema:1,section:"selectionReview",id:applicationId,organizationId:"SM-ENT-000001",memberId:"admin",status:"已通过",productCount:1,skuCount:2,updatedAt:new Date().toISOString()}));
  for(const sku of ["1","2"]){
   const itemId=sourceProductId+":"+sku,supplierUnitCents=1000,id=["preferred",applicationId,itemId,String(supplierUnitCents)].map(encodeURIComponent).join(":");
   localStorage.setItem("shuomi:provider-pricing-demo-v1:quote:"+id,JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",kind:"preferred",applicationId,itemId,sourceProductId,currency:"CNY",supplierUnitCents,id}));
  }
 });
 // The legacy category URL already redirects here; a same-fragment goto does not reload injected fixture data.
 await expect(page).toHaveURL(/#supply\/selected$/);
 await page.reload();
 await page.locator("tr").filter({hasText:"CAT-APP"}).getByRole("button",{name:"去核价",exact:true}).click();
 await page.locator("#reviewedCategoryOpen").click();
 await expect(page.locator("[data-reviewed-cat-product]")).toHaveCount(1);
 await page.locator("#reviewedCategoryNext").click();
 await page.locator("#selectedCategoryAssignSave").click();
 await expect(page.locator("#dialog")).not.toBeVisible();
 const category=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:selected-category-demo-v1")!));
 expect(category.assignments).toEqual([{productId:"OWN-DEMO-CAT-P1",categoryId:category.categories[0].id}]);
 await page.locator("#productPricingWorkbench").click();
 await page.locator("#productRulesOpen").click();
 await page.locator("#productRuleScope").selectOption("category");
 await page.locator("#productRuleTarget").selectOption(category.categories[0].id);
 await page.locator("#productRuleRate").fill("25");
 await page.locator("#productRuleSave").click();
 await expect(page.locator("#dialog tbody tr")).toContainText("25%");
 await page.locator("#cancel").click();
 await page.locator("#pricePlanScope").selectOption("inherited");
 await page.locator("#pricePlanPreview").click();
 await expect(page.locator("#pricePlanResult tr").filter({hasText:"CAT-P1:1"})).toContainText("¥12.50");
 await expect(page.locator("#pricePlanResult tr").filter({hasText:"CAT-P1:2"})).toContainText("¥12.50");
 await page.locator("#pricePlanSave").click();
 await expect(page.locator("#pricePlanResult")).toContainText("候选方案已保存");
 const state=await page.evaluate(()=>({plans:JSON.parse(localStorage.getItem("shuomi:product-pricing-candidate-v1:SM-ENT-000001:admin")!).plans,decisions:Object.keys(localStorage).filter(k=>k.startsWith("shuomi:provider-pricing-demo-v1:decision:")),releases:JSON.parse(localStorage.getItem("shuomi-admin-public-catalog-v1")||'{"entries":[]}').entries}));
 expect(state.plans[0].lines.every((l:{effectiveRule:{scope:string};customerCents:number})=>l.effectiveRule.scope==="category"&&l.customerCents===1250)).toBe(true);
 expect(state.decisions).toHaveLength(0);
 expect(state.releases.some((r:{id:string;active:boolean})=>r.id==="OWN-DEMO-CAT-P1"&&r.active)).toBe(false);
});


test("preferred publication preflight explains missing source and makes no publication or inventory writes",async({page})=>{
 await page.goto("/shuomi/admin/#supply/selected");
 await page.evaluate(()=>{const rows=["SMYX-001-BK-M","SMYX-001-BK-L"].map(skuId=>({productId:"SMYX-DEMO-001",productName:"批量履约验收T恤",supplierId:"DEMO-SUP-A",supplierName:"验收供应商",skuId,skuLabel:skuId,warehouseId:"DEMO-SHUOMI-WH-YIWU",position:{valid:true,opening:5,accepted:0,returned:0,outbound:0,adjustments:0,onHand:5,reserved:0,available:5,incoming:0},checkout:{supplierCents:800,customerCents:1200,labeling:50,inspection:50,packing:100}}));localStorage.setItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin",JSON.stringify({schema:1,organizationId:"SM-ENT-000001",memberId:"admin",payload:JSON.stringify(rows),updatedAt:new Date().toISOString()}))});
 await page.reload();
 const row=page.locator("#fulfillmentProductTable tr").filter({hasText:"批量履约验收T恤"});
 const snapshot=()=>page.evaluate(()=>({catalog:localStorage.getItem("shuomi-admin-public-catalog-v1"),inventory:localStorage.getItem("shuomi:admin-inventory-projection-v1:SM-ENT-000001:admin"),categories:localStorage.getItem("shuomi:selected-category-demo-v1")}));
 const before=await snapshot();
 await row.getByRole("button",{name:"上架预检",exact:true}).click();
 await expect(page.locator("#dialog")).toContainText("未配置启用品类");
 await expect(page.locator("#dialog")).toContainText("待接入完整审核版本、供应资格与发布服务");
 await expect(page.locator("#dialog")).toContainText("暂不可发布");
 await page.locator("#cancel").click();
 await row.getByRole("checkbox").check();
 await page.locator("#batchSelectedPublicationCheck").click();
 await expect(page.locator("#dialog")).toContainText("本次仅核查 1 款商品");
 await page.locator("#cancel").click();
 expect(await snapshot()).toEqual(before);
});


test("preferred supplier review links client submission, rejection, resubmission and approved supply",async({page,context})=>{
 const org="SM-ENT-000001",member="admin",productId="E2E-PREFERRED-ADMISSION",name="优选联动验收商品",skuCode="E2E-PREF-001";
 await page.goto(base+"/supply/applications");
 await page.evaluate(({org,member,productId,name,skuCode})=>{
  const key="shuomi:own-product-records-v1:"+org+":"+member;
  const previous=JSON.parse(localStorage.getItem(key)||"[]");
  localStorage.setItem(key,JSON.stringify([{id:productId,batchId:"E2E-PREFERRED-BATCH",name,source:"上传资料",createdAt:"2026-12-01",checkedAt:"2026-12-01",status:"已入库",missing:[],agent:"",template:"",skus:[{id:1,skuCode,name,description:"验收商品说明",images:["/shuomi/assets/selected-market/SMYX-DEMO-001/white-01.png"],price:"25",stock:20}]},...previous]));
 },{org,member,productId,name,skuCode});
 await page.reload();
 const root=page.locator("[data-preferred-application]");
 const candidate=()=>root.getByRole("row").filter({hasText:name});
 const directory=await context.newPage(),admin=await context.newPage();
 try{
  await directory.goto("/shuomi/admin/#supply/supplierDirectoryView");
  await admin.goto("/shuomi/admin/#supply/selectionReview");
  const apply=async(retry:boolean)=>{
   await candidate().getByRole("button",{name:retry?"重新申请":"发起申请",exact:true}).click();
   const form=page.getByRole("dialog",{name:"申请加入硕米优选"});
   if(await form.getByRole("textbox",{name:"供应商名称",exact:true}).count()){
    await form.getByRole("textbox",{name:"供应商名称",exact:true}).fill("验收供应商");
    await form.getByRole("textbox",{name:"供应商联系人",exact:true}).fill("验收联系人");
    await form.getByRole("textbox",{name:"供应商联系电话",exact:true}).fill("00000000000");
    await form.getByRole("checkbox",{name:/已阅读并同意硕米优选供应商合作规则/}).check();
   }
   await form.getByRole("spinbutton",{name:"SKU供货价 "+productId+":1",exact:true}).fill("25");
   await form.getByRole("spinbutton",{name:"SKU库存 "+productId+":1",exact:true}).fill("20");
   await form.getByRole("spinbutton",{name:"最小起订量",exact:true}).fill("1");
   if(retry){
    await form.getByRole("radio",{name:"新增自有仓库（后台待验证）"}).check();
    await form.getByRole("textbox",{name:"新仓库名称"}).fill("联动验收自有仓");
    await form.getByRole("textbox",{name:"新仓库地址"}).fill("仅演示地址");
   }
   await form.getByRole("spinbutton",{name:"SKU包装重量 "+productId+":1",exact:true}).fill("0.3");
   await form.getByRole("textbox",{name:"SKU包装尺寸 "+productId+":1",exact:true}).fill("20×15×5");
   await form.getByRole("textbox",{name:"发货地",exact:true}).fill("中国");
   await form.getByRole("textbox",{name:"发货时效",exact:true}).fill("2天");
   await form.getByRole("button",{name:"提交优选申请（演示）",exact:true}).click();
   await expect(page.getByRole("dialog",{name:"优选申请详情"})).toBeVisible();
   const id=await page.evaluate(({org,member})=>JSON.parse(sessionStorage.getItem("shuomi:preferred-applications-demo-v2:"+org+":"+member)||"[]")[0]?.id,{org,member});
   expect(id).toBeTruthy();return id as string;
  };
  const decide=async(id:string,approve:boolean)=>{
   const row=admin.locator("#tablearea tr").filter({hasText:id});
   await expect(row).toHaveCount(1);
   await expect(row).toContainText("待审核");
   await expect(row).toContainText(name);
   const thumb=row.getByRole("button",{name:"放大"+name,exact:true});
   await expect(thumb.locator("img")).toHaveAttribute("src","/shuomi/assets/selected-market/SMYX-DEMO-001/white-01.png");
   await thumb.click();
   await expect(admin.locator("#verificationImageDialog")).toBeVisible();
   await admin.keyboard.press("Escape");
   await expect(admin.locator("#verificationImageDialog")).toHaveCount(0);
   await row.getByRole("button",{name:"去审核"}).click();
   await admin.getByRole("tab",{name:"提交资料",exact:true}).click();
   const materials=admin.locator("#applicationReviewPanel1");
   await expect(materials).toContainText(name);
   await expect(materials).toContainText(skuCode);
   await expect(materials).toContainText("2天");
   await expect(materials).toContainText("验收商品说明");
   await expect(materials.locator("tbody tr").filter({hasText:skuCode})).toContainText("25");
   await expect(materials.locator("tbody tr").filter({hasText:skuCode})).toContainText("20");
   await materials.locator("[data-preferred-review-sku]").selectOption("0");
   await expect(materials.locator(".preferred-review-images img")).toHaveAttribute("src","/shuomi/assets/selected-market/SMYX-DEMO-001/white-01.png");
   await expect(materials).not.toContainText("00000000000");
   await admin.locator("#reason").fill(approve?"商品供应审核通过":"请核对供货资料后重新申请");
   await admin.locator(approve?"#approve":"#reject").click();
   await expect(row).toContainText(approve?"审核通过":"已驳回");
  };
  const first=await apply(false);
  const supplier=directory.locator("#main tbody tr").filter({hasText:org});
  await expect(supplier).toContainText("待审核");
  await decide(first,false);
  await expect(page.getByRole("dialog",{name:"优选申请详情"})).toContainText("请核对供货资料后重新申请");
  await page.getByRole("dialog",{name:"优选申请详情"}).getByRole("button",{name:"关闭",exact:true}).click();
  await root.getByRole("tab").first().click();
  await expect(candidate()).toContainText("审核未通过");
  const second=await apply(true);
  expect(second).not.toBe(first);
  await decide(second,true);
  await expect(supplier).toContainText("商品审核通过");
  await expect(page.getByRole("dialog",{name:"优选申请详情"})).toContainText("待官方模板二次优化");
  const whKey="shuomi:preferred-warehouse-register-demo-v1:"+org;
  const warehouseId=await page.evaluate(({org,member,second})=>JSON.parse(sessionStorage.getItem("shuomi:preferred-applications-demo-v2:"+org+":"+member)||"[]").find((r:{id:string})=>r.id===second)?.supply.warehouseId,{org,member,second});
  expect(warehouseId).toBeTruthy();
  const warehouse=await page.evaluate(({whKey,warehouseId})=>JSON.parse(localStorage.getItem(whKey)||"[]").find((r:{id:string})=>r.id===warehouseId),{whKey,warehouseId});
  expect(warehouse).toMatchObject({applicationId:second,status:"待验证"});
  await admin.goto("/shuomi/admin/#supply/warehouseRegistry");
  const wr=admin.getByRole("row").filter({hasText:warehouseId});
  await expect(wr).toContainText(second);
  await wr.getByRole("button",{name:"去验证",exact:true}).click();
  await expect(admin.locator("#dialog")).toContainText("仅演示地址");
  await admin.locator("#preferredWhReason").fill("演示原申请仓库资料核对完成");
  await admin.locator("#preferredWhApprove").click();
  await expect(wr).toContainText("已验证");
  await expect(page.getByRole("dialog",{name:"优选申请详情"})).toContainText("已验证自有仓");
  const verified=await page.evaluate(({whKey,warehouseId})=>JSON.parse(localStorage.getItem(whKey)||"[]").find((r:{id:string})=>r.id===warehouseId),{whKey,warehouseId});
  expect(verified).toMatchObject({applicationId:second,status:"已验证",revision:2});
  await page.getByRole("dialog",{name:"优选申请详情"}).getByRole("button",{name:"关闭",exact:true}).click();
  await page.goto(base+"/my-supply/preferred");
  await expect(page.locator("[data-my-supply]").getByRole("row").filter({hasText:name})).toContainText("待二次优化");
  await directory.reload();
  await supplier.getByRole("button",{name:"查看",exact:true}).click();
  await directory.getByRole("tab",{name:"合作管理",exact:true}).click();
  await expect(directory.locator("#dialog")).toContainText(first);
  await expect(directory.locator("#dialog")).toContainText(second);
 }finally{await directory.close();await admin.close()}
});
