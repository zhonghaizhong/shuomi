"use client";
import {useEffect,useRef,useState} from "react";
import {z} from "zod";
import {reviewSections,stateLabel,reviewID,availableReviewActions,formalCommand,type FormalAction,type ReviewMode,type ReviewRow} from "./review-model";
const detailsSchema=z.object({mode:z.enum(["supply","ecology","publication"]),recordId:reviewID,revision:z.string(),state:z.string(),title:z.string(),fileIds:z.array(reviewID).max(10),details:z.record(z.string(),z.unknown())}).strict();
const releaseSchema=z.object({recordId:reviewID,revision:z.string(),total:z.number().int().nonnegative(),nextCursor:reviewID.nullable(),items:z.array(z.object({id:reviewID,title:z.string(),channel:z.enum(["official","selected"]),revision:z.string(),active:z.boolean(),publishedAt:z.string()}).strict())}).strict();
type Detail=z.infer<typeof detailsSchema>;type Releases=z.infer<typeof releaseSchema>;
const labels:Record<string,string>={registrationNumber:"企业登记号",images:"商品图片链接",kind:"业务类型",disclosure:"资料披露确认",cooperationConfirmed:"合作确认",createdAt:"创建时间",updatedAt:"更新时间",product:"商品信息",supply:"供货信息",connection:"对接信息",categories:"服务类别",regions:"服务地区",agreementAccepted:"协议确认",agreementVersion:"协议版本",onboardingState:"入驻状态",reviewReason:"审核意见",title:"商品名称",description:"商品描述",brand:"品牌",attributes:"属性",imageCount:"商品图片数量",variants:"SKU规格",sku:"SKU",stock:"库存",price:"价格",currency:"币种",capacity:"产能",minimumQuantity:"起订量",leadDays:"交期（天）",province:"省份",city:"城市",priceNote:"价格说明",afterSaleNote:"售后说明",name:"对接名称"};
const btn="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50";
function Fields({value}:{value:unknown}){
 if(value===null||value===undefined||value==="")return <span className="text-muted-foreground">未提供</span>;
 if(typeof value==="boolean")return <span>{value?"是":"否"}</span>;
 if(Array.isArray(value))return value.length?<div className="space-y-2">{value.map((v,i)=><div key={i} className="rounded border border-border p-2"><Fields value={v}/></div>)}</div>:<span className="text-muted-foreground">无记录</span>;
 if(typeof value==="object")return <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">{Object.entries(value).map(([k,v])=><div key={k} className="min-w-0"><dt className="text-xs text-muted-foreground">{labels[k]??k}</dt><dd className="whitespace-pre-wrap break-all"><Fields value={v}/></dd></div>)}</dl>;
 if(typeof value==="string"&&/^https:\/\//.test(value)){return <a href={value} target="_blank" rel="noreferrer noopener" className="underline break-all">查看原始链接</a>}
 return <span>{typeof value==="string"?({official:"官方供货",selected:"硕米优选",connection:"货盘对接",COMPANY_REGISTRATION:"公司注册",TRADEMARK_REGISTRATION:"商标注册",STORE_OPENING:"店铺开通",STORE_OPERATION:"店铺运营"} as Record<string,string>)[value]??value:String(value)}</span>;
}
export function ReviewDetail({mode,row,actorId,page,blocked,onAction}:{mode:ReviewMode;row:ReviewRow;actorId:string;page:number;blocked:boolean;onAction:(action:FormalAction,command:NonNullable<ReturnType<typeof formalCommand>>)=>void}){
 const endpoint=reviewSections.find(v=>v.id===mode)!.endpoint;
 const query=new URLSearchParams({recordId:row.id,revision:row.revision,...(mode==="ecology"?{page:String(page)}:{})}).toString();
 const [detail,setDetail]=useState<Detail|null>(null),[notice,setNotice]=useState("正在核验原申请资料…"),[fileNotice,setFileNotice]=useState(""),[downloading,setDownloading]=useState(false);
 const [releases,setReleases]=useState<Releases|null>(null),[releaseNotice,setReleaseNotice]=useState(""),[cursor,setCursor]=useState("");
 const lock=useRef(false);
 const [action,setAction]=useState<FormalAction|null>(null),[reason,setReason]=useState(""),[checked,setChecked]=useState(false),[cooperation,setCooperation]=useState(false);
 const actions=availableReviewActions(mode,row,detail,releases,cursor);
 const command=action&&actions.includes(action)?formalCommand(mode,row,action,reason,checked,cooperation):null;
 const actionNames:Record<FormalAction,string>={evaluate:"开始评估",request_supplement:"要求补充资料",approve:"审核通过",reject:"驳回",confirm_plan:"确认对接方案",close:"结束对接",publish:"确认发布"};
 useEffect(()=>{
  const ctl=new AbortController();setDetail(null);setNotice("正在核验原申请资料…");
  void (async()=>{try{
   const response=await fetch(endpoint+"/detail?"+query,{headers:{"X-Expected-User-ID":actorId},credentials:"same-origin",cache:"no-store",signal:ctl.signal});
   if(!response.ok)throw Error(response.status===409?"申请记录已变化，请关闭详情并刷新列表。":"申请资料不可用，不能据此进行完整审核。");
   const p=detailsSchema.safeParse(await response.json());
   if(!p.success||p.data.mode!==mode||p.data.recordId!==row.id||p.data.revision!==row.revision||p.data.state!==row.state)throw Error("申请资料与当前记录不一致，请刷新列表。");
   if(!ctl.signal.aborted){setDetail(p.data);setNotice("")}
  }catch(e){if(!ctl.signal.aborted)setNotice(e instanceof Error?e.message:"资料不可用")}})();return ()=>ctl.abort();
 },[endpoint,query,actorId,mode,row.id,row.revision,row.state]);
 useEffect(()=>{
  if(mode!=="publication"||!detail||detail.details.kind==="connection")return;
  const ctl=new AbortController();setReleases(null);setReleaseNotice("正在读取真实发布记录…");
  void (async()=>{try{
   const response=await fetch(endpoint+"/releases?"+query+(cursor?"&after="+encodeURIComponent(cursor):""),{headers:{"X-Expected-User-ID":actorId},credentials:"same-origin",cache:"no-store",signal:ctl.signal});
   if(!response.ok)throw Error();
   const p=releaseSchema.safeParse(await response.json());
   if(!p.success||p.data.recordId!==row.id||p.data.revision!==row.revision)throw Error();
   if(!ctl.signal.aborted){setReleases(p.data);setReleaseNotice("")}
  }catch{if(!ctl.signal.aborted)setReleaseNotice("发布记录不可用，不能判断是否在售。")}})();return ()=>ctl.abort();
 },[mode,detail,endpoint,query,cursor,actorId,row.id,row.revision]);
 const download=async(fileId:string)=>{
  if(lock.current||blocked||!detail?.fileIds.includes(fileId))return;
  lock.current=true;setDownloading(true);setFileNotice("");
  try{
   const response=await fetch(endpoint+"/file?"+query+"&fileId="+encodeURIComponent(fileId),{headers:{"X-Expected-User-ID":actorId},credentials:"same-origin",cache:"no-store"});
   if(!response.ok)throw Error();
   const ext=({"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","text/plain; charset=utf-8":"txt"} as Record<string,string>)[response.headers.get("Content-Type")??""];
   if(!ext)throw Error();const blob=await response.blob();if(!blob.size||blob.size>20*1024*1024)throw Error();
   const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="qualification-"+fileId+"."+ext;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setFileNotice("原服务已返回附件，请查看下载文件。");
  }catch{setFileNotice("附件未能读取，请刷新申请状态后核验。")}finally{lock.current=false;setDownloading(false)}
 };
 return <div className="space-y-4 border-t border-border pt-4 text-sm"><h4 className="font-medium">原业务申请资料</h4>{notice&&<p role="status">{notice}</p>}{detail&&<><Fields value={detail.details}/>{mode!=="publication"&&<div className="space-y-2"><h4 className="font-medium">资质附件（{detail.fileIds.length}）</h4>{detail.fileIds.map((id,i)=><div className="flex flex-wrap items-center justify-between gap-2" key={id}><span>附件 {i+1} · <span className="break-all text-muted-foreground">{id}</span></span><button className={btn} disabled={blocked||downloading} onClick={()=>download(id)}>下载核验</button></div>)}{!detail.fileIds.length&&<p className="text-muted-foreground">原记录未关联附件。</p>}{fileNotice&&<p role="status">{fileNotice}</p>}</div>}</>}{mode==="publication"&&detail?.details.kind==="connection"&&<p>货盘对接记录不属于商品发布业务。</p>}{mode==="publication"&&detail?.details.kind!=="connection"&&<div className="space-y-3"><h4 className="font-medium">真实发布记录</h4>{releaseNotice&&<p role="status">{releaseNotice}</p>}{releases&&<><p>原服务发布记录数：{releases.total}；当前页不代表全部发布状态。</p>{releases.items.map(v=><div key={v.id} className="rounded-md border border-border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{v.title}</strong><span>{v.active?"已发布（有效）":"已撤销（无效）"}</span></div><p className="text-muted-foreground break-all">{v.id} · 版本 {v.revision} · {v.publishedAt}</p></div>)}{!releases.items.length&&<p>当前页无发布记录。</p>}<button className={btn} disabled={blocked||!cursor} onClick={()=>setCursor("")}>首页</button>{releases.nextCursor&&<button className={btn+" ml-2"} disabled={blocked} onClick={()=>setCursor(releases.nextCursor!)}>下一页</button>}</>}</div>}{actions.length>0&&<fieldset disabled={blocked||downloading} className="space-y-3 border-t border-border pt-4"><legend className="font-medium">正式业务处理</legend><div className="flex flex-wrap gap-2">{actions.map(a=><button key={a} type="button" className={btn+(a===action?" border-primary text-primary":"")} onClick={()=>{setAction(a);setReason("");setChecked(false);setCooperation(false)}}>{actionNames[a]}</button>)}</div>{action&&actions.includes(action)&&<div className="space-y-3"><p>本次操作：{actionNames[action]}；业务版本 {row.revision}</p><label className="block">处理说明（必填）<textarea className="mt-2 w-full rounded-md border border-border bg-background p-3" rows={3} maxLength={2000} value={reason} onChange={e=>{setReason(e.target.value);setChecked(false)}}/></label>{mode==="supply"&&action==="approve"&&<label className="flex gap-2"><input type="checkbox" checked={cooperation} onChange={e=>setCooperation(e.target.checked)}/>已人工评估资质并线下确认合作</label>}<label className="flex gap-2"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>已核对原业务资料及相关附件，确认执行本次操作。</label>{mode==="ecology"&&<p className="text-muted-foreground">平台批准不等于完成支付渠道准入或签约。</p>}{action==="publish"&&<p className="text-muted-foreground">确认该商品可按原业务规则对获授权企业公开；审核通过本身不会发布。</p>}<button type="button" className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={!command||blocked} onClick={()=>{if(command)onAction(action,command)}}>确认{actionNames[action]}</button></div>}</fieldset>}</div>
}
