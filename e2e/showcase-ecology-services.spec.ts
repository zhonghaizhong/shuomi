import { expect, test, type Locator, type Page } from "@playwright/test";
async function openDetailGroup(scope:Locator|Page,title:string){const button=scope.getByRole("button",{name:title,exact:true});if(await button.getAttribute("aria-expanded")!=="true")await button.click();}
const root="/shuomi/#/workbench/services";

test("published admin inline scripts parse before business interaction",async({request})=>{
 const response=await request.get("/shuomi/admin/");
 expect(response.ok()).toBeTruthy();
 const html=await response.text();
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(m=>!m[1].includes("src=")&&!m[1].includes('type="module"'));
 expect(scripts.length).toBeGreaterThan(0);
 for(const script of scripts)expect(()=>new Function(script[2])).not.toThrow();
});


test("ecology overview keeps three Figma links, four steps and two guidance cards", async ({page})=>{
 await page.goto(root);
 await expect(page.getByRole("heading",{name:"连接专业服务资源，补齐跨境经营关键环节"})).toBeVisible();
 await expect(page.locator('[data-eco-page="home"] article[class*="homeCard"]')).toHaveCount(3);
 await expect(page.locator('[data-eco-page="home"] [class*="howtoGrid"] article')).toHaveCount(4);
 await expect(page.locator('[data-eco-page="home"] [class*="homeNotes"] article')).toHaveCount(2);
 const routes=[["浏览服务市场","market"],["查看我的服务","mine"],["了解入驻要求","join"]];
 for(const [name,route] of routes){
   await page.getByRole("button",{name}).click();
   await expect(page).toHaveURL(new RegExp("/services/"+route+"\\?preview=1"));
   await expect(page.locator('[data-eco-page="'+route+'"]')).toBeVisible();
   await page.goBack();
   await expect(page.locator('[data-eco-page="home"]')).toBeVisible();
 }
});

test("Shuomi market has exactly three curated fixed price services and functional search/reset",async({page})=>{
 await page.goto(root+"/market");
 const cards=page.locator('article[class*="serviceCard"]');
 await expect(cards).toHaveCount(3);
 for(const [title,price] of [["中国公司注册","¥500.00"],["美国公司注册","¥800.00"],["中国商标注册","¥600.00"]]){
  const card=cards.filter({has:page.getByRole("heading",{name:title,exact:true})});
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(price);
 }
 await page.getByRole("button",{name:"公司注册 2"}).click();
 await expect(cards).toHaveCount(2);
 await page.getByRole("button",{name:"商标注册 1"}).click();
 await expect(cards).toHaveCount(1);
 await page.getByRole("button",{name:"全部服务 3"}).click();
 await page.getByRole("textbox",{name:"搜索服务名称或关键词"}).fill("商标");
 await page.getByRole("button",{name:"确认",exact:true}).click();
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(1);
 await expect(page.locator('article[class*="serviceCard"]')).toContainText("商标注册");
 await page.getByRole("button",{name:"重置"}).click();
 await expect(page.locator('article[class*="serviceCard"]')).toHaveCount(3);
});

test("service details and request onboarding save a local demo record and support keyboard close",async({page,context})=>{
 await page.goto(root+"/market");
 const company=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"美国公司注册",exact:true})});
 await company.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await expect(modal).toContainText("申请资料指导");
 await modal.getByRole("button",{name:"填写资料",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"填写办理资料",exact:true})).toBeVisible();
 await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveCount(0);
 await expect(modal).toContainText("演示申请保存在当前浏览器");
 await expect(modal).toContainText("硕米服务价：¥800.00");
 await expect(modal).toContainText("确认需求后进入统一模拟收银台");
 await expect(modal.getByRole("textbox",{name:/服务办理地区/})).toHaveCount(0);
 await modal.getByRole("textbox",{name:/需求说明/}).fill("公司注册模拟流程验收");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示用户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"订单支付"}).click();
 await expect(page).toHaveURL(/\/services\/mine\?preview=1/);
 await expect(modal).toContainText("办理阶段");
 await expect(modal).toContainText("公司注册模拟流程验收");
 await expect(modal).toContainText("待支付");
 const admin=await context.newPage();
 await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
 await expect(admin.getByRole("heading",{name:"服务采购订单"})).toBeVisible();
 await expect(admin.locator("#tablearea")).toContainText("暂无新服务采购订单");
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await expect(modal).toContainText("支付后余额：¥7361.00");
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 await expect(modal).toContainText("审核中");
 const purchase=admin.locator("#tablearea tbody tr");
 await expect(purchase).toHaveCount(1);
 await expect(purchase).toContainText("PO-DEMO-");
 await expect(purchase).toContainText("美国公司注册");
 await expect(purchase).toContainText("¥350.00");await expect(purchase).not.toContainText("¥800.00");await expect(purchase).not.toContainText("¥450.00");
 await expect(purchase).toContainText("待接单");
 await expect(purchase).not.toContainText("demo@example.test");
 await purchase.getByRole("button",{name:"查看",exact:true}).click();
 const pd=admin.getByRole("dialog",{name:"服务采购详情"});await expect(pd).toContainText("关联销售订单及采购凭证");await expect(pd).toContainText("PAY-DEMO-");await expect(pd).toContainText("尚未分配");await pd.getByRole("tab",{name:"费用明细",exact:true}).click();await expect(pd.getByRole("tabpanel",{name:"费用明细"})).toContainText("¥450.00");await expect(pd.getByRole("tabpanel",{name:"费用明细"})).toContainText("¥800.00");await expect(pd).not.toContainText("demo@example.test");await pd.getByRole("button",{name:"查看关联销售订单",exact:true}).click();const sale=admin.getByRole("dialog",{name:"服务销售订单详情"});await expect(sale).toContainText("美国公司注册");await expect(sale).toContainText("PO-DEMO-");await expect(sale).not.toContainText("demo@example.test");await sale.getByRole("tab",{name:"客户资料",exact:true}).click();await expect(sale.getByRole("tabpanel",{name:"客户资料"})).toContainText("公司注册模拟流程验收");await expect(sale).not.toContainText("demo@example.test");await sale.getByRole("tab",{name:"资金明细",exact:true}).click();await expect(sale.getByRole("tabpanel",{name:"资金明细"})).toContainText("¥800.00");await sale.getByRole("tab",{name:"履约记录",exact:true}).click();await expect(sale.getByRole("tabpanel",{name:"履约记录"})).toContainText("暂无交付记录");await sale.getByRole("button",{name:"返回采购详情",exact:true}).click();await expect(pd).toContainText("PAY-DEMO-");await pd.getByRole("button",{name:"关闭",exact:true}).click();
 await admin.getByLabel("采购状态",{exact:true}).selectOption("已完成");await expect(purchase).toHaveCount(0);
 await admin.getByRole("button",{name:"重置",exact:true}).click();await expect(purchase).toHaveCount(1);
 await admin.getByLabel("搜索采购订单").fill("不存在的采购编号");await admin.getByRole("button",{name:"确定",exact:true}).click();await expect(purchase).toHaveCount(0);
 await admin.getByRole("button",{name:"重置",exact:true}).click();await expect(purchase).toHaveCount(1);

 await admin.reload();await expect(purchase).toHaveCount(1);
 await admin.close();
 await expect(modal.getByRole("button",{name:"模拟推进至下一阶段"})).toHaveCount(0);
 await page.keyboard.press("Escape");
 await expect(modal).toHaveCount(0);
 await expect(page.locator('[class*="recordRow"]').filter({hasText:"公司注册"}).first()).toBeVisible();
});

test("my services has four Figma records, status tabs, search, reset, progress drawer",async({page})=>{
 await page.goto(root+"/mine");
 await expect(page.getByRole("heading",{name:"我的服务",exact:true})).toBeVisible();
 const rows=page.locator('[class*="recordRow"]');
 await expect(rows).toHaveCount(4);
 await page.getByRole("button",{name:"审核中 1"}).click();
 await expect(rows).toHaveCount(1);
 await expect(rows).toContainText("商标注册");
 await page.getByRole("button",{name:"全部服务 4"}).click();
 await page.getByRole("textbox",{name:"搜索服务名称或服务编号"}).fill("SV-20260801");
 await page.getByRole("button",{name:"确定",exact:true}).click();
 await expect(rows).toHaveCount(1);
 await rows.first().getByRole("button",{name:"查看进度"}).click();
 const drawer=page.getByRole("dialog");
 await expect(drawer).toContainText("登记资料审核中");
 await expect(drawer).toContainText("办理阶段");
 await page.keyboard.press("Escape");
 await expect(drawer).toHaveCount(0);
 await page.getByRole("button",{name:"重置"}).click();
 await expect(rows).toHaveCount(4);
});

test("provider application saves local demo information and supports review progression",async({page})=>{
 await page.goto(root+"/join");
 await expect(page.getByRole("heading",{name:"申请加入",exact:true})).toBeVisible();
 await expect(page.locator('[class*="joinStep"]')).toHaveCount(4);
 await expect(page.getByText("预计 3–7 个工作日")).toBeVisible();
 await page.getByRole("button",{name:"提交入驻申请"}).click();
 const drawer=page.getByRole("dialog");
 await expect(drawer).toContainText("演示入驻申请保存在当前浏览器");
 await drawer.getByRole("textbox",{name:/机构名称/}).fill("演示服务机构");
 await drawer.getByRole("textbox",{name:/联系人及联系方式/}).fill("演示用户 demo@example.test");
 await drawer.getByRole("textbox",{name:/覆盖地区/}).fill("美国");
 await drawer.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示服务能力及交付流程");
 await drawer.getByRole("button",{name:"提交入驻申请"}).click();
 await expect(drawer).toContainText("演示服务机构");
 await expect(drawer).toContainText("待审核");
 await drawer.getByRole("button",{name:"模拟审核通过"}).click();
 await expect(drawer).toContainText("审核通过");
 await drawer.getByRole("button",{name:"返回申请资料"}).click();
 await expect(drawer).toContainText("申请资料");
 await page.keyboard.press("Escape");
 await expect(drawer).toHaveCount(0);
});

test("centered Vuexy layouts at 1440 and 2560 do not overflow or clip key content",async({page})=>{
 for(const [width,height] of [[1440,900],[2560,1440]]){
  await page.setViewportSize({width,height});
  for(const route of ["","/market","/mine","/join"]){
   await page.goto(root+route);
   const pageBox=page.locator("[data-eco-page]");
   const bounds=await pageBox.boundingBox();
   expect(bounds).not.toBeNull();
   expect(bounds!.width).toBeLessThanOrEqual(1741);
   const dim=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   expect(dim.scroll,route+":"+width).toBeLessThanOrEqual(dim.width+2);
   if(width===2560){expect(bounds!.x).toBeGreaterThan(350);expect(width-bounds!.x-bounds!.width).toBeGreaterThan(250);}
   if(route==="/market"){
     const tops=await page.locator('article[class*="serviceCard"]').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
     expect(tops).toHaveLength(3);
     for(const top of tops)expect(Math.abs(top-tops[0]),"all services share one row at "+width).toBeLessThan(2);
     const grid=page.getByRole("region",{name:"服务列表"});
     const tracks=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(/\s+/).length);
     expect(tracks).toBe(4);
     const firstWidth=await grid.locator("article").first().evaluate(el=>el.getBoundingClientRect().width);
     await page.getByRole("button",{name:"公司注册 2"}).click();
     await expect(grid.locator("article")).toHaveCount(2);
     expect(await grid.locator("article").first().evaluate(el=>el.getBoundingClientRect().width)).toBeCloseTo(firstWidth,0);
     await page.getByRole("button",{name:"全部服务 3"}).click();
     await expect(grid.locator("article")).toHaveCount(3);
   }

   if(route==="")await page.screenshot({path:"test-results/ecology-home-"+width+".png",fullPage:true});
   if(width===2560&&route==="/market")await page.screenshot({path:"test-results/ecology-market-2560.png",fullPage:true});
  }
 }
});


test("light theme maintains contrast for service points, filters and details",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(root+"/market");
 await page.evaluate(()=>document.documentElement.classList.add("light"));
 const color=await page.locator('[class*="serviceCard"] [class*="points"] li').first().evaluate(el=>getComputedStyle(el).color);
 expect(color).toBe("rgb(111, 107, 125)");
 await page.locator('article[class*="serviceCard"]').first().getByRole("button",{name:"查看详情"}).click();
 await expect(page.getByRole("dialog")).toBeVisible();
 await page.screenshot({path:"test-results/ecology-light-market-1440.png",fullPage:true});
 await page.keyboard.press("Escape");
});

test("admin configures supplier cost independently without publishing other products or activating payment",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");
 const rows=page.locator("#tablearea tbody tr");
 await expect(rows).toHaveCount(3);
 const china=rows.filter({hasText:"中国公司注册"});
 await expect(china).toContainText("¥500.00");
 for(const [name,sale,difference] of [["中国公司注册","¥500.00","¥150.00"],["美国公司注册","¥800.00","¥450.00"],["中国商标注册","¥600.00","¥250.00"]]){
  const row=rows.filter({hasText:name});
  await expect(row).toContainText(sale);
  await expect(row).toContainText("¥350.00");
  await expect(row).toContainText(difference);
  await expect(row).toContainText("已配置 · 待接入履约");
 }
 await china.getByRole("button",{name:"配置",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await expect(dialog.getByLabel("承接价（元）")).toHaveValue("350");
 await dialog.getByLabel("承接价（元）").fill("550");
 await dialog.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("费用包含范围及交付约定").fill("仅演示服务资料整理，不包含第三方费用");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(dialog.getByRole("alert")).toContainText("不得高于销售价");
 await dialog.getByLabel("承接价（元）").fill("360");
 await expect(dialog.locator("#shuomiServiceDifference")).toHaveText("¥140.00");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(dialog).not.toBeVisible();
 await expect(china).toContainText("¥360.00");
 await expect(china).toContainText("¥140.00");
 await page.reload();
 await expect(china).toContainText("已配置 · 待接入履约");
 await expect(china).toContainText("¥360.00");
 const buyer=await context.newPage();
 try{
  await buyer.goto(root+"/market");
  const cards=buyer.locator('article[class*="serviceCard"]');
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({has:buyer.getByRole("heading",{name:"中国公司注册",exact:true})})).toContainText("¥500.00");
  await expect(cards.filter({hasText:"¥350.00"})).toHaveCount(0);
  await expect(cards.filter({hasText:"¥360.00"})).toHaveCount(0);
 }finally{await buyer.close()}
});

