"use client";
import {useEffect} from "react";
import {readPreviewProjects,summarizeProjectWorkflow} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks} from "./showcase-task-center";
import {readBusinessSourceRecords,businessSourceEvents} from "./project-business-source";
import {resolveProjectOperation} from "./project-operation-router";
import {isPreStartProject,isPreStartTask,evaluationPhase} from "./pre-start-status";
import {inheritedTaskLifecycle} from "./task-project-lifecycle";
import {projectSequentialProgress} from "./project-step-order";
import {readMeter,METER_EVENT,meterKey} from "./showcase-meter-state";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readShowcaseEnabledTools,showcaseToolsChanged,showcaseToolId,tools} from "./showcase-tool-resource-state";
import {readShowcaseEnabledAgents,showcaseAgentStateChanged,showcaseAgentId} from "./showcase-agent-demo-state";
import {readEcologyOrderMonitor,ecologyOrdersChanged} from "./showcase-ecology-services";
export const ADMIN_OPERATIONS_KEY="shuomi:admin-operations-demo-v1:SM-ENT-000001";
type Section="projects"|"tasks"|"listing"|"orders"|"recovery"|"delivery"|"calls"|"shops"|"toolGrants"|"agentGrants"|"serviceOrders";
type Row={id:string;section:Section;name:string;fields:[string,string,string];status:string;description:string};
const idSafe=(value:string)=>typeof value==="string"&&/^[a-zA-Z0-9:_.%-]{1,200}$/.test(value);
const taskLabels={pending:"待确认",running:"进行中",completed:"已完成",errors:"异常",scheduled:"定时计划",revision:"待处理"} as const;
const progress=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n)))+"%":"未记录";
export function readAdminOperationsProjection(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin")return null;
 const meter=readMeter(org);
 const projects=readPreviewProjects(org,member),tasks=readShowcaseTaskCenterTasks(org,member),sources=readBusinessSourceRecords(org,member),rows:Row[]=[],seen=new Set<string>();
 const add=(section:Section,id:string,name:string,fields:Row["fields"],status:string,description:string)=>{
  if(!idSafe(id)||seen.has(section+":"+id))return;seen.add(section+":"+id);
  rows.push({id:section+":"+id,section,name,fields,status,description});
 };
 for(const p of projects){
  if(!idSafe(p.id))continue;
  const own=tasks.filter(t=>t.projectId===p.id&&!t.archivedAt),summary=summarizeProjectWorkflow(p,own);
  const status=p.status==="已归档"?"已归档":p.lifecycle==="paused"?"已暂停":p.lifecycle==="stopped"?"已停止":isPreStartProject(p)?"待启动":p.evaluationRequired||p.evaluationAwaitingConfirmation?"待确认":summary.status;
  add("projects",p.id,"项目 "+p.id,["指定演示企业",summary.completed+"/"+summary.total+" 项"+(isPreStartProject(p)?" · "+evaluationPhase(p):""),progress(summary.progress)],status,"来源：项目中心当前会话。原会话定位：/workbench/ai/projects?preview=1&projectId="+encodeURIComponent(p.id)+"；仅监控，不更改执行结果。");
 }
 for(const t of tasks){
  if(!idSafe(t.id))continue;
  const parent=projects.find(p=>p.id===t.projectId),life=inheritedTaskLifecycle(t,parent);
  const preStart=isPreStartTask(t,parent?.started),blocked=parent?projectSequentialProgress(tasks.filter(row=>row.projectId===parent.id)).blockedIds.has(t.id):false;
  const status=t.archivedAt?"已归档":t.state==="completed"?"已完成":life==="paused"?"已暂停":life==="stopped"?"已停止":preStart?"待启动":blocked?"未开始":t.evaluationRequired||t.evaluationAwaitingConfirmation?"待确认":taskLabels[t.state];
  const path="/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(t.id),operation=resolveProjectOperation(t,sources);
  const origin=t.sourceKind?operation.mode==="business"?"来源已定位":"来源待核对":"任务内处理";
  add("tasks",t.id,"任务 "+t.id,[idSafe(t.projectId??"")?t.projectId!:"无关联项目",origin+(preStart?" · "+evaluationPhase(t):""),progress(t.progress)],status,"原会话定位："+path+"；"+(t.sourceKind?"须通过原任务及现有业务路由核对记录。":"由原任务中心处理。"));
  if(!t.archivedAt&&status!=="已暂停"&&status!=="已停止"&&status!=="已完成"&&(status==="异常"||t.evaluationRequired&&evaluationPhase(t)==="需要处理"||operation.mode==="blocked")){
   add("recovery","task:"+t.id,"任务异常 "+t.id,["执行或来源核对","任务中心","原会话处理"],"需处理","原会话定位："+path+"；不自动覆盖状态或重跑业务。");
  }
 }
 for(const source of sources){
  if(!idSafe(source.id))continue;
  if(source.kind==="listing")add("listing",source.id,"刊登 "+source.id,["SHEIN",source.listingStatus??taskLabels[source.state],progress(source.progress)],taskLabels[source.state],"来源：原刊登管理；仅演示。记录编号："+source.id);
  if(source.kind==="order")add("orders",source.id,"订单 "+source.id,["店铺订单",["待处理","待采购 / 收货","待装箱 / 发货","物流运输中","已完成"][source.orderStage??-1]??"待核对",progress(source.progress)],taskLabels[source.state],"来源：原订单履约演示记录；不包含买家资料、运单或地址。记录编号："+source.id);
  if(source.kind==="inventory"&&source.state==="errors")add("recovery",source.id,"库存预警 "+source.id,["库存异常","店铺商品","原会话处理"],"需处理","来源：原演示库存记录；请在原会话店铺商品核对，未执行真实库存变更。");
 }
 for(const event of meter.events){
  if(!idSafe(event.id))continue;
  if(event.kind==="data"&&event.delta<0)add("delivery",event.id,"交付 "+event.id,["演示数据","已交付 "+(-event.delta)+" 条",meter.copies[event.id]!==undefined?"本地副本保留":"副本未保留"],"模拟交付成功","来源：已存在的数据交付计量回执；无第三方实时交付证明。");
  if(event.kind==="ai"&&event.delta<0)add("calls",event.id,"调用 "+event.id,["模拟 AI 调用","积分",String(-event.delta)],"模拟调用成功","来源：原计量回执；按演示估算扣减，不代表真实模型调用或供应商费用。");
 }
 for(const store of readDemoStoreBindings(org)){
  if(!idSafe(store.id)||store.archived)continue;
  const status=store.connectionIssue?"连接异常":!store.platformStoreId?"待核验":demoStoreServiceActive(store)?"服务有效":"未开通或已到期";
  add("shops",store.id,"店铺 "+store.id,["SHEIN","已绑定",status],status,"来源：当前演示会话店铺绑定；不共享账号、密码、代理配置或授权凭证。");
  if(store.connectionIssue||!store.platformStoreId)add("recovery","store:"+store.id,"店铺异常 "+store.id,["连接或绑定核验","店铺中心","原会话处理"],"需处理","当前演示绑定记录存在连接或身份问题；在原店铺中心核对。");
 }
 for(const source of sources){
  if(source.kind==="podPrint"&&source.state==="revision"&&idSafe(source.id))add("recovery",source.id,"印花审核 "+source.id,["审核退回","POD素材管理","原会话处理"],"需处理","依据原印花版本审核状态；不代替产品图审核。");
 }
 for(const name of readShowcaseEnabledTools(org,member)){
  const tool=tools.find(t=>t.name===name&&t.status==="ready"),id=showcaseToolId(name);
  if(tool&&idSafe(id))add("toolGrants",id,"工具 "+id,[tool.name,"指定演示成员","未配置正式有效期"],"已启用（演示）","来源：当前会话已启用工具；仅演示配置，不代表正式授权或运行成功。");
 }
 for(const name of readShowcaseEnabledAgents(org)){
  const id=showcaseAgentId(name);
  if(["pod.design.agent","product.content.agent"].includes(id))add("agentGrants",id,"智能体 "+id,[name,"指定演示企业","未配置正式有效期"],"已启用（演示）","来源：当前企业会话已启用智能体；不代表模型或执行服务正常。");
 }
 for(const row of readEcologyOrderMonitor(org,member)){
  if(idSafe(row.id))add("serviceOrders",row.id,"服务 "+row.id,["演示需求",row.status,row.updated],row.status,"来源：指定企业及成员已保存的生态服务订单。预置案例及归属不明的历史记录不计入；无真实服务交付或资金证明。");
 }
 return {schema:1,organizationId:org,memberId:member,rows};
}
/** Source readers use the established scoped workspace. Export only opaque IDs and derived status. */
export function useAdminOperationsProjection(org:string,member:string,pathname:string){
 useEffect(()=>{
  if(org!=="SM-ENT-000001"||member!=="admin")return;
  let timer:number|undefined;
  const refresh=()=>{
   timer=undefined;
   try{
    const snapshot=readAdminOperationsProjection(org,member);
    if(!snapshot)return;
    const payload=JSON.stringify(snapshot),prior=JSON.parse(localStorage.getItem(ADMIN_OPERATIONS_KEY)||"null");
    if(prior?.payload===payload)return;
    localStorage.setItem(ADMIN_OPERATIONS_KEY,JSON.stringify({updatedAt:new Date().toISOString(),payload}));
   }catch{/* monitoring cannot interrupt original execution */}
  };
  const schedule=()=>{if(timer===undefined)timer=window.setTimeout(refresh,100)};
  const events=[...new Set([...businessSourceEvents,"shuomi-projects-changed","shuomi-project-tasks-changed","shuomi-demo-store-bindings-changed","shuomi:pod:print-lineage:change",METER_EVENT,showcaseToolsChanged,showcaseAgentStateChanged,ecologyOrdersChanged])];
  for(const event of events)window.addEventListener(event,schedule);
  schedule();const clock=window.setInterval(schedule,60000);
  return()=>{if(timer!==undefined)window.clearTimeout(timer);window.clearInterval(clock);for(const event of events)window.removeEventListener(event,schedule)};
 },[org,member,pathname]);
}
