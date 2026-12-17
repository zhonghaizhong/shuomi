import type {Metadata} from "next";
import {requireAdminReadAccess} from "@/lib/server/admin-access";
import {GET as operationsGET} from "@/app/api/admin/operations/summary/route";
import {GET as financeGET} from "@/app/api/admin/finance/summary/route";
import {GET as auditGET} from "@/app/api/admin/audit/summary/route";
import {GET as securityGET} from "@/app/api/admin/security/route";
import {allowedSections,buildConsolePanels,ConsolePanels} from "@/components/admin-console/console-panels";
import {reviewSections} from "@/components/admin-console/review-model";
import {EcologyAfterSale} from "@/components/admin-console/ecology-aftersale";
import {ReviewWorkspace} from "@/components/admin-console/review-workspace";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const metadata:Metadata={title:"正式管理后台 | 硕米智能引擎",robots:{index:false,follow:false}};
const readers={operations:operationsGET,finance:financeGET,audit:auditGET,security:securityGET};
export default async function AdminConsole({searchParams}:{searchParams:Promise<{section?:string|string[]}>}){
 const access=await requireAdminReadAccess();
 if(access.response){
  const status=access.response.status;
  return <main className="mx-auto max-w-2xl p-8"><h1 className="text-xl font-semibold">正式管理后台</h1><section className="mt-6 rounded-lg border border-border bg-card p-6"><h2 className="font-semibold">{status===401?"请先登录":status===403?"没有管理权限":"身份服务尚不可用"}</h2><p className="mt-2 text-sm text-muted-foreground">正式管理后台必须通过服务端身份验证，不接受演示账号或浏览器本地数据。</p>{status===401?<a className="mt-4 inline-block text-sm underline" href="/login?returnTo=%2Fadmin-console">前往登录</a>:<a className="mt-4 inline-block text-sm underline" href="/admin-console">重新核验</a>}</section></main>;
 }
 const readSections=allowedSections(access.actor.permissions),reviewTabs=reviewSections.filter(s=>access.actor.permissions.includes(s.permission)),afterSaleTabs=access.actor.permissions.includes("admin.ecology.aftersale.read")?[{id:"aftersale",label:"生态服务售后与资金"} as const]:[],sections=[...readSections,...reviewTabs,...afterSaleTabs],params=await searchParams;
 const selected=params.section===undefined?sections[0]:sections.find(s=>s.id===params.section);
 let panels=null,notice="";
 const afterSale=selected?.id==="aftersale",review=reviewTabs.find(s=>s.id===selected?.id),read=readSections.find(s=>s.id===selected?.id);
 if(read){
  try{
   const response=await readers[read.id](new Request("https://internal.invalid/api/admin/console",{signal:AbortSignal.timeout(45000)}));
   if(response.status===401||response.status===403)notice="当前授权已失效或没有此模块权限，请重新核验。";
   else if(response.status===200||response.status===503){panels=buildConsolePanels(read.id,await response.json());if(!panels)notice="来源不可用，未返回可核验数据。"}
   else notice="来源不可用，未返回可核验数据。";
  }catch{notice="来源不可用，未返回可核验数据。"}
 }else if(!review&&!afterSale)notice=params.section===undefined?"当前仅有基础访问权限，尚未配置可查看的业务模块。":"该模块不存在或未获得查看授权。";
 return <main className="mx-auto max-w-[1740px] px-6 py-8">
  <header className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-semibold">硕米正式管理后台</h1><p className="mt-1 text-sm text-muted-foreground">正式服务来源 · 按授权开放业务管理模块</p></div>{!review&&!afterSale&&<a className="rounded-md border border-border bg-card px-4 py-2 text-sm" href={selected?"/admin-console?section="+selected.id:"/admin-console"}>刷新数据</a>}</header>
  <nav aria-label="管理后台模块" className="mb-6 flex flex-wrap gap-2 border-b border-border pb-4">{sections.map(s=><a key={s.id} href={"/admin-console?section="+s.id} aria-current={selected?.id===s.id?"page":undefined} className={selected?.id===s.id?"rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground":"rounded-md border border-border bg-card px-4 py-2 text-sm"}>{s.label}</a>)}</nav>
  {read&&<p className="mb-4 text-sm text-muted-foreground">{read.id==="finance"||read.id==="audit"?"范围：当前验证的平台组织自身，不包含其他企业。":read.id==="operations"?"范围：原领域服务返回的授权平台汇总。":"范围：已实现的服务端授权边界。"}</p>}
  {notice&&<p role="status" className="rounded-lg border border-border bg-card p-5 text-sm">{notice}</p>}
  {panels&&<ConsolePanels panels={panels}/>}
  {afterSale&&<EcologyAfterSale actorId={access.actor.userId}/>}
  {review&&<ReviewWorkspace key={review.id+":"+access.actor.userId} mode={review.id} actorId={access.actor.userId} writesEnabled={process.env.SHUOMI_ADMIN_REVIEW_WRITES_ENABLED==="true"} canHistory={access.actor.permissions.includes("admin.supply.review")} canReceipt={access.actor.permissions.includes("admin.supply.receipt.read")}/>}
  <footer className="mt-6 text-xs text-muted-foreground">此页面不使用演示数据，不开放资金操作；业务状态以原服务回执为准。未接入来源不视为零。</footer>
 </main>;
}