test("ecology payment choice is reset when reopening an unpaid order",async({page})=>{
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("button",{name:"填写资料",exact:true}).click();
 await expect(modal.getByRole("textbox",{name:/服务办理地区/})).toHaveCount(0);
 await modal.getByRole("textbox",{name:/需求说明/}).fill("支付方式切换验收");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示用户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"订单支付"}).click();
 await expect(page).toHaveURL(/\/services\/mine\?preview=1/);
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.keyboard.press("Escape");
 await expect(modal).toHaveCount(0);
 const row=page.locator('[class*="recordRow"]').filter({hasText:"中国公司注册"});
 await row.getByRole("button",{name:"去支付",exact:true}).click();
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveAttribute("aria-pressed","false");
 await expect(modal.getByRole("button",{name:"支付宝",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(modal.getByRole("button",{name:"模拟支付成功",exact:true})).toBeEnabled();
 // Simulate an interrupted demo order write after a durable wallet receipt.
 const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";
 const pending=await page.evaluate(k=>localStorage.getItem(k),key);
 expect(pending).toBeTruthy();
 await modal.getByRole("button",{name:"钱包支付",exact:true}).click();
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 const paid=await page.evaluate(k=>localStorage.getItem(k),key);
 expect(paid).not.toBe(pending);
 const receiptId="ECO-WALLET-"+JSON.parse(pending!)[0].id;
 const readReceipts=()=>page.evaluate(id=>Object.keys(localStorage).flatMap(k=>{
   try{const rows=JSON.parse(localStorage.getItem(k)||"null");return Array.isArray(rows)?rows.filter(r=>r?.id===id):[]}catch{return []}
 }),receiptId);
 const receipts=await readReceipts();
 expect(receipts).toHaveLength(1);
 await page.evaluate(({key,pending})=>localStorage.setItem(key,pending!),{key,pending});
 await page.reload();
 await row.getByRole("button",{name:"去支付",exact:true}).click();
 await expect(modal).toContainText("已有钱包扣款凭证");
 await expect(modal.getByRole("button",{name:"扫码支付",exact:true})).toBeDisabled();
 await modal.getByRole("button",{name:"确认钱包模拟支付"}).click();
 await expect(modal).toContainText("模拟支付成功");
 expect(await readReceipts()).toEqual(receipts);
});


for(const refundCost of [false,true])test("platform ecology purchase requires qualified supplier and Shuomi approval before buyer acceptance · "+(refundCost?"refund cost closure":"normal delivery"),async({page,context})=>{
 test.setTimeout(120000);
 const base="/shuomi/#/workbench";
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("textbox",{name:/机构名称/}).fill("演示注册办理机构");
 await modal.getByRole("textbox",{name:/联系人及联系方式/}).fill("演示机构 supplier@example.test");
 await modal.getByRole("textbox",{name:/覆盖地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示注册服务");
 await modal.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 await modal.getByRole("button",{name:"模拟审核通过",exact:true}).click();
 await modal.getByRole("checkbox",{name:/我已阅读并同意合作规则/}).check();
 await modal.getByRole("button",{name:"确认签署协议"}).click();
 await expect(modal.getByRole("textbox",{name:/服务价格/})).toHaveCount(0);
 await expect(modal.getByRole("button",{name:"前往申请承接服务"})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")!).offer??null)).toBeNull();
 await modal.getByRole("button",{name:"关闭",exact:true}).click();
 await page.goto(base+"/my-supply/ecology");
 const qualificationWorkspace=page.locator("[data-my-supply]");
 await qualificationWorkspace.getByRole("button",{name:"申请承接服务",exact:true}).click();
 const application=qualificationWorkspace.getByRole("dialog",{name:"申请承接服务"});
 await application.getByRole("checkbox",{name:/中国公司注册/}).check();
 await application.getByLabel("服务能力及资质说明").fill("演示注册服务承接资格");
 await application.getByRole("button",{name:"确认价格并提交审核"}).click();
 await qualificationWorkspace.getByRole("dialog",{name:"申请记录"}).getByRole("button",{name:"关闭"}).click();
 const qualificationAdmin=await context.newPage();
 try{
  await qualificationAdmin.goto("/shuomi/admin/#ecosystem/services");
  const productRow=qualificationAdmin.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});
  await productRow.getByRole("button",{name:"配置",exact:true}).click();
  await qualificationAdmin.getByRole("tab",{name:"承接规则",exact:true}).click();
  await qualificationAdmin.locator('[data-eco-open-region="ecoEditRegionTarget"]').click();
  const regionPicker=qualificationAdmin.locator('[data-eco-region-picker="ecoEditRegionTargetDraft"]');
  await regionPicker.locator('[data-eco-country]').selectOption("CN");
  await regionPicker.locator('[data-eco-region-add]').click();
  await qualificationAdmin.locator('[data-eco-region-confirm="ecoEditRegionTarget"]').click();
  await expect(qualificationAdmin.locator("#ecoEditRegionTarget")).toHaveValue("CN");
  await qualificationAdmin.getByRole("tab",{name:"服务配置",exact:true}).click();
  await qualificationAdmin.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(qualificationAdmin,"周期与费用");await qualificationAdmin.getByLabel("费用包含范围及交付约定").fill("中国公司注册演示办理");
  await qualificationAdmin.getByRole("button",{name:"保存配置"}).click();
  await expect(productRow).toContainText("中国");
  await expect(qualificationAdmin.getByRole("dialog")).not.toBeVisible();
  await qualificationAdmin.locator('#nav [data-sub="ecologyQualifications"]').click();
  await expect(qualificationAdmin).toHaveURL(/#ecosystem\/ecologyQualifications$/);
  const review=qualificationAdmin.getByRole("row").filter({hasText:"中国公司注册"});
  await qualificationAdmin.getByLabel("承接资格状态").selectOption("已驳回");await expect(review).toHaveCount(0);
  await qualificationAdmin.getByRole("button",{name:"重置",exact:true}).click();await expect(review).toHaveCount(1);
  await qualificationAdmin.getByLabel("搜索承接资格").fill("不存在的承接资格");await qualificationAdmin.getByRole("button",{name:"确定",exact:true}).click();await expect(review).toHaveCount(0);
  await qualificationAdmin.getByRole("button",{name:"重置",exact:true}).click();await expect(review).toHaveCount(1);
  await review.getByRole("button",{name:"去审核"}).click();
  await qualificationAdmin.locator("#qualificationNote").fill("资质通过");
  await qualificationAdmin.locator("#qualificationRegionChecked").check();
  const locationPicker=qualificationAdmin.locator('[data-eco-region-picker="qualificationProviderLocation"]');
  await locationPicker.locator('[data-eco-region-search]').fill("义乌");
  await locationPicker.locator('[data-eco-region-add]').click();
  await expect(qualificationAdmin.locator("#qualificationProviderLocation")).toHaveValue("CN-ZJ-YIW");
  await qualificationAdmin.getByRole("button",{name:"审核通过",exact:true}).click();
  const qualification=qualificationWorkspace.getByRole("row").filter({hasText:"中国公司注册"});
  await expect(qualification).toContainText("已获授权");
  await qualification.getByRole("button",{name:"查看详情"}).click();
  const q=qualificationWorkspace.getByRole("dialog",{name:"承接服务详情"});
  await expect(q.getByRole("button",{name:"确认结算价"})).toHaveCount(0);
  await q.getByRole("button",{name:"暂停接单",exact:true}).click();
  await expect(qualification).toContainText("暂停接单");
  await q.getByRole("button",{name:"恢复接单",exact:true}).click();
  await expect(qualification).toContainText("已获授权");
  await q.getByRole("button",{name:"关闭"}).click();
 }finally{await qualificationAdmin.close()}
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 await modal.getByRole("button",{name:"填写资料",exact:true}).click();
 await page.evaluate(()=>sessionStorage.setItem("shuomi-demo-account-settings-SM-ENT-000001",JSON.stringify({name:"演示客户",country:"中国大陆",province:"浙江省",city:"义乌市"})));
 await expect(modal.getByRole("textbox",{name:/客户注册地/})).toHaveCount(0);
 await expect(modal.getByRole("combobox",{name:"国家",exact:true})).toHaveCount(0);
 await expect(modal.getByRole("textbox",{name:/服务办理地区/})).toHaveCount(0);
 await modal.getByRole("textbox",{name:/需求说明/}).fill("客户私密资料 DEMO-PRIVATE");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示客户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("buyer@example.test");
 await modal.getByRole("button",{name:"订单支付"}).click();
 await expect(modal).toContainText("待支付");
 const supplier=await context.newPage(),admin=await context.newPage();
 try{
  await supplier.goto(base+"/my-supply/ecology");
  const workspace=supplier.locator("[data-my-supply]");
  await workspace.getByRole("button",{name:"订单管理",exact:true}).click();
  await expect(workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button")).toHaveCount(6);
  await expect(workspace.getByRole("columnheader",{name:"下单时间",exact:true})).toBeVisible();
  await expect(workspace.getByRole("button",{name:"上一页",exact:true})).toBeDisabled();
  const row=workspace.getByRole("row").filter({hasText:"中国公司注册"});
  await expect(row).toHaveCount(0);
  await modal.getByRole("button",{name:"模拟支付成功",exact:true}).click();
  await expect(row).toHaveCount(0);
  await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");
  await admin.getByRole("button",{name:"核验办理资料"}).click();
  await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  const saleRow=admin.locator("#tablearea tbody tr");await expect(saleRow).toContainText("待服务商接单");await expect(saleRow).toContainText("尚未接单");await expect(saleRow.locator("[data-eco-sale-copy]")).toBeVisible();await saleRow.locator("[data-eco-sale-linked]").click();await expect(admin.getByRole("dialog",{name:"服务采购详情"})).toBeVisible();await admin.getByRole("button",{name:"关闭",exact:true}).click();await expect(row).toHaveCount(1);
  const qualKey="shuomi:ecology-qualification-demo-v1:SM-ENT-000001:admin";
  const orderKey="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0].serviceRegionCode,orderKey)).toBe("ANY");
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0].customerRegistrationRegion,orderKey)).toBe("CN-ZJ-YIW");
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0].customerMaterials.form.fields.some((f:{type:string})=>f.type==="registration"),orderKey)).toBe(false);
  // Historical orders retain their existing coverage restriction; new ones do not derive credentials from regions.
  await page.evaluate(({orderKey,qualKey})=>{const orders=JSON.parse(localStorage.getItem(orderKey)!);orders[0].serviceRegionCode="CN";localStorage.setItem(orderKey,JSON.stringify(orders));const quals=JSON.parse(localStorage.getItem(qualKey)!);quals[0].approvedRegionCode="CN";localStorage.setItem(qualKey,JSON.stringify(quals))},{orderKey,qualKey});
  const originalQualification=await page.evaluate(key=>localStorage.getItem(key)!,qualKey);
  await page.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key)!);rows[0].approvedRegionCode="US";localStorage.setItem(key,JSON.stringify(rows))},qualKey);
  await supplier.reload();
  await workspace.getByRole("button",{name:"订单管理",exact:true}).click();
  await expect(row).toHaveCount(0);
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  await admin.locator("#tablearea tbody tr").getByRole("button",{name:"派单管理"}).click();
  await expect(admin.getByRole("dialog")).toContainText("暂无符合资格的服务商");
  await expect(admin.getByRole("button",{name:"指定承接方",exact:true})).toHaveCount(0);
  await admin.getByRole("button",{name:"关闭",exact:true}).click();
  await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:qualKey,value:originalQualification});
  await supplier.reload();
  await workspace.getByRole("button",{name:"订单管理",exact:true}).click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("PO-DEMO-");
  await expect(row).toContainText("¥350.00");
  await expect(row).not.toContainText("¥500.00");
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const dispatchRow=admin.locator("#tablearea tbody tr");
  await dispatchRow.getByRole("button",{name:"派单管理"}).click();
  await expect(admin.getByRole("dialog")).toContainText("无地区优先");
  await admin.locator("#ecoDispatchNote").fill("核验客户注册地演示资料");
  await admin.locator("#ecoCustomerRegionVerify").click();
  await expect(admin.locator("#ecoDispatchError")).toContainText("请核对注册地资料");
  await admin.locator("#ecoCustomerRegionChecked").check();
  await admin.locator("#ecoCustomerRegionVerify").click();
  await dispatchRow.getByRole("button",{name:"派单管理"}).click();
  await expect(admin.getByRole("dialog")).toContainText("同城");
  await expect(admin.getByRole("dialog")).toContainText("已核验（演示）");
  await admin.locator("#ecoDispatchNote").fill("暂缓分配，等待平台核对");
  await admin.getByRole("button",{name:"暂停派单",exact:true}).click();
  await expect(dispatchRow).toContainText("暂停派单");
  await expect(row).toHaveCount(0);
  await dispatchRow.getByRole("button",{name:"派单管理"}).click();
  await expect(admin.getByRole("dialog")).toContainText("暂缓分配，等待平台核对");
  await admin.locator("#ecoDispatchNote").fill("核验承接资格后指定");
  await admin.getByRole("button",{name:"指定承接方",exact:true}).click();
  await expect(dispatchRow).toContainText("已指定待接单");
  await expect(row).toHaveCount(1);
  const reserved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]")[0].procurement);
  expect(reserved.assignee).toBeUndefined();
  expect(reserved.dispatchHistory.map((d:{mode:string})=>d.mode)).toEqual(["paused","reserved"]);const salesAdmin=await context.newPage();try{await salesAdmin.goto("/shuomi/admin/#ecosystem/serviceOrders");const sales=salesAdmin.locator("#tablearea tbody tr");await expect(sales).toContainText("待服务商接单");await expect(sales).toContainText("演示注册办理机构（待接单）");await salesAdmin.getByLabel("销售订单承接服务商筛选").selectOption({label:"演示注册办理机构（待接单）"});await expect(sales).toHaveCount(1);}finally{await salesAdmin.close()}
  await row.getByRole("button",{name:"接单",exact:true}).click();
  const detail=supplier.getByRole("dialog",{name:"供应记录详情"});
  await expect(detail).not.toContainText("buyer@example.test");
  await expect(detail).not.toContainText("DEMO-PRIVATE");
  await expect(detail).not.toContainText("¥500.00");
  await detail.getByRole("button",{name:"接单（演示）"}).click();
  await expect(row).toContainText("服务中");
  await expect(dispatchRow).toContainText("已承接");const acceptedAdmin=await context.newPage();try{await acceptedAdmin.goto("/shuomi/admin/#ecosystem/serviceOrders");const sales=acceptedAdmin.locator("#tablearea tbody tr");await expect(sales).toContainText("服务中");await expect(sales).toContainText("演示注册办理机构");await expect(sales).not.toContainText("待服务商接单");await expect(sales).not.toContainText("（待接单）");}finally{await acceptedAdmin.close()}
  await expect(dispatchRow.getByRole("button",{name:"派单管理"})).toHaveCount(0);
  if(refundCost){
   await modal.getByRole("button",{name:"申请售后",exact:true}).click();
   await modal.getByLabel("申请退款金额（元）").fill("500");
   await modal.getByLabel("服务售后原因",{exact:true}).selectOption("取消服务");
   await modal.getByLabel("售后原因",{exact:true}).fill("已接单但取消办理");
   await modal.getByRole("button",{name:"提交售后申请"}).click();
   await workspace.getByRole("button",{name:"售后管理",exact:true}).click();
   const afterRow=workspace.getByRole("table").getByRole("row").filter({hasText:"AF-DEMO-"});
   await expect(workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button")).toHaveCount(4);
   await expect(afterRow).toContainText("中国公司注册");await expect(afterRow).toContainText("全额退款");await expect(afterRow).toContainText("取消服务");
   await workspace.getByLabel("售后类型",{exact:true}).selectOption("部分退款");await expect(afterRow).toHaveCount(0);
   await workspace.getByLabel("售后类型",{exact:true}).selectOption("取消服务");await expect(afterRow).toHaveCount(1);
   await workspace.getByLabel("售后类型",{exact:true}).selectOption("");
   await expect(workspace.getByRole("button",{name:"上一页",exact:true})).toBeDisabled();
   await afterRow.getByRole("button",{name:"去处理"}).click();
   const panel=workspace.getByRole("region",{name:"供货售后处理"});
   await panel.getByLabel("处理说明").fill("已发生50元演示办理费用");
   await expect(panel.getByLabel("处理凭证（选填）")).toBeVisible();
   await panel.getByRole("button",{name:"同意售后"}).click();
   await expect(afterRow.getByRole("button",{name:"查看进度"})).toBeVisible();
   await admin.goto("/shuomi/admin/#finance/aftercare");
   const fr=admin.locator("#tablearea tbody tr");
   await fr.getByRole("button",{name:"去审核"}).click();
   await expect(admin.getByRole("dialog")).toContainText("取消服务");
   await admin.locator("#afterSupplier").fill("300");
   await admin.locator("#afterNote").fill("供应商保留50元已发生服务成本");
   await admin.getByRole("button",{name:"确认退款方案"}).click();
   await expect(fr).toContainText("待退款");
   await fr.getByRole("button",{name:"去退款"}).click();
   await admin.getByRole("button",{name:"确认模拟退款成功"}).click();
   await expect(modal).toContainText("已全额退款");
   await expect(afterRow).toContainText("¥300.00");await expect(afterRow.getByRole("button",{name:"查看详情"})).toBeVisible();
   await admin.goto("/shuomi/admin/#finance/settlement");
   await admin.locator("#settleDays").fill("0");
   await admin.locator("#settleNote").fill("验收专用：0天保障期");
   await admin.getByRole("button",{name:"确认演示协议"}).click();
   const orderKey="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin",ledgerKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin";
   const position=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").positions?.ecology?.[0],ledgerKey);
   await expect.poll(position).toMatchObject({heldCents:5000,availableCents:0,netCents:5000,reason:"全额退款，服务成本待核准"});
   await expect.poll(()=>page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)||"{}");return {days:v.terms?.ecology?.days,pending:!!v.command,error:v.error??null}},ledgerKey)).toEqual({days:0,pending:false,error:null});
   await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
   await admin.reload();
   await expect(admin.getByRole("heading",{name:"服务采购订单",exact:true})).toBeVisible();
   const refundedPurchase=admin.locator("#tablearea tbody tr");
   await expect(refundedPurchase).toHaveCount(1);
   await expect(refundedPurchase).toContainText("已关闭");
   await refundedPurchase.getByRole("button",{name:"查看",exact:true}).click();await admin.getByRole("tab",{name:"费用明细",exact:true}).click();await expect(admin.getByRole("tabpanel",{name:"费用明细"})).toContainText("¥50.00");await admin.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
   await refundedPurchase.getByRole("button",{name:"核准服务成本"}).click();
   await admin.locator("#ecoRefundDecisionNote").fill("已核验50元演示费用依据");
   await admin.getByRole("button",{name:"确认审核"}).click();
   await expect.poll(position).toMatchObject({heldCents:0,availableCents:5000,netCents:5000});
   await expect(admin.locator("#tablearea")).toContainText("成本已核准");
   await expect(admin.getByRole("button",{name:"核准服务成本"})).toHaveCount(0);
   const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]")[0],orderKey);
   expect(saved.commerce.fulfillment).toBe("pending");
   expect(saved.commerce.acceptedAt).toBeUndefined();
   expect(saved.procurement.costClosures).toHaveLength(1);
   await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
   await admin.getByRole("row").filter({hasText:"中国公司注册"}).getByRole("button",{name:"查看",exact:true}).click();
   const quality=admin.locator('[aria-label="履约质量统计"]');
   await expect(quality.locator("dd").nth(0)).toHaveText("1");
   await expect(quality.locator("dd").nth(1)).toHaveText("0");
   await expect(quality.locator("dd").nth(2)).toHaveText("1");
   await expect(quality.locator("dd").nth(3)).toHaveText("1/1（100.0%）");
   await expect(quality.locator("dd").nth(4)).toHaveText("暂无有效样本");
   await admin.locator("#qualificationClose").click();

   await admin.goto("/shuomi/admin/#finance/settlement");
   await admin.getByRole("button",{name:"确认本期模拟结算"}).click();
   await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").books?.ecology?.statements?.at(-1)?.payableCents,ledgerKey)).toBe(5000);
   return;
  }
  await row.getByRole("button",{name:"去处理",exact:true}).click();
  await expect(detail.getByRole("button",{name:"提交交付（演示）"})).toBeDisabled();
  await detail.getByLabel("补充资料要求").fill("请核对需求说明");
  await detail.getByRole("button",{name:"提交补充要求",exact:true}).click();
  await expect(row).toContainText("待补充资料");
  await admin.locator('#tablearea tbody tr').getByRole("button",{name:"审核补充要求"}).click();
  await admin.getByLabel("给客户的审核意见").fill("请补充办理需求");
  await admin.getByRole("checkbox",{name:"需求说明",exact:true}).check();
  await admin.getByRole("button",{name:"通知客户补充"}).click();
  await expect(modal).toContainText("待补充资料");
  const correction=modal.getByRole("region",{name:"客户办理资料"});
  await expect(correction.getByRole("textbox")).toHaveCount(1);
  await correction.getByRole("textbox").fill("第二版演示需求");
  await correction.getByRole("button",{name:"提交办理资料"}).click();
  await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");
  await admin.locator('#tablearea tbody tr').getByRole("button",{name:"核验办理资料"}).click();
  await admin.getByRole("button",{name:"审核通过",exact:true}).click();
  await expect(row).toContainText("服务中");
  await row.getByRole("button",{name:"去处理",exact:true}).click();
  await detail.getByRole("button",{name:"成果交付",exact:true}).click();
  await detail.getByLabel("交付成果说明").fill("第一次演示成果");
  await detail.getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(row).toContainText("待硕米审核");
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待验收/}).click();
  await expect(row).toHaveCount(1);
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待验收/}).click();
  await expect(modal.getByRole("button",{name:"确认验收（演示）"})).toHaveCount(0);
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const purchase=admin.locator("#tablearea tbody tr");
  await expect(purchase).toHaveCount(1);
  await purchase.getByRole("button",{name:"查看",exact:true}).click();await admin.getByRole("tab",{name:"费用明细",exact:true}).click();await expect(admin.getByRole("tabpanel",{name:"费用明细"})).toContainText("¥150.00");await admin.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
  await purchase.getByRole("button",{name:"审核交付"}).click();
  await expect(admin.getByRole("dialog")).toContainText("第一次演示成果");
  await admin.locator("#ecoDeliveryNote").fill("补充演示成果说明");
  await admin.getByRole("button",{name:"退回重做"}).click();
  await expect(row).toContainText("待重新交付");
  await row.getByRole("button",{name:"去处理",exact:true}).click();
  await detail.getByRole("button",{name:"成果交付",exact:true}).click();
  await expect(detail).toContainText("补充演示成果说明");
  await detail.getByLabel("交付成果说明").fill("第二次演示成果");
  await detail.getByRole("button",{name:"提交交付（演示）"}).click();
  await expect(purchase).toContainText("待硕米审核");
  await purchase.getByRole("button",{name:"审核交付"}).click();
  await admin.locator("#ecoDeliveryNote").fill("演示审核通过");
  await admin.getByRole("button",{name:"审核通过并交付"}).click();
  await expect(modal).toContainText("第二次演示成果");
  await expect(modal).not.toContainText("第一次演示成果");
  await modal.getByRole("button",{name:"退回整改",exact:true}).click();
  await modal.getByLabel("整改原因").fill("演示客户验收反馈");
  await modal.getByRole("button",{name:"提交整改要求"}).click();
  await expect(modal.getByRole("button",{name:"确认验收（演示）"})).toBeDisabled();
  await expect(purchase.getByRole("button",{name:"审核验收反馈"})).toHaveCount(0);await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");await admin.locator("#tablearea tbody tr").getByRole("button",{name:"审核验收反馈"}).click();
  await admin.getByLabel("审核意见").fill("请补充客户要求的演示成果");
  await admin.getByRole("button",{name:"退回服务商整改"}).click();
  await expect(row).toContainText("待重新交付");
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  await row.getByRole("button",{name:"去处理",exact:true}).click();
  await detail.getByRole("button",{name:"成果交付",exact:true}).click();
  await detail.getByLabel("交付成果说明").fill("第三次演示成果");
  await detail.getByRole("button",{name:"提交交付（演示）"}).click();
  await purchase.getByRole("button",{name:"审核交付"}).click();
  await admin.locator("#ecoDeliveryNote").fill("客户反馈整改通过");
  await admin.getByRole("button",{name:"审核通过并交付"}).click();
  await expect(modal).toContainText("第三次演示成果");
  await expect(row).toContainText("待客户验收");
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待验收/}).click();
  await expect(row).toHaveCount(1);
  await workspace.getByLabel("当前板块状态",{exact:true}).getByRole("button",{name:/待验收/}).click();
  await modal.getByRole("button",{name:"确认验收（演示）"}).click();
  await expect(row).toContainText("已完成");
  await expect(purchase).toContainText("已完成");
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]"));
  expect(saved).toHaveLength(1);
  expect(saved[0].procurement).toMatchObject({saleId:saved[0].id,supplierCents:35000,status:"已完成",assignee:{organizationId:"SM-ENT-000001",memberId:"admin",offerId:expect.stringMatching(/^ECO-QUAL-/)}});
  expect(saved[0].procurement.deliveries.map((d:{status:string})=>d.status)).toEqual(["已退回","已退回","已通过"]);
  expect(saved[0].commerce).toMatchObject({fulfillment:"completed",price:{supplierCents:35000,customerCents:50000,platformDifferenceCents:15000}});
  await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
  await admin.getByRole("row").filter({hasText:"中国公司注册"}).getByRole("button",{name:"查看",exact:true}).click();
  const quality=admin.locator('[aria-label="履约质量统计"]');
  await expect(quality).toContainText("已承接订单");
  await expect(quality.locator("dd").nth(0)).toHaveText("1");
  await expect(quality.locator("dd").nth(1)).toHaveText("1");
  await expect(quality.locator("dd").nth(3)).toHaveText("0/1（0.0%）");
  await expect(quality.locator("dd").nth(4)).toHaveText("0/1（0.0%）");
  await expect(quality.locator("dd").nth(6)).toContainText("不计算");
  // Exercise the current platform-defined service through settlement and wallet payout, not a legacy quote fixture.
  await admin.locator("#qualificationClose").click();
  const ledgerKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin",orderId=saved[0].id;
  const position=()=>page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)||"{}").positions?.ecology?.find((p:{orderId:string})=>p.orderId===id),{key:ledgerKey,id:orderId});
  await admin.goto("/shuomi/admin/#finance/settlement");
  await expect.poll(position).toMatchObject({netCents:35000,heldCents:35000,availableCents:0});
  await admin.locator("#settleDays").fill("0");
  await admin.locator("#settleNote").fill("标准生态服务验收：0天演示保障期");
  await admin.getByRole("button",{name:"确认演示协议"}).click();
  await expect.poll(()=>page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)||"{}");return {days:v.terms?.ecology?.days,pending:!!v.command,error:v.error??null}},ledgerKey)).toEqual({days:0,pending:false,error:null});
  await expect.poll(position).toMatchObject({netCents:35000,heldCents:0,availableCents:35000});
  await admin.getByRole("button",{name:"确认本期模拟结算"}).click();
  await expect(admin.locator("#tablearea")).toContainText("¥350.00");
  await expect(admin.locator("#tablearea")).toContainText("待申请提现");
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").books?.ecology?.statements?.at(-1)?.payableCents,ledgerKey)).toBe(35000);
  const settlementSale=admin.locator("[data-eco-settlement-sale]");await expect(settlementSale).toHaveCount(1);await expect(settlementSale).toContainText(orderId);await settlementSale.click();const settledSale=admin.getByRole("dialog",{name:"服务销售订单详情"});await expect(settledSale).toContainText(orderId);await settledSale.getByRole("button",{name:"查看关联采购",exact:true}).click();const settledPurchase=admin.getByRole("dialog",{name:"服务采购详情"});await expect(settledPurchase).toContainText("PO-"+orderId);await settledPurchase.getByRole("button",{name:"关闭",exact:true}).click();
  if(await detail.isVisible())await detail.getByRole("button",{name:"关闭",exact:true}).click();
  await workspace.getByRole("button",{name:"结算管理",exact:true}).click();
  const cards=workspace.getByLabel("当前板块状态",{exact:true});
  await expect(cards.getByRole("button")).toHaveCount(5);
  await expect(workspace.getByRole("columnheader",{name:"服务订单编号",exact:true})).toBeVisible();
  await expect(workspace.getByRole("columnheader",{name:"承接金额",exact:true})).toBeVisible();
  await expect(workspace.getByRole("button",{name:"上一页",exact:true})).toBeDisabled();
  await workspace.getByRole("button",{name:"售后扣减",exact:true}).click();
  await expect(workspace.getByRole("columnheader",{name:"扣减金额",exact:true})).toBeVisible();
  await workspace.getByLabel("搜索结算记录").fill("不存在的记录");
  await expect(cards.getByRole("button",{name:/可提现/}).locator("strong")).toHaveText("¥350.00");
  await cards.getByRole("button",{name:/可提现/}).click();
  await expect(workspace.getByLabel("搜索结算记录")).toHaveValue("");
  await expect(workspace.getByRole("columnheader",{name:"结算账单",exact:true})).toBeVisible();
  await expect(workspace.getByRole("button",{name:"查看账单",exact:true})).toBeVisible();
  await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
  const wd=workspace.getByRole("dialog",{name:"申请提现"});
  const walletKey="shuomi-showcase-plans-direct-purchases-v1";
  const walletCredits=()=>supplier.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").filter((r:{creditSource?:{kind:string}})=>r.creditSource?.kind==="ecology"),walletKey);
  const before=await walletCredits();
  await wd.getByRole("radio",{name:/提现到硕米钱包/}).check();
  await wd.getByRole("button",{name:"确认转入钱包"}).click();
  await expect(wd).not.toBeVisible();
  await expect.poll(async()=>(await walletCredits()).length).toBe(before.length+1);
  const credits=await walletCredits();expect(credits[0]).toMatchObject({amountCny:350,type:"收益转入钱包",creditSource:{kind:"ecology"}});
  await expect(admin.locator("#tablearea")).toContainText("已模拟到账");
  await expect(cards.getByRole("button",{name:/累计已到账/}).locator("strong")).toHaveText("¥350.00");
  await expect(workspace.getByRole("columnheader",{name:"提现编号",exact:true})).toBeVisible();
  await expect(cards.getByRole("button",{name:/可提现/}).locator("strong")).toHaveText("¥0.00");
  await workspace.getByRole("button",{name:"申请提现",exact:true}).click();
  await wd.getByRole("radio",{name:/提现到硕米钱包/}).check();
  await expect(wd.getByRole("button",{name:"确认转入钱包"})).toBeDisabled();
  await wd.getByRole("button",{name:"取消",exact:true}).click();
  expect(await walletCredits()).toEqual(credits);
  await modal.getByRole("button",{name:"关闭",exact:true}).click();await page.getByRole("button",{name:"生成联动验收案例",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]").filter((r:{id:string})=>r.id.startsWith("DEMO-ECO-REVIEW-")).length)).toBe(20);
  await expect.poll(()=>page.evaluate(k=>(JSON.parse(localStorage.getItem(k)||"{}").positions?.ecology??[]).filter((p:{orderId:string})=>p.orderId.startsWith("DEMO-ECO-REVIEW-")).length,ledgerKey)).toBe(0);
  await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");await admin.getByLabel("搜索服务订单").fill("DEMO-ECO-REVIEW-");await admin.locator("#ecoSaleApply").click();await expect(admin.locator("#tablearea .foot")).toContainText("共 20 条");await expect(admin.locator("#tablearea tbody tr")).toHaveCount(10);await admin.locator("#ecoSaleNext").click();await expect(admin.locator("#tablearea tbody tr")).toHaveCount(10);await expect(admin.locator("#ecoSaleNext")).toBeDisabled();await admin.locator("#ecoSalePrev").click();await expect(admin.locator("#ecoSalePrev")).toBeDisabled();
  await admin.goto("/shuomi/admin/#ecosystem/ecologyQualifications");await admin.getByRole("row").filter({hasText:"中国公司注册"}).getByRole("button",{name:"查看",exact:true}).click();await expect(quality.locator("dd").nth(0)).toHaveText("1");await expect(quality.locator("dd").nth(1)).toHaveText("1");await admin.locator("#qualificationClose").click();

 }finally{await supplier.close();await admin.close()}
});


