import {z} from "zod";
import type {AdminPermission} from "@/lib/server/admin-access-policy";
export const consoleSections=[
 {id:"operations",label:"业务运行监控",permission:"admin.operations.read"},
 {id:"finance",label:"计费与权益",permission:"admin.finance.read"},
 {id:"audit",label:"账户审计",permission:"admin.audit.read"},
 {id:"security",label:"安全与权限",permission:"admin.security.read"},
] as const satisfies readonly {id:string;label:string;permission:AdminPermission}[];
export type ConsoleSection=(typeof consoleSections)[number]["id"];
export function allowedSections(permissions:readonly AdminPermission[]){return consoleSections.filter(s=>permissions.includes(s.permission))}
const integer=z.string().regex(/^(0|[1-9][0-9]{0,18})$/);
const decimal=z.string().regex(/^(0|[1-9][0-9]{0,18})(\.[0-9]{1,6})?$/);
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const unavailable=z.object({status:z.enum(["denied","unavailable"])}).strict();
const source=<T extends z.ZodType>(value:T)=>z.union([unavailable,z.object({status:z.literal("available"),value}).strict()]);
const total=z.union([unavailable,z.object({status:z.literal("available"),total:integer}).strict()]);
const ops=z.object({scope:z.literal("platform-aggregate"),mode:z.literal("read-only"),ecology:total,supplyMarket:total}).strict();
const wallet=z.object({currency:z.literal("CNY"),availableMinor:integer,reservedMinor:integer,debtMinor:integer,lifetimeTopupMinor:integer,lifetimeSpendMinor:integer,observedAt:z.string()});
const storage=z.object({quotaBytes:integer,occupiedBytes:integer,reservedBytes:integer,remainingBytes:integer,overageBytes:integer,observedAt:z.string()});
const resource=z.object({resource_type:z.enum(["store_renewal_period","ai_point","data_row"]),unit:z.enum(["period","point","row"]),state:z.enum(["recorded","not_recorded"]),available:decimal.nullable(),allocated:decimal.nullable(),reserved:decimal.nullable(),consumed:decimal.nullable(),debt:decimal.nullable()});
const finance=z.object({scope:z.literal("verified-platform-organization"),mode:z.literal("read-only"),overview:source(z.object({observedAt:z.string(),basePlan:z.object({name:z.literal("基础方案"),store_period_days:z.literal(30)}),storeServices:z.discriminatedUnion("state",[z.object({state:z.literal("available"),value:z.object({records:count,active:count,expired:count,expiring_soon:count})}),z.object({state:z.literal("unavailable"),value:z.null()})])})),wallet:source(wallet),resources:source(z.object({observedAt:z.string(),resources:z.array(resource).length(3)})),storage:source(storage)});
const audit=z.object({scope:z.literal("verified-platform-organization"),mode:z.literal("read-only"),audit:source(z.object({coverage:z.literal("current_account_audit_committed_events"),window:z.object({from:z.string(),asOf:z.string()}),counts:z.object({operations:integer,members:integer,permissions:integer,resources:integer})}))});
const security=z.object({policyVersion:z.literal(1),accessMode:z.literal("read-only"),identitySource:z.literal("verified-server-session-and-live-introspection"),boundaries:z.object({platformOrganization:z.literal("required"),explicitActor:z.literal("required"),projectScopedRole:z.literal("required"),additionalPermission:z.literal("required"),browserDemoIdentity:z.literal("rejected")}),businessData:z.object({authority:z.literal("not-integrated"),writeAccess:z.literal("disabled"),crossTenantAccess:z.literal("disabled")})});
type Panel={title:string;rows:{label:string;value:string}[];status?:string};
const statusText=(status:string)=>status==="denied"?"无权限":"来源不可用";
const money=(v:string)=>"¥"+v.padStart(3,"0").slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,",")+"."+v.padStart(3,"0").slice(-2);
const unavailablePanel=(title:string,status:string):Panel=>({title,status:statusText(status),rows:[]});
const row=(label:string,value:string|number)=>({label,value:String(value)});
export function buildConsolePanels(section:ConsoleSection,input:unknown):Panel[]|null{
 if(section==="operations"){
  const p=ops.safeParse(input);if(!p.success)return null;
  return ([["生态服务订单",p.data.ecology],["供应链业务记录",p.data.supplyMarket]] as const).map(([title,v])=>v.status==="available"?{title,rows:[row("原服务记录总数",v.total)]}:unavailablePanel(title,v.status));
 }
 if(section==="finance"){
  const p=finance.safeParse(input);if(!p.success)return null;
  const {overview,wallet:w,resources,storage:s}=p.data;
  const panels:Panel[]=[
   overview.status==="available"?{title:"套餐与店铺服务",rows:[row("当前方案",overview.value.basePlan.name),row("店铺服务周期",overview.value.basePlan.store_period_days+" 天"),...(overview.value.storeServices.state==="available"?[row("有效店铺服务",overview.value.storeServices.value.active),row("即将到期",overview.value.storeServices.value.expiring_soon),row("已到期",overview.value.storeServices.value.expired)]:[row("店铺服务","来源不可用")])]}:unavailablePanel("套餐与店铺服务",overview.status),
   w.status==="available"?{title:"企业钱包",rows:[row("可用余额",money(w.value.availableMinor)),row("冻结金额",money(w.value.reservedMinor)),row("欠款",money(w.value.debtMinor)),row("累计充值",money(w.value.lifetimeTopupMinor)),row("累计消费",money(w.value.lifetimeSpendMinor)),row("观察时间",w.value.observedAt)]}:unavailablePanel("企业钱包",w.status),
   s.status==="available"?{title:"存储容量（字节）",rows:[row("总容量",s.value.quotaBytes),row("已占用",s.value.occupiedBytes),row("已预留",s.value.reservedBytes),row("剩余",s.value.remainingBytes),row("超额",s.value.overageBytes)]}:unavailablePanel("存储容量",s.status)
  ];
  const labels={store_renewal_period:"店铺服务期数",ai_point:"AI积分",data_row:"数据额度"};
  if(resources.status==="available")for(const v of resources.value.resources)panels.push(v.state==="recorded"?{title:labels[v.resource_type],rows:[row("可用",v.available??"未记录"),row("已分配",v.allocated??"未记录"),row("已预留",v.reserved??"未记录"),row("已消耗",v.consumed??"未记录"),row("欠额",v.debt??"未记录")]}:{title:labels[v.resource_type],rows:[],status:"未记录"});
  else panels.push(unavailablePanel("企业权益",resources.status));
  return panels;
 }
 if(section==="audit"){
  const p=audit.safeParse(input);if(!p.success)return null;
  const v=p.data.audit;
  return [v.status==="available"?{title:"账户已提交审计事件",rows:[row("操作数量",v.value.counts.operations),row("成员操作",v.value.counts.members),row("权限操作",v.value.counts.permissions),row("资源操作",v.value.counts.resources),row("统计开始",v.value.window.from),row("统计截至",v.value.window.asOf)]}:unavailablePanel("账户审计",v.status)];
 }
 const p=security.safeParse(input);if(!p.success)return null;
 return [{title:"正式访问控制",rows:[row("身份来源","服务端会话与实时身份核验"),row("授权范围","明确平台组织、人员及项目角色"),row("演示身份","拒绝"),row("当前入口","只读"),row("跨企业数据访问","未开放")]}];
}
export function ConsolePanels({panels}:{panels:Panel[]}){return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{panels.map(p=><section key={p.title} className="rounded-lg border border-border bg-card p-5"><h2 className="mb-4 text-base font-semibold">{p.title}</h2>{p.status?<p className="text-sm text-muted-foreground">{p.status}</p>:<dl className="space-y-3">{p.rows.map(r=><div key={r.label} className="flex flex-wrap items-baseline justify-between gap-2"><dt className="text-sm text-muted-foreground">{r.label}</dt><dd className="break-all text-sm font-medium tabular-nums">{r.value}</dd></div>)}</dl>}</section>)}</div>}