for(const refund of [500,100,200])test("unassigned paid ecology purchase refund is platform responsibility · "+refund,async({page,context})=>{
 test.setTimeout(120000);
 await page.goto(root+"/market");
 const card=page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})});
 await card.getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("button",{name:"填写资料",exact:true}).click();
 await expect(modal.getByRole("textbox",{name:/服务办理地区/})).toHaveCount(0);
 await modal.getByRole("textbox",{name:/需求说明/}).fill("未接单退款演示");
 await modal.getByRole("textbox",{name:/联系人/}).fill("演示客户");
 await modal.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");
 await modal.getByRole("button",{name:"订单支付"}).click();
 await modal.getByRole("button",{name:"模拟支付成功",exact:true}).click();
 await modal.getByRole("button",{name:"申请售后",exact:true}).click();
 await modal.getByLabel("申请退款金额（元）").fill(String(refund));
 await modal.getByLabel("售后原因",{exact:true}).fill("尚未分配采购");
 await modal.getByRole("button",{name:"提交售后申请"}).click();
 const aftercareKey="shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin";
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1)?.status,aftercareKey)).toBe("admin_pending");
 const admin=await context.newPage();
 try{
  await admin.goto("/shuomi/admin/#finance/aftercare");
  const row=admin.locator("#tablearea tbody tr");
  await expect(row).toHaveCount(1);
  await row.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterAmount").fill(String(refund));
  await admin.locator("#afterSupplier").fill(String(Math.min(350,refund)));
  await admin.locator("#afterNote").fill("错误责任分配测试");
  await admin.getByRole("button",{name:"确认退款方案"}).click();
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1)?.adminError,aftercareKey)).toContain("未分配采购不得扣减供应商款项");
  await expect(row).toContainText("待平台审核");
  await row.getByRole("button",{name:"去审核"}).click();
  await admin.locator("#afterSupplier").fill("0");
  await admin.locator("#afterNote").fill("硕米承担未接单退款");
  await admin.getByRole("button",{name:"确认退款方案"}).click();
  await expect(row).toContainText("待退款");
  await row.getByRole("button",{name:"去退款"}).click();
  await admin.getByRole("button",{name:"确认模拟退款成功"}).click();
  await expect(modal).toContainText(refund===500?"已全额退款":"退款后待平台重新确认采购");
  await admin.goto("/shuomi/admin/#ecosystem/serviceProcurements");
  const purchase=admin.locator("#tablearea tbody tr");
  await expect(purchase).toContainText(refund===500?"已关闭":"退款后待重新确认采购");
  await expect(purchase).toContainText("尚未分配");
  await purchase.getByRole("button",{name:"查看",exact:true}).click();await admin.getByRole("tab",{name:"费用明细",exact:true}).click();const fees=admin.getByRole("tabpanel",{name:"费用明细"});const values=await fees.locator("dd").allTextContents();expect(values.slice(3,8)).toEqual(["¥"+refund.toFixed(2),"¥0.00","¥"+(500-refund).toFixed(2),"尚未分配","待分配"]);await admin.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
  if(refund===100){await purchase.getByRole("button",{name:"重新确认采购"}).click();await admin.locator("#ecoRefundDecisionNote").fill("剩余400元覆盖原350元供货价");await admin.getByRole("button",{name:"确认审核"}).click();await expect(purchase).not.toContainText("退款后待重新确认采购");await expect(purchase.getByRole("button",{name:"重新确认采购"})).toHaveCount(0);const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:SM-ENT-000001:admin")||"[]"));expect(saved).toHaveLength(1);expect(saved[0].procurement.refundReconfirmations).toHaveLength(1);expect(saved[0].procurement.supplierCents).toBe(35000);expect(saved[0].procurement.assignee).toBeUndefined();}else await expect(purchase.getByRole("button",{name:"重新确认采购"})).toHaveCount(0);
  const saleId=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").at(-1).source.id,aftercareKey);
  const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin")||"{}"));
  expect((ledger.positions?.ecology??[]).some((p:{orderId:string})=>p.orderId===saleId)).toBe(false);
  expect((ledger.books?.ecology?.lines??[]).some((p:{orderId:string})=>p.orderId===saleId)).toBe(false);
 }finally{await admin.close()}
});


test("fixed price service catalog filters and shows read-only details without historical quote actions",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(3);
 await expect(page.locator("#main")).not.toContainText("来源报价核价");
 await page.getByLabel("服务分类").selectOption("商标注册");
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(1);
 await expect(page.locator("#tablearea")).toContainText("中国商标注册");
 await page.locator("#tablearea").getByRole("button",{name:"查看",exact:true}).click();
 await expect(page.getByRole("dialog")).toContainText("shuomi-cn-trademark");
 await expect(page.getByRole("dialog")).toContainText("¥600.00");
 await expect(page.getByRole("dialog")).toContainText("¥350.00");
 await page.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
 await page.locator("#ecoProductReset").click();
 await expect(page.locator("#tablearea tbody tr")).toHaveCount(3);
 await expect(page.locator("#ecoQualificationLink")).toHaveCount(0);
 await page.locator('#nav [data-sub="ecologyQualifications"]').click();
 await expect(page).toHaveURL(/#ecosystem\/ecologyQualifications$/);
});


test("platform sale price and delisting update customer catalog without rewriting existing order",async({page,context})=>{
 const buyer=await context.newPage();try{
 await buyer.goto(root+"/market");const china=buyer.locator('article[class*="serviceCard"]').filter({has:buyer.getByRole("heading",{name:"中国公司注册",exact:true})});
 await china.getByRole("button",{name:"查看详情"}).click();const order=buyer.getByRole("dialog");await order.getByRole("button",{name:"填写资料",exact:true}).click();
 await expect(order.getByRole("textbox",{name:/服务办理地区/})).toHaveCount(0);await order.getByRole("textbox",{name:/需求说明/}).fill("历史价格保护");await order.getByRole("textbox",{name:/联系人/}).fill("演示用户");await order.getByRole("textbox",{name:/联系方式/}).fill("demo@example.test");await order.getByRole("button",{name:"订单支付"}).click();
 const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";await expect(buyer).toHaveURL(/\/services\/mine\?preview=1/);await expect.poll(()=>buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").length,key)).toBe(1);const before=await buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0],key);
 expect(before.commerce.price.customerCents).toBe(50000);expect(before.commerce.price.supplierCents).toBe(35000);
 await page.goto("/shuomi/admin/#ecosystem/services");const row=page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});await row.getByRole("button",{name:"配置",exact:true}).click();const dialog=page.getByRole("dialog");await dialog.getByLabel("客户销售价（元）").fill("550");await dialog.getByLabel("承接价（元）").fill("360");await dialog.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("费用包含范围及交付约定").fill("演示资料整理");await dialog.getByRole("button",{name:"保存配置"}).click();await expect(row).toContainText("¥550.00");await expect(row).toContainText("¥190.00");
 await buyer.goto(root+"/market");await expect(china).toContainText("¥550.00");
 await row.getByRole("button",{name:"配置",exact:true}).click();await dialog.getByLabel("销售状态").selectOption("off");await dialog.getByRole("button",{name:"保存配置"}).click();await expect(row).toContainText("已下架");await expect(china).toHaveCount(0);
 const after=await buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0],key);expect(after).toEqual(before);
 await row.getByRole("button",{name:"查看",exact:true}).click();await expect(dialog).toContainText("价格与销售状态变更记录");await expect(dialog).toContainText("¥500.00 → ¥550.00");await expect(dialog).toContainText("¥350.00 → ¥360.00");await expect(dialog).toContainText("已上架 → 已下架");
 }finally{await buyer.close()}
});


test("platform can publish an offline-arranged service without online provider enrollment",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");await page.getByRole("button",{name:"＋ 新增服务"}).click();const dialog=page.getByRole("dialog");
 await expect(dialog.locator(".eco-editor")).toBeVisible();await expect(dialog.locator(".eco-editor-preview")).toBeVisible();await page.setViewportSize({width:1440,height:900});const bounds=await dialog.boundingBox();expect(bounds!.width).toBeGreaterThan(1100);const formBox=await dialog.locator(".eco-editor-form").boundingBox(),previewBox=await dialog.locator(".eco-editor-preview").boundingBox();expect(previewBox!.x).toBeGreaterThan(formBox!.x+formBox!.width-2);await dialog.getByLabel("服务名称").fill("演示企业资料整理");await dialog.getByLabel("服务分类").selectOption("其他服务");await expect(dialog.locator("[data-eco-icon]")).toHaveCount(32);await expect(dialog.locator("[data-eco-color]")).toHaveCount(16);await dialog.getByLabel("搜索服务图标").fill("财税");await expect(dialog.locator("[data-eco-icon]:visible")).toHaveCount(1);await dialog.getByRole("button",{name:"选择财税服务图标",exact:true}).click();await dialog.getByRole("button",{name:"选择红色主题色",exact:true}).click();await expect(dialog.locator("#ecoDisplayIcon")).toHaveValue("tax");await expect(dialog.locator("#ecoDisplayColor")).toHaveValue("#EA5455");await dialog.getByLabel("搜索服务图标").clear();await dialog.getByLabel("客户销售价（元）").fill("300");await dialog.getByLabel("承接价（元）").fill("200");await expect(dialog.locator("#shuomiServiceDifference")).toHaveText("¥100.00");await expect(dialog.locator("#ecoMarginRate")).toHaveText("33.3%");await dialog.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(dialog,"服务介绍");await dialog.getByRole("textbox",{name:"服务介绍",exact:true}).fill("仅演示资料整理");await openDetailGroup(dialog,"服务要点");for(const [i,value] of ["资料核对","分类整理","文档交付"].entries())await dialog.getByRole("textbox",{name:"服务要点 "+(i+1),exact:true}).fill(value);await openDetailGroup(dialog,"服务范围");await dialog.getByLabel("服务详细介绍").fill("按约定整理演示资料");await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("办理周期").fill("3个工作日");await openDetailGroup(dialog,"服务标签");await dialog.getByRole("button",{name:"＋ 添加标签"}).click();await dialog.getByRole("textbox",{name:"服务标签 1",exact:true}).fill("资料整理");await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("费用不包含项").fill("演示第三方费用");await openDetailGroup(dialog,"办理流程与交付");await dialog.getByRole("button",{name:"＋ 添加流程",exact:true}).click();await dialog.getByRole("textbox",{name:"办理流程 1",exact:true}).fill("确认资料");await dialog.getByRole("button",{name:"＋ 添加流程",exact:true}).click();await dialog.getByRole("textbox",{name:"办理流程 2",exact:true}).fill("交付清单");await openDetailGroup(dialog,"办理流程与交付");await dialog.getByLabel("注意事项").fill("仅限演示");await openDetailGroup(dialog,"办理流程与交付");await dialog.getByLabel("交付标准").fill("交付整理后的清单");await openDetailGroup(dialog,"办理流程与交付");await dialog.getByLabel("售后规则").fill("按交付约定处理");await dialog.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("费用包含范围及交付约定").fill("演示资料清单");const preview=page.frameLocator("#ecoServicePreview");await expect(preview.locator('[data-ecology-editor-preview]')).toContainText("演示企业资料整理");await expect(preview.locator('article[class*="serviceCard"]')).toContainText("¥300.00");await expect(preview.locator('article[class*="serviceCard"] svg.lucide-calculator')).toHaveCount(1);await expect(preview.locator('article[class*="serviceCard"]')).not.toContainText("¥200.00");await openDetailGroup(dialog,"服务要点");await dialog.getByRole("button",{name:"＋ 添加要点"}).click();await dialog.getByRole("textbox",{name:"服务要点 4",exact:true}).fill("扩展要点");await preview.getByRole("button",{name:"查看详情",exact:true}).click();await expect(preview.locator('[data-ecology-editor-preview]')).toContainText("扩展要点");await openDetailGroup(dialog,"服务要点");await dialog.getByRole("button",{name:"移除服务要点 4"}).click();await openDetailGroup(dialog,"服务要点");await dialog.getByRole("button",{name:"＋ 添加要点"}).click();await dialog.getByRole("textbox",{name:"服务要点 4",exact:true}).fill("扩展要点");await dialog.getByRole("tab",{name:"客户资料配置",exact:true}).click();await dialog.getByRole("button",{name:"＋ 添加字段"}).click();await dialog.locator("[data-material-field=label]:visible").fill("企业名称");await dialog.getByRole("button",{name:"＋ 添加字段"}).click();await dialog.locator("[data-material-field=label]").nth(1).fill("办理类型");await dialog.locator("[data-material-field=type]").nth(1).selectOption("select");await dialog.locator("[data-material-field=options]:visible").fill("资料核对\n资料整理");await dialog.getByRole("button",{name:"预览客户表单"}).click();await expect(dialog.locator("#ecoMaterialPreviewArea")).toContainText("企业名称");await dialog.getByRole("button",{name:"保存并上架"}).click();
 const row=page.locator("#tablearea tbody tr").filter({hasText:"演示企业资料整理"});await expect(row).toContainText("已上架");await expect(row).toContainText("¥100.00");await expect(row).toContainText("暂无线上承接方");
 const buyer=await context.newPage();try{await buyer.goto(root+"/market");const card=buyer.locator('article[class*="serviceCard"]').filter({hasText:"演示企业资料整理"});await expect(card).toContainText("¥300.00");await expect(card.locator("svg.lucide-calculator")).toHaveCount(1);expect(await card.evaluate(el=>el.style.getPropertyValue("--accent"))).toBe("#EA5455");await expect(buyer.locator('article[class*="serviceCard"]')).toHaveCount(4);await expect(card.locator('[class*="points"] li')).toHaveCount(3);await expect(card).toContainText("资料核对");await expect(card).not.toContainText("¥200.00");await card.getByRole("button",{name:"查看详情"}).click();const detail=buyer.getByRole("dialog");for(const value of ["按约定整理演示资料","3个工作日","资料整理","演示第三方费用","确认资料","交付清单","仅限演示","演示资料清单","交付整理后的清单","按交付约定处理","扩展要点"])await expect(detail).toContainText(value);await detail.getByRole("button",{name:"关闭",exact:true}).click();await buyer.setViewportSize({width:1440,height:900});const dimensions=await buyer.locator('article[class*="serviceCard"]').evaluateAll(nodes=>nodes.map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})));expect(Math.max(...dimensions.map(v=>v.height))-Math.min(...dimensions.map(v=>v.height))).toBeLessThanOrEqual(1);
 await row.getByRole("button",{name:"配置",exact:true}).click();await dialog.getByLabel("销售状态").selectOption("off");await dialog.getByRole("button",{name:"保存配置"}).click();await expect(card).toHaveCount(0);
 await row.getByRole("button",{name:"配置",exact:true}).click();await dialog.getByLabel("销售状态").selectOption("on");await dialog.getByRole("button",{name:"保存配置"}).click();await expect(card).toContainText("¥300.00");
 await card.getByRole("button",{name:"查看详情"}).click();await buyer.getByRole("dialog").getByRole("button",{name:"填写资料",exact:true}).click();
 const request=buyer.getByRole("dialog");await expect(request.getByRole("textbox",{name:/服务办理地区|需求说明|联系人/})).toHaveCount(0);await request.getByRole("button",{name:"订单支付"}).click();await expect(request.getByRole("alert")).toContainText("请核对必填字段");await request.getByRole("textbox",{name:"企业名称 *",exact:true}).fill("演示甲公司");await request.getByRole("combobox",{name:"办理类型 *",exact:true}).selectOption("资料整理");await request.getByRole("button",{name:"订单支付"}).click();
 await expect(buyer).toHaveURL(/\/services\/mine\?preview=1/);
 const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";
 await expect.poll(()=>buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").length,key)).toBe(1);
 await buyer.getByRole("dialog").getByRole("button",{name:"模拟支付成功",exact:true}).click();
 await expect.poll(()=>buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]")[0]?.procurement?.status,key)).toBe("待接单");
 const stored=await buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]")[0],key);
 expect(stored.commerce.price).toMatchObject({customerCents:30000,supplierCents:20000});
 expect(stored.procurement).toMatchObject({saleId:stored.id,supplierCents:20000,serviceId:stored.serviceId});expect(stored.procurement.assignee).toBeUndefined();expect(stored.customerMaterials.status).toBe("待审核");expect(stored.customerMaterials.form.version).toBe(1);
 expect(stored.customerMaterials.form.fields.map((f:{label:string,type:string})=>[f.label,f.type])).toEqual([["企业名称","text"],["办理类型","select"]]);const material=buyer.locator("dialog[open]").getByRole("region",{name:"客户办理资料",exact:true});await expect(material).toHaveCount(1);await expect(material).toContainText("V1");const companyField=material.locator(`[data-material-field-id="${stored.customerMaterials.form.fields[0].id}"]`).getByRole("textbox");const typeField=material.locator(`[data-material-field-id="${stored.customerMaterials.form.fields[1].id}"]`).getByRole("combobox");await expect(material).toContainText("待审核");expect(stored.customerMaterials.answers[stored.customerMaterials.form.fields[0].id]).toBe("演示甲公司");
 await row.getByRole("button",{name:"配置",exact:true}).click();await expect(dialog.locator("#ecoDisplayIcon")).toHaveValue("tax");await expect(dialog.locator("#ecoDisplayColor")).toHaveValue("#EA5455");await dialog.getByRole("tab",{name:"客户资料配置",exact:true}).click();await dialog.getByRole("button",{name:"编辑字段 企业名称",exact:true}).click();await dialog.locator("[data-material-field=label]").first().fill("新版企业名称");await dialog.getByRole("button",{name:"保存配置"}).click();await expect(material).toContainText("待审核");expect(await buyer.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0].customerMaterials.form.version,key)).toBe(1);
 await page.goto("/shuomi/admin/#ecosystem/serviceProcurements");const purchase=page.locator("#tablearea tbody tr").filter({hasText:stored.id});await expect(purchase).toContainText("资料待审核");await expect(purchase.getByRole("button",{name:"派单管理"})).toHaveCount(0);await expect(purchase.getByRole("button",{name:"核验办理资料"})).toHaveCount(0);await page.goto("/shuomi/admin/#ecosystem/serviceOrders");const sale=page.locator("#tablearea tbody tr").filter({hasText:stored.id});await sale.getByRole("button",{name:"核验办理资料"}).click();await expect(dialog).toContainText("演示甲公司");await dialog.getByLabel("审核意见").fill("请补充企业名称");await dialog.locator("[data-eco-correction-field]").first().check();await dialog.getByRole("button",{name:"退回补充"}).click();await expect(material).toContainText("待补充");await expect(typeField).toHaveCount(0);await expect(companyField).toHaveValue("演示甲公司");await companyField.fill("演示乙公司");await material.getByRole("button",{name:"提交办理资料"}).click();await expect(sale).toContainText("审核中");await sale.getByRole("button",{name:"核验办理资料"}).click();await expect(dialog).toContainText("演示乙公司");await dialog.getByRole("button",{name:"审核通过",exact:true}).click();await expect(material).toContainText("已审核");await page.goto("/shuomi/admin/#ecosystem/serviceProcurements");await expect(purchase.getByRole("button",{name:"派单管理"})).toBeVisible();
 }finally{await buyer.close()}
});

test("platform category registry controls market labels, order and safe disabling",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/ecologyCategories");
 await expect(page.getByRole("heading",{name:"服务分类管理",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"＋ 新增分类"}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("分类名称").fill("财税服务");await dialog.getByLabel("展示排序").fill("1");await dialog.getByRole("button",{name:"保存分类"}).click();
 const row=page.locator("#tablearea tbody tr").filter({hasText:"财税服务"});await expect(row).toContainText("已启用");
 const buyer=await context.newPage();try{await buyer.goto(root+"/market");await expect(buyer.getByRole("button",{name:"财税服务 0",exact:true})).toBeVisible();
 await page.getByRole("tab",{name:"服务产品",exact:true}).click();
 await page.getByRole("button",{name:"＋ 新增服务"}).click();
 const category=dialog.getByLabel("服务分类",{exact:true});
 await expect(category).toHaveValue("");
 await expect(category.locator("option").filter({hasText:"财税服务"})).toHaveCount(1);
 await dialog.getByRole("button",{name:"保存并上架",exact:true}).click();
 await expect(dialog.locator("#ecoNewError")).toHaveText("请选择服务分类");
 await category.selectOption({label:"财税服务"});
 await dialog.getByRole("tab",{name:"承接规则",exact:true}).click();
 await dialog.getByRole("tab",{name:"服务配置",exact:true}).click();
 await expect(category.locator("option:checked")).toHaveText("财税服务");
 await dialog.getByRole("button",{name:"取消",exact:true}).click();
 const product=page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});
 await product.getByRole("button",{name:"配置",exact:true}).click();
 await expect(dialog.getByLabel("服务分类",{exact:true})).toHaveValue("公司注册");
 await dialog.getByLabel("服务分类",{exact:true}).selectOption({label:"财税服务"});
 await dialog.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(dialog,"周期与费用");await dialog.getByLabel("费用包含范围及交付约定").fill("分类联动验收");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(product).toContainText("财税服务");
 await expect(buyer.getByRole("button",{name:"财税服务 1",exact:true})).toBeVisible();
 await buyer.getByRole("button",{name:"财税服务 1",exact:true}).click();
 await expect(buyer.locator('article[class*="serviceCard"]')).toHaveCount(1);
 await expect(buyer.locator('article[class*="serviceCard"]')).toContainText("中国公司注册");
 await product.getByRole("button",{name:"配置",exact:true}).click();
 await dialog.getByLabel("服务分类",{exact:true}).selectOption("公司注册");
 await dialog.getByRole("button",{name:"保存配置"}).click();
 await expect(buyer.getByRole("button",{name:"财税服务 0",exact:true})).toBeVisible();
 await page.getByRole("tab",{name:"服务分类管理",exact:true}).click();
 const company=page.locator("#tablearea tbody tr").filter({hasText:"公司注册"});await expect(company.getByRole("button",{name:"删除",exact:true})).toBeDisabled();
 await company.getByRole("button",{name:"编辑",exact:true}).click();await dialog.getByLabel("分类名称").fill("企业设立");await dialog.getByRole("button",{name:"保存分类"}).click();await expect(buyer.getByRole("button",{name:"企业设立 2",exact:true})).toBeVisible();await buyer.getByRole("button",{name:"企业设立 2",exact:true}).click();await expect(buyer.locator('article[class*="serviceCard"]')).toHaveCount(2);
 const renamed=page.locator("#tablearea tbody tr").filter({hasText:"企业设立"});await renamed.getByRole("button",{name:"编辑",exact:true}).click();await dialog.getByLabel("分类状态").selectOption("off");await dialog.getByRole("button",{name:"保存分类"}).click();await expect(dialog.getByRole("alert")).toContainText("请先转移或下架");await dialog.getByRole("button",{name:"取消",exact:true}).click();
 await row.getByRole("button",{name:"编辑",exact:true}).click();await dialog.getByLabel("分类状态").selectOption("off");await dialog.getByRole("button",{name:"保存分类"}).click();await expect(buyer.getByRole("button",{name:"财税服务 0",exact:true})).toHaveCount(0);
 await page.getByRole("tab",{name:"服务产品",exact:true}).click();await page.getByRole("button",{name:"＋ 新增服务"}).click();await expect(dialog.getByLabel("服务分类").locator("option").filter({hasText:"财税服务"})).toHaveCount(0);await dialog.getByRole("button",{name:"取消",exact:true}).click();
 }finally{await buyer.close()}
});

test("legacy ecology review is explicitly historical and cannot publish new storefront products",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/ecologyExpansion");
 await expect(page.getByRole("heading",{name:"历史服务审核记录",exact:true})).toBeVisible();
 await expect(page.locator("#main")).toContainText("旧版自主报价和分类申请不再用于新增商品或发布");
 await expect(page.getByRole("button",{name:"确认核价发布",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"去核价",exact:true})).toHaveCount(0);
});

test("ecology editor uses four tabs and staged region choices without losing unsaved form data",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");
 await page.getByRole("button",{name:"＋ 新增服务"}).click();
 const editor=page.locator("#dialog");
 await expect(editor.locator('[data-eco-editor-tab]')).toHaveText(["服务配置","服务详情及交付","客户资料配置","承接规则"]);
 await expect(editor.locator("#ecoRulesPanel")).toBeHidden();
 await editor.getByLabel("服务名称").fill("未保存的测试服务");
 await editor.getByLabel("客户销售价（元）").fill("500");
 await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();
 await expect(editor.locator("#ecoDetailsPanel")).toBeVisible();
 await openDetailGroup(editor,"服务介绍");await editor.getByRole("textbox",{name:"服务介绍",exact:true}).fill("暂存服务介绍");
 await editor.getByRole("tab",{name:"承接规则",exact:true}).click();
 await expect(editor.locator("#ecoConfigPanel")).toBeHidden();
 await expect(editor.locator("#ecoRulesPanel")).toBeVisible();
 await expect(editor.locator("#ecoNewRegionTargetSummary")).toHaveText("不限地区");
 await editor.locator('[data-eco-open-region="ecoNewRegionTarget"]').click();
 const picker=editor.locator("#ecoNewRegionTargetPicker");
 const regions=picker.locator('[data-eco-region-picker="ecoNewRegionTargetDraft"]');
 await regions.locator('[data-eco-country]').selectOption("CN");
 await regions.locator('[data-eco-region-add]').click();
 await picker.getByRole("button",{name:"取消",exact:true}).click();
 await expect(editor.locator("#ecoNewRegionTarget")).toHaveValue("ANY");
 await editor.locator('[data-eco-open-region="ecoNewRegionTarget"]').click();
 await regions.locator('[data-eco-country]').selectOption("CN");
 await regions.locator('[data-eco-region-add]').click();
 await regions.locator('[data-eco-country]').selectOption("US");
 await regions.locator('[data-eco-region-add]').click();
 await picker.getByRole("button",{name:"确定地区",exact:true}).click();
 await expect(editor.locator("#ecoNewRegionTarget")).toHaveValue("CN,US");
 await expect(editor.locator("#ecoNewRegionTargetSummary")).toHaveText("中国、美国");
 await editor.locator("#ecoNewRegionPriority").selectOption("pool");
 await expect(editor.locator("[data-eco-expand-controls]")).toBeHidden();
 await editor.locator("#ecoNewRegionPriority").selectOption("customer");
 await editor.locator("#ecoNewRegionExpand").uncheck();
 await expect(editor.locator("[data-eco-wait-controls]")).toBeHidden();
 await editor.getByRole("tab",{name:"服务配置",exact:true}).click();
 await expect(editor.getByLabel("服务名称")).toHaveValue("未保存的测试服务");
 await expect(editor.getByLabel("客户销售价（元）")).toHaveValue("500");
 await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();
 await expect(editor.getByRole("textbox",{name:"服务介绍",exact:true})).toHaveValue("暂存服务介绍");
 await editor.getByRole("tab",{name:"承接规则",exact:true}).click();
 await expect(editor.locator("#ecoNewRegionTargetSummary")).toHaveText("中国、美国");
 await expect(editor.locator("#ecoNewRegionExpand")).not.toBeChecked();
 await editor.locator("#ecoNewClose").click();
 await expect(page.locator("#tablearea")).not.toContainText("未保存的测试服务");
});


test("supplier applies for a service with required credentials, then admin reviews and pauses access",async({page,context})=>{
 const base="/shuomi/#/workbench";
 await page.goto(base+"/services/join");
 await page.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 const modal=page.getByRole("dialog");
 await modal.getByRole("textbox",{name:/机构名称/}).fill("演示注册办理机构");
 await modal.getByRole("textbox",{name:/联系人及联系方式/}).fill("演示机构 supplier@example.test");
 await modal.getByRole("textbox",{name:/覆盖地区/}).fill("中国");
 await modal.getByRole("textbox",{name:/资质与服务能力说明/}).fill("演示注册服务");
 await modal.getByRole("button",{name:"提交入驻申请",exact:true}).click();
 await modal.getByRole("button",{name:"模拟审核通过",exact:true}).click();
 await modal.getByRole("checkbox",{name:/我已阅读并同意合作规则/}).check();
 await modal.getByRole("button",{name:"确认签署协议"}).click();
 await expect(modal.getByRole("textbox",{name:/服务价格/})).toHaveCount(0);
 await expect(modal.getByRole("button",{name:"前往申请承接服务"})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("shuomi:eco-demo-provider-v1:SM-ENT-000001:admin")!).offer??null)).toBeNull();
 await modal.getByRole("button",{name:"关闭",exact:true}).click();
 await page.goto(base+"/my-supply/ecology");
 const qualificationWorkspace=page.locator("[data-my-supply]");

 const admin=await context.newPage();try{
 await admin.goto("/shuomi/admin/#ecosystem/services");
 const us=admin.locator("#tablearea tbody tr").filter({hasText:"美国公司注册"});await us.getByRole("button",{name:"配置",exact:true}).click();await admin.getByRole("tab",{name:"承接规则",exact:true}).click();await admin.locator("#ecoEditRegionCredentialMode").selectOption("yes");await admin.locator("[data-cred-name]").fill("演示专项证明");await admin.locator("[data-cred-desc]").fill("仅测试所需的模拟资质");await admin.locator("[data-cred-expiry]").check();await admin.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(admin,"周期与费用");await admin.getByLabel("费用包含范围及交付约定").fill("演示交付");await admin.getByRole("button",{name:"保存配置"}).click();await expect(admin.locator("#dialog")).not.toBeVisible();
 await admin.locator('#nav [data-sub="ecologyQualifications"]').click();await expect(admin).toHaveURL(/#ecosystem\/ecologyQualifications$/);
 await expect(admin.getByRole("button",{name:"＋ 主动授权",exact:true})).toHaveCount(0);
 await page.reload();
 await qualificationWorkspace.getByRole("button",{name:"申请承接服务",exact:true}).click();
 const application=qualificationWorkspace.getByRole("dialog",{name:"申请承接服务"});
 await application.getByRole("checkbox",{name:/美国公司注册/}).check();
 await application.getByRole("checkbox",{name:"模拟添加演示专项证明凭证",exact:true}).check();
 await application.getByLabel("演示专项证明有效期（必填）").fill("2099-12-31");
 await application.getByLabel("服务能力及资质说明").fill("演示注册服务能力及专项资质");
 await application.getByRole("button",{name:"确认价格并提交审核"}).click();
 const history=qualificationWorkspace.getByRole("dialog",{name:"申请记录",exact:true});await expect(history).toContainText("待审核");
 await history.getByRole("button",{name:"关闭",exact:true}).click();
 await admin.reload();
 const row=admin.getByRole("row").filter({hasText:"美国公司注册"});
 await expect(row).toContainText("主动申请");await expect(row).toContainText("待审核");
 await row.getByRole("button",{name:"去审核"}).click();
 await admin.locator("#qualificationNote").fill("硕米核验专项资质");
 await admin.getByRole("button",{name:"审核通过",exact:true}).click();
 await expect(admin.getByRole("dialog")).toBeVisible();
 await admin.locator("#qualificationCredentialChecked").check();
 await admin.getByRole("button",{name:"审核通过",exact:true}).click();
 await expect(row).toContainText("可接单");
 const clientRow=qualificationWorkspace.getByRole("row").filter({hasText:"美国公司注册"});
 await expect(clientRow).toContainText("已获授权");
 await clientRow.getByRole("button",{name:"查看详情"}).click();
 const q=qualificationWorkspace.getByRole("dialog",{name:"承接服务详情"});
 await expect(q.getByRole("button",{name:"确认结算价"})).toHaveCount(0);
 await q.getByRole("button",{name:"暂停接单",exact:true}).click();await expect(clientRow).toContainText("暂停接单");
 await admin.reload();await row.getByRole("button",{name:"查看",exact:true}).click();await admin.locator("#qualificationNote").fill("平台暂停，等待核验");await admin.getByRole("button",{name:"暂停接单",exact:true}).click();
 await expect(q).toContainText("该资格由硕米暂停");await expect(q.getByRole("button",{name:"恢复接单",exact:true})).toHaveCount(0);
 await expect(admin.getByRole("button",{name:"＋ 主动授权",exact:true})).toHaveCount(0);
 }finally{await admin.close()}
});

test("existing ecology service detail tags can be reordered, saved and cleared across storefront and preview",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");
 const row=page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});
 await row.getByRole("button",{name:"配置",exact:true}).click();
 const editor=page.locator("#dialog");await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();
 await openDetailGroup(editor,"服务要点");await expect(editor.getByRole("textbox",{name:"服务要点 1",exact:true})).toHaveValue("注册方案咨询");
 await openDetailGroup(editor,"服务标签");while(await editor.getByRole("button",{name:"移除服务标签 1",exact:true}).count())await editor.getByRole("button",{name:"移除服务标签 1",exact:true}).click();
 await openDetailGroup(editor,"服务范围");await editor.getByLabel("服务详细介绍").fill("原有服务范围验收");
 await openDetailGroup(editor,"周期与费用");await editor.getByLabel("办理周期").fill("演示周期");
 await openDetailGroup(editor,"周期与费用");await editor.getByLabel("费用包含范围及交付约定").fill("演示包含项");
 await openDetailGroup(editor,"周期与费用");await editor.getByLabel("费用不包含项").fill("演示排除项");
 await openDetailGroup(editor,"办理流程与交付");while(await editor.getByRole("button",{name:"移除办理流程 1",exact:true}).count())await editor.getByRole("button",{name:"移除办理流程 1",exact:true}).click();await editor.getByRole("button",{name:"＋ 添加流程",exact:true}).click();await editor.getByRole("textbox",{name:"办理流程 1",exact:true}).fill("资料确认");await editor.getByRole("button",{name:"＋ 添加流程",exact:true}).click();await editor.getByRole("textbox",{name:"办理流程 2",exact:true}).fill("办理交付");
 await openDetailGroup(editor,"办理流程与交付");await editor.getByLabel("交付标准").fill("演示交付");
 await openDetailGroup(editor,"服务标签");await editor.getByRole("button",{name:"＋ 添加标签"}).click();
 await editor.getByRole("textbox",{name:"服务标签 1",exact:true}).fill("标签甲");
 await openDetailGroup(editor,"服务标签");await editor.getByRole("button",{name:"＋ 添加标签"}).click();
 await editor.getByRole("textbox",{name:"服务标签 2",exact:true}).fill("标签乙");
 await editor.getByRole("button",{name:"上移服务标签 2"}).click();
 await expect(editor.getByRole("textbox",{name:"服务标签 1",exact:true})).toHaveValue("标签乙");
 const preview=page.frameLocator("#ecoServicePreview");await expect(preview.locator('[aria-label="服务标签"] span')).toHaveText(["标签乙","标签甲"]);
 await preview.getByRole("button",{name:"查看详情",exact:true}).click();
 await expect(preview.locator('[data-ecology-editor-preview]')).toContainText("原有服务范围验收");
 await expect(preview.locator('[data-ecology-editor-preview]')).toContainText("办理交付");
 await expect(preview.getByRole("button",{name:"填写资料",exact:true})).toBeDisabled();
 await editor.getByRole("button",{name:"保存配置"}).click();
 await expect(editor).not.toBeVisible();
 const buyer=await context.newPage();try{
 await buyer.goto(root+"/market");
 const card=buyer.locator('article[class*="serviceCard"]').filter({hasText:"中国公司注册"});
 await expect(card.locator('[aria-label="服务标签"] span')).toHaveText(["标签乙","标签甲"]);
 await card.getByRole("button",{name:"查看详情",exact:true}).click();
 const detail=buyer.getByRole("dialog");await expect(detail).toContainText("原有服务范围验收");await expect(detail).toContainText("演示排除项");await expect(detail).toContainText("演示交付");await expect(detail).not.toContainText("专业服务");
 await row.getByRole("button",{name:"配置",exact:true}).click();await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();
 await openDetailGroup(editor,"服务标签");await expect(editor.getByRole("textbox",{name:"服务标签 1",exact:true})).toHaveValue("标签乙");
 await editor.getByRole("button",{name:"移除服务标签 1"}).click();await editor.getByRole("button",{name:"移除服务标签 1"}).click();
 await openDetailGroup(editor,"周期与费用");await editor.getByLabel("费用不包含项").clear();await editor.getByRole("button",{name:"保存配置"}).click();await expect(editor).not.toBeVisible();
 await buyer.reload();await expect(card.locator('[aria-label="服务标签"]')).toHaveCount(0);
 await card.getByRole("button",{name:"查看详情",exact:true}).click();await expect(buyer.getByRole("dialog").getByRole("heading",{name:"费用不包含项",exact:true})).toHaveCount(0);
 }finally{await buyer.close()}
});


test("unpaid service material changes preserve one order and cancellation never produces procurement or payment",async({page})=>{
 await page.goto(root+"/market");await page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})}).getByRole("button",{name:"查看详情"}).click();
 const modal=page.getByRole("dialog");await modal.getByRole("button",{name:"填写资料",exact:true}).click();await modal.getByLabel("需求说明").fill("初始演示需求");await modal.getByLabel("联系人").fill("演示客户");await modal.getByLabel("联系方式").fill("demo@example.test");await modal.getByRole("button",{name:"订单支付",exact:true}).click();
 const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").length,key)).toBe(1);const id=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0].id,key);
 await modal.getByRole("button",{name:"修改办理资料",exact:true}).click();await modal.getByRole("region",{name:"客户办理资料"}).getByRole("textbox",{name:/需求说明/}).fill("修改后的演示需求");await modal.getByRole("button",{name:"保存修改",exact:true}).click();await expect(modal).toContainText("修改后的演示需求");await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0].customerMaterials.answers["mf-legacy-details"],key)).toBe("修改后的演示需求");
 await modal.getByRole("button",{name:"取消订单",exact:true}).click();await modal.getByRole("button",{name:"确认取消订单",exact:true}).click();await expect(modal).toContainText("订单已取消");await expect(modal.getByRole("button",{name:"模拟支付成功",exact:true})).toHaveCount(0);const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({id,status:"已取消",commerce:{paid:false}});expect(rows[0].procurement).toBeUndefined();expect(rows[0].commerce.payment).toBeUndefined();
});


test("explicit review scenarios can be generated without wallet debit and reset without touching other orders",async({page})=>{
 await page.goto(root+"/mine");const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";await page.getByRole("button",{name:"生成联动验收案例",exact:true}).click();await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").filter((r:{id:string})=>r.id.startsWith("DEMO-ECO-REVIEW-")).length,key)).toBeGreaterThanOrEqual(6);
 const rows=page.locator('[class*="recordRow"]');await expect(rows.filter({hasText:"DEMO-ECO-REVIEW-wallet-low"})).toBeVisible();await rows.filter({hasText:"DEMO-ECO-REVIEW-wallet-low"}).getByRole("button",{name:"去支付",exact:true}).click();await page.getByRole("dialog").getByRole("button",{name:"钱包支付",exact:true}).click();await expect(page.getByRole("dialog")).toContainText("验收专用余额不足");await expect(page.getByRole("dialog").getByRole("button",{name:"确认钱包模拟支付"})).toBeDisabled();await page.getByRole("dialog").getByRole("button",{name:"扫码支付",exact:true}).click();await expect(page.getByRole("dialog").getByRole("button",{name:"模拟支付成功",exact:true})).toBeEnabled();await page.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();await expect(rows.filter({hasText:"DEMO-ECO-REVIEW-payment-failed"})).toBeVisible();await rows.filter({hasText:"DEMO-ECO-REVIEW-payment-failed"}).getByRole("button",{name:"去支付",exact:true}).click();const modal=page.getByRole("dialog");await expect(modal.getByRole("button",{name:"钱包支付",exact:true})).toHaveCount(0);await modal.getByRole("button",{name:"关闭",exact:true}).click();await page.getByRole("button",{name:"重置验收案例",exact:true}).click();await page.getByRole("button",{name:"确认重置",exact:true}).click();await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").filter((r:{id:string})=>r.id.startsWith("DEMO-ECO-REVIEW-")).length,key)).toBe(0);await expect(rows).toHaveCount(4);
});


test("historical unpaid order opens original materials and saves without replacing transaction",async({page})=>{
 await page.goto(root+"/market");await page.locator('article[class*="serviceCard"]').filter({has:page.getByRole("heading",{name:"中国公司注册",exact:true})}).getByRole("button",{name:"查看详情"}).click();const modal=page.getByRole("dialog");await modal.getByRole("button",{name:"填写资料",exact:true}).click();await modal.getByLabel("需求说明").fill("原办理需求");await modal.getByLabel("联系人").fill("演示客户");await modal.getByLabel("联系方式").fill("demo@example.test");await modal.getByRole("button",{name:"订单支付",exact:true}).click();const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]").length,key)).toBe(1);const id=await page.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k)!);const r=rows[0];delete r.customerMaterials;r.detail="旧版需求";r.contact="旧版演示联系人";localStorage.setItem(k,JSON.stringify(rows));return r.id},key);await page.reload();await page.locator('[class*="recordRow"]').filter({hasText:id}).getByRole("button",{name:"去支付"}).click();await modal.getByRole("button",{name:"修改办理资料"}).click();const region=modal.getByRole("region",{name:"客户办理资料"});await expect(region.getByRole("textbox",{name:/需求说明/})).toHaveValue("旧版需求");await region.getByRole("textbox",{name:/需求说明/}).fill("旧版需求已补充");await region.getByRole("button",{name:"保存修改"}).click();await expect(modal).toContainText("资料已保存，可继续支付");await expect.poll(()=>page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)||"[]").find((r:{id:string})=>r.id===id)?.customerMaterials?.answers?.["mf-historical-detail"],{key,id})).toBe("旧版需求已补充");const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({id,status:"待支付",commerce:{paid:false}});await modal.getByRole("button",{name:"模拟支付成功",exact:true}).click();await expect(modal).toContainText("审核中");await expect(modal).toContainText("旧版需求已补充");
});


test("generated refund scenarios use real local aftercare commands and remain excluded from operating dashboard",async({page,context})=>{
 test.setTimeout(120000);await page.goto(root+"/mine");await page.getByRole("button",{name:"生成联动验收案例",exact:true}).click();const key="shuomi:eco-demo-requests-v2:SM-ENT-000001:admin";const ids=["DEMO-ECO-REVIEW-partial-refund","DEMO-ECO-REVIEW-full-refund"];const admin=await context.newPage();try{
 for(const [i,id] of ids.entries()){
 const record=page.locator('[class*="recordRow"]').filter({hasText:id});await expect(record).toBeVisible();const cents=await page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)!).find((r:{id:string})=>r.id===id).commerce.price.customerCents,{key,id});const amount=i===0?Math.floor(cents/200):cents/100;await record.getByRole("button",{name:"查看进度",exact:true}).click();const modal=page.getByRole("dialog");await modal.getByRole("button",{name:"申请售后",exact:true}).click();await modal.getByLabel("申请退款金额（元）").fill(String(amount));await modal.getByLabel("售后原因",{exact:true}).fill("验收案例退款测试");await modal.getByRole("button",{name:"提交售后申请"}).click();await expect(modal).toContainText("售后处理中");await admin.goto("/shuomi/admin/#finance/aftercare");const row=admin.locator("#tablearea tbody tr").filter({hasText:id});await expect(row).toHaveCount(1);await row.getByRole("button",{name:"去审核"}).click();const after=admin.getByRole("dialog",{name:"售后详情"});await expect(after).not.toContainText("退货运单");await after.getByRole("button",{name:"查看关联销售订单",exact:true}).click();const linkedSale=admin.getByRole("dialog",{name:"服务销售订单详情"});await expect(linkedSale).toContainText(id);await expect(linkedSale.getByRole("tab",{name:"资金明细",exact:true})).toBeVisible();await linkedSale.getByRole("tab",{name:"资金明细",exact:true}).click();await expect(linkedSale.getByRole("tabpanel",{name:"资金明细"})).toBeVisible();await linkedSale.locator("[data-eco-sale-aftercare]").click();await expect(after).toBeVisible();await admin.locator("#afterAmount").fill(String(amount));await admin.locator("#afterSupplier").fill("0");await admin.locator("#afterNote").fill("验收案例模拟退款");await admin.getByRole("button",{name:"确认退款方案"}).click();await expect(row).toContainText("待退款");await row.getByRole("button",{name:"去退款"}).click();await admin.getByRole("button",{name:"确认模拟退款成功"}).click();await expect(modal).toContainText(i===0?"退款后待平台重新确认采购":"已全额退款");await modal.getByRole("button",{name:"关闭",exact:true}).click();await admin.goto("/shuomi/admin/#ecosystem/serviceOrders");await admin.getByLabel("搜索服务订单").fill(id);await admin.locator("#ecoSaleApply").click();const sale=admin.locator("#tablearea tbody tr");await expect(sale).toHaveCount(1);await expect(sale).toContainText(i===0?"退款后待重新确认采购":"已退款");await expect(sale).not.toContainText("待服务商接单");
 }
 await admin.goto("/shuomi/admin/#dashboard");await expect(admin.locator('[data-dashboard-section="serviceOrders"] b')).toHaveText("0");await expect(admin.locator('[data-dashboard-section="serviceProcurements"] strong')).toHaveText("0");
 }finally{await admin.close()}
});


test("built-in ecology products have distinct material forms and preserve approved prices",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");const buyer=await context.newPage();try{await buyer.goto(root+"/market");for(const [name,price,label] of [["中国公司注册","¥500.00","拟注册企业名称"],["美国公司注册","¥800.00","拟注册英文公司名称"],["中国商标注册","¥600.00","拟申请商标名称"]]){const row=page.locator("#tablearea tbody tr").filter({hasText:name});await expect(row).toContainText(price);await expect(row).toContainText("¥350.00");await row.getByRole("button",{name:"配置",exact:true}).click();const adminDialog=page.getByRole("dialog");await adminDialog.getByRole("tab",{name:"客户资料配置",exact:true}).click();await expect(adminDialog.getByRole("button",{name:"编辑字段 "+label,exact:true})).toBeVisible();await adminDialog.getByRole("button",{name:"取消",exact:true}).click();const card=buyer.locator('article[class*="serviceCard"]').filter({has:buyer.getByRole("heading",{name,exact:true})});await expect(card).toContainText(price);await card.getByRole("button",{name:"查看详情"}).click();const modal=buyer.getByRole("dialog");await modal.getByRole("button",{name:"填写资料",exact:true}).click();await expect(modal.getByRole("textbox",{name:label,exact:false})).toBeVisible();await modal.getByRole("button",{name:"返回详情"}).click();await modal.getByRole("button",{name:"关闭",exact:true}).click();}}finally{await buyer.close()}
});


test("service detail accordion opens one section at a time and retains unsaved values",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");const row=page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});await row.getByRole("button",{name:"配置",exact:true}).click();const editor=page.getByRole("dialog");await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();const panel=editor.locator("#ecoDetailsPanel"),buttons=panel.locator(".eco-detail-toggle");await expect(buttons).toHaveCount(6);await expect(panel.locator('[aria-expanded="true"]')).toHaveCount(1);await expect(panel.getByRole("button",{name:"服务介绍",exact:true})).toHaveAttribute("aria-expanded","true");await editor.getByRole("textbox",{name:"服务介绍",exact:true}).fill("折叠状态验收");await openDetailGroup(editor,"服务标签");await expect(editor.getByRole("textbox",{name:"服务介绍",exact:true})).toBeHidden();await expect(panel.locator('[aria-expanded="true"]')).toHaveCount(1);await editor.getByRole("button",{name:"服务标签",exact:true}).click();await expect(panel.locator('[aria-expanded="true"]')).toHaveCount(1);await openDetailGroup(editor,"周期与费用");await editor.getByLabel("费用包含范围及交付约定").clear();await openDetailGroup(editor,"服务范围");await editor.getByRole("button",{name:"保存配置"}).click();await expect(editor.getByRole("button",{name:"周期与费用",exact:true})).toHaveAttribute("aria-expanded","true");await expect(editor.getByLabel("费用包含范围及交付约定")).toBeFocused();await editor.getByLabel("费用包含范围及交付约定").fill("折叠保存验收");await openDetailGroup(editor,"服务介绍");await expect(editor.getByRole("textbox",{name:"服务介绍",exact:true})).toHaveValue("折叠状态验收");await editor.getByRole("button",{name:"保存配置"}).click();await expect(editor).toBeHidden();await row.getByRole("button",{name:"配置",exact:true}).click();await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await expect(editor.getByRole("textbox",{name:"服务介绍",exact:true})).toHaveValue("折叠状态验收");await openDetailGroup(editor,"周期与费用");await expect(editor.getByLabel("费用包含范围及交付约定")).toHaveValue("折叠保存验收");await editor.getByRole("button",{name:"取消",exact:true}).click();
});


test("ecology workflow edits one row per step, persists ordering, and updates buyer detail",async({page,context})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");const row=page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"});await row.getByRole("button",{name:"配置",exact:true}).click();const editor=page.getByRole("dialog");await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(editor,"办理流程与交付");const group=editor.getByRole("group",{name:"办理流程",exact:true});await expect(group.getByRole("textbox")).toHaveCount(5);await expect(group.getByRole("textbox",{name:"办理流程 1",exact:true})).toHaveValue("填写办理资料");await group.getByRole("button",{name:"＋ 添加流程",exact:true}).click();await group.getByRole("textbox",{name:"办理流程 6",exact:true}).fill("演示最终回访");await group.getByRole("button",{name:"上移办理流程 6",exact:true}).click();await expect(group.getByRole("textbox",{name:"办理流程 5",exact:true})).toHaveValue("演示最终回访");await group.getByRole("button",{name:"移除办理流程 6",exact:true}).click();await openDetailGroup(editor,"服务介绍");await openDetailGroup(editor,"办理流程与交付");await expect(group.getByRole("textbox",{name:"办理流程 5",exact:true})).toHaveValue("演示最终回访");await editor.getByRole("button",{name:"保存配置"}).click();await expect(editor).toBeHidden();await row.getByRole("button",{name:"配置",exact:true}).click();await editor.getByRole("tab",{name:"服务详情及交付",exact:true}).click();await openDetailGroup(editor,"办理流程与交付");await expect(group.getByRole("textbox")).toHaveCount(5);await expect(group.getByRole("textbox",{name:"办理流程 5",exact:true})).toHaveValue("演示最终回访");await editor.getByRole("button",{name:"取消",exact:true}).click();const buyer=await context.newPage();try{await buyer.goto(root+"/market");await buyer.locator('article[class*="serviceCard"]').filter({has:buyer.getByRole("heading",{name:"中国公司注册",exact:true})}).getByRole("button",{name:"查看详情"}).click();const workflow=buyer.getByRole("dialog").getByRole("list",{name:"办理流程步骤",exact:true});const items=workflow.getByRole("listitem");await expect(items).toHaveCount(5);await expect(items.first()).toHaveText("1填写办理资料");await expect(items.last()).toHaveText("5演示最终回访");await expect(items.first().locator("span").first()).toHaveCSS("border-radius","50%");const positions=await items.evaluateAll(rows=>rows.map(r=>r.getBoundingClientRect().top));expect(positions.every((y,i)=>i===0||y>positions[i-1])).toBe(true);}finally{await buyer.close()}
});


test("ecology catalog removes the dispatch-only field without removing actual business data",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/services");await page.locator("#tablearea tbody tr").filter({hasText:"中国公司注册"}).getByRole("button",{name:"配置",exact:true}).click();const dialog=page.getByRole("dialog");await dialog.getByRole("tab",{name:"客户资料配置",exact:true}).click();await expect(dialog.locator("#ecoMaterialStats")).toContainText("9 个字段");await expect(dialog.locator("#ecoMaterialFieldRows")).not.toContainText("客户注册地");await expect(dialog.locator("#ecoMaterialFieldRows")).toContainText("拟注册城市");const add=dialog.locator("#ecoMaterialAdd"),preview=dialog.locator("#ecoMaterialPreview"),stats=dialog.locator("#ecoMaterialStats");await expect(add).toBeVisible();await expect(preview).toBeVisible();const [a,p,s]=await Promise.all([add.boundingBox(),preview.boundingBox(),stats.boundingBox()]);expect(a&&p&&s).toBeTruthy();expect(Math.abs(a!.y-p!.y)).toBeLessThan(1);expect(Math.abs(a!.height-p!.height)).toBeLessThan(1);expect(p!.x-a!.x-a!.width).toBeGreaterThanOrEqual(7);expect(p!.x-a!.x-a!.width).toBeLessThanOrEqual(9);expect(a!.x).toBeGreaterThanOrEqual(s!.x+s!.width);await add.click();await expect(dialog.locator('[data-material-field="type"]:visible option[value="registration"]')).toHaveCount(0);
});


test("qualification review has a focused table and archived history without demo guidance",async({page})=>{
 await page.goto("/shuomi/admin/#ecosystem/ecologyQualifications");await expect(page.getByRole("heading",{name:"服务承接审核",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"服务商所在地",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"产品要求地区",exact:true})).toHaveCount(0);await expect(page.getByRole("columnheader",{name:"可承接地区",exact:true})).toHaveCount(0);await expect(page.getByLabel("服务商所在地筛选")).toBeVisible();await expect(page.getByRole("button",{name:"演示操作指引",exact:true})).toHaveCount(0);await expect(page.getByRole("button",{name:"＋ 主动授权",exact:true})).toHaveCount(0);await page.getByRole("button",{name:"历史记录",exact:true}).click();await expect(page.getByRole("heading",{name:"历史服务审核记录",exact:true})).toBeVisible();await page.getByRole("button",{name:"返回承接审核",exact:true}).click();await expect(page.getByRole("heading",{name:"服务承接审核",exact:true})).toBeVisible();
});


test("sales order management uses scoped orders and customer-side review entry points",async({page})=>{await page.goto("/shuomi/admin/#ecosystem/serviceOrders");await expect(page.getByRole("heading",{name:"订单管理",exact:true})).toBeVisible();await expect(page.getByRole("tab",{name:"销售订单",exact:true})).toHaveAttribute("aria-selected","true");await expect(page.getByRole("columnheader",{name:"订单金额",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"实付金额",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"购买客户组织",exact:true})).toBeVisible();await expect(page.getByLabel("订单状态",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"查看服务采购",exact:true})).toHaveCount(0);await expect(page.getByRole("button",{name:"查看服务结算",exact:true})).toHaveCount(0);await expect(page.getByRole("button",{name:"查看售后管理",exact:true})).toHaveCount(0)});


test("ecology orders share one navigation entry with two independent tabs",async({page})=>{await page.goto("/shuomi/admin/#ecosystem/serviceOrders");await expect(page.locator('#nav [data-sub="serviceOrders"]')).toHaveText("订单管理");await expect(page.locator('#nav [data-sub="serviceProcurements"]')).toHaveCount(0);await page.getByRole("tab",{name:"采购订单",exact:true}).click();await expect(page).toHaveURL(/#ecosystem\/serviceProcurements$/);await expect(page.getByRole("tab",{name:"采购订单",exact:true})).toHaveAttribute("aria-selected","true");await expect(page.getByRole("columnheader",{name:"承接服务商",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"承接金额",exact:true})).toBeVisible();await expect(page.getByRole("columnheader",{name:"净差额",exact:true})).toHaveCount(0);await expect(page.getByLabel("承接服务商筛选")).toBeVisible();await page.getByRole("tab",{name:"销售订单",exact:true}).click();await expect(page).toHaveURL(/#ecosystem\/serviceOrders$/);await expect(page.getByRole("columnheader",{name:"实付金额",exact:true})).toBeVisible()});


test("empty local qualification workspace can load scoped interactive demo applications without overwriting history",async({page,context})=>{
 const key="shuomi:ecology-qualification-demo-v1:SM-ENT-000001:admin";
 const route="/shuomi/admin/#ecosystem/ecologyQualifications";
 await page.goto(route);
 await expect(page.locator("[data-eco-qual]")).toHaveCount(0);
 await page.getByRole("button",{name:"载入演示数据",exact:true}).click();
 await expect(page.locator("[data-eco-qual]")).toHaveCount(5);
 await expect(page.locator("#main")).toContainText("承接审核演示服务商（模拟）");
 await expect(page.locator("#main")).toContainText("待审核 1");
 await expect(page.getByRole("button",{name:"载入演示数据",exact:true})).toHaveCount(0);
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
 const before=await read();
 expect(before.map((r:{status:string})=>r.status).sort()).toEqual(["待审核","待确认结算价","可接单","已驳回","已驳回"].sort());
 expect(new Set(before.filter((r:{status:string})=>r.status!=="已驳回").map((r:{serviceId:string})=>r.serviceId)).size).toBe(3);
 expect(new Set(before.map((r:{providerId:string})=>r.providerId)).size).toBe(1);
 await page.getByLabel("承接资格状态").selectOption("已驳回");
 await expect(page.locator("[data-eco-qual]")).toHaveCount(2);
 await page.getByRole("button",{name:"重置",exact:true}).click();
 await page.getByLabel("搜索承接资格").fill("中国商标注册");
 await page.getByRole("button",{name:"确定",exact:true}).click();
 await expect(page.locator("[data-eco-qual]")).toHaveCount(1);
 await page.getByRole("button",{name:"重置",exact:true}).click();
 await page.reload();
 await expect(page.locator("[data-eco-qual]")).toHaveCount(5);
 expect(await read()).toEqual(before);
 const client=await context.newPage();
 try{
  await client.goto("/shuomi/#/workbench/my-supply/ecology");
  const workspace=client.locator("[data-my-supply]");
  const ready=workspace.getByRole("row").filter({hasText:"中国商标注册"});
  await expect(ready).toContainText("已获授权");
  await ready.getByRole("button",{name:"查看详情"}).click();
  const detail=workspace.getByRole("dialog",{name:"承接服务详情"});
  await detail.getByRole("button",{name:"暂停接单",exact:true}).click();
  await expect(ready).toContainText("暂停接单");
  await page.reload();
  await expect(page.getByRole("row").filter({hasText:"中国商标注册"})).toContainText("已暂停");
  await detail.getByRole("button",{name:"恢复接单",exact:true}).click();
  await expect(ready).toContainText("已获授权");
  await detail.getByRole("button",{name:"关闭",exact:true}).click();
  await page.reload();
  await expect(page.getByRole("row").filter({hasText:"中国商标注册"})).toContainText("可接单");
  expect((await read()).map((r:{id:string})=>r.id)).toEqual(before.map((r:{id:string})=>r.id));
 }finally{await client.close()}
});

test("qualification demo loading refuses to replace existing onboarding data",async({page})=>{
 const joinKey="shuomi:eco-demo-provider-v1:SM-ENT-000001:admin";
 await page.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({id:"EXISTING-PENDING-ONBOARD",status:"待审核",company:"既有演示申请"})),joinKey);
 await page.reload();
 await page.getByRole("button",{name:"载入演示数据",exact:true}).click();
 await expect(page.getByRole("button",{name:"载入演示数据",exact:true})).toBeEnabled();
 await expect(page.locator("[data-eco-qual]")).toHaveCount(0);
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"null"),joinKey)).toEqual({id:"EXISTING-PENDING-ONBOARD",status:"待审核",company:"既有演示申请"});
});

test("batch qualification rejects an ineligible selection atomically and pauses only the selected provider qualification",async({page})=>{
 const key="shuomi:ecology-qualification-demo-v1:SM-ENT-000001:admin";
 await page.goto("/shuomi/admin/#ecosystem/ecologyQualifications");
 await page.getByRole("button",{name:"载入演示数据",exact:true}).click();
 await expect(page.locator("[data-eco-qual]")).toHaveCount(5);
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"[]"),key);
 const before=await read();
 const ready=before.find((r:{status:string})=>r.status==="可接单");
 const rejected=before.find((r:{status:string})=>r.status==="已驳回");
 expect(ready).toBeDefined();expect(rejected).toBeDefined();
 const box=(id:string)=>page.getByRole("checkbox",{name:"选择 "+id,exact:true});
 await box(ready.id).check();await box(rejected.id).check();
 await page.getByRole("button",{name:"批量处理",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"批量承接资格处理"});
 await dialog.locator("#ecoBatchAction").selectOption("pause");
 await dialog.locator("#ecoBatchNote").fill("验收：包含不适用资格的批量操作应整体拒绝");
 await dialog.getByRole("button",{name:"确认批量处理",exact:true}).click();
 await expect(dialog.locator("#ecoBatchError")).toContainText("所选记录存在不适用状态");
 expect(await read()).toEqual(before);
 await dialog.getByRole("button",{name:"取消",exact:true}).click();
 await box(rejected.id).uncheck();
 await page.getByRole("button",{name:"批量处理",exact:true}).click();
 await dialog.locator("#ecoBatchAction").selectOption("pause");
 await dialog.locator("#ecoBatchNote").fill("验收：仅暂停选中资格");
 await dialog.getByRole("button",{name:"确认批量处理",exact:true}).click();
 await expect(dialog).not.toBeVisible();
 const after=await read();
 expect(after.find((r:{id:string})=>r.id===ready.id)).toMatchObject({status:"已暂停",pauseSource:"platform",reviewNote:"验收：仅暂停选中资格"});
 expect(after.filter((r:{id:string})=>r.id!==ready.id)).toEqual(before.filter((r:{id:string})=>r.id!==ready.id));
 await page.reload();
 await expect(page.getByRole("row").filter({hasText:ready.id})).toContainText("已暂停");
});
