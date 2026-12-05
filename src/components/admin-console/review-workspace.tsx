"use client";
import {useEffect,useRef,useState} from "react";
import {ReviewDetail} from "./review-detail";
import {reviewSections,parseReviewPage,stateLabel,canRequestSupplement,supplementCommand,isMatchingReceipt,historyPage,receiptLookup,type ReviewMode,type ReviewPage,type ReviewRow} from "./review-model";
type History=ReturnType<typeof historyPage.parse>;
type Pending={row:ReviewRow;key:string};
const button="rounded-md border border-border bg-card px-3 py-2 text-sm disabled:opacity-50";
const actionLabel=(v:string)=>({approve:"审核通过",reject:"驳回",request_supplement:"要求补充",publish:"发布",revoke:"下架",supplement:"提交补充资料",evaluate:"开始评估"} as Record<string,string>)[v]??v;
const readJSON=async(response:Response):Promise<unknown>=>response.json();
export function ReviewWorkspace({mode,actorId,canHistory,canReceipt}:{mode:ReviewMode;actorId:string;canHistory:boolean;canReceipt:boolean}){
 const endpoint=reviewSections.find(s=>s.id===mode)!.endpoint;
 const [page,setPage]=useState<ReviewPage|null>(null),[query,setQuery]=useState(""),[version,setVersion]=useState(0),[loading,setLoading]=useState(true);
 const [notice,setNotice]=useState(""),[selected,setSelected]=useState<ReviewRow|null>(null),[note,setNote]=useState(""),[confirm,setConfirm]=useState(false);
 const [history,setHistory]=useState<History|null>(null),[historyNotice,setHistoryNotice]=useState(""),[historyCursor,setHistoryCursor]=useState("");
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<Pending|null>(null),[result,setResult]=useState("");
 const lock=useRef(false);
 const headers={"X-Expected-User-ID":actorId};
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setPage(null);setNotice("");
  void (async()=>{try{const response=await fetch(endpoint+query,{headers:{"X-Expected-User-ID":actorId},credentials:"same-origin",cache:"no-store",signal:controller.signal});
   if(controller.signal.aborted)return;
   if(!response.ok){setNotice(response.status===401||response.status===403||response.status===409?"身份或权限已变化，请重新登录核验。":"原业务服务不可用，不能视为没有记录。");return}
   const parsed=parseReviewPage(mode,await readJSON(response));if(controller.signal.aborted)return;
   if(!parsed){setNotice("来源返回的数据无法核验。");return}setPage(parsed);
  }catch{if(!controller.signal.aborted)setNotice("来源不可用，请刷新后查看。")}finally{if(!controller.signal.aborted)setLoading(false)}})();
  return ()=>controller.abort();
 },[endpoint,actorId,mode,query,version]);
 useEffect(()=>{
  setHistory(null);setHistoryNotice("");
  if(!selected||mode==="ecology"||!canHistory)return;
  const controller=new AbortController();
  const params=new URLSearchParams({recordId:selected.id});if(historyCursor)params.set("after",historyCursor);
  setHistoryNotice("正在读取历史记录…");
  void (async()=>{try{const response=await fetch("/api/admin/reviews/supply/history?"+params,{headers:{"X-Expected-User-ID":actorId},credentials:"same-origin",cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("history unavailable");
   const parsed=historyPage.safeParse(await readJSON(response));
   if(!parsed.success||parsed.data.recordId!==selected.id||parsed.data.items.some(v=>v.recordId!==selected.id))throw Error("invalid history");
   if(!controller.signal.aborted){setHistory(parsed.data);setHistoryNotice("")}
  }catch{if(!controller.signal.aborted)setHistoryNotice("历史记录不可用，不能视为没有历史。")}})();
  return ()=>controller.abort();
 },[actorId,mode,canHistory,selected,historyCursor]);
 useEffect(()=>{if(!pending)return;const prevent=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",prevent);return ()=>window.removeEventListener("beforeunload",prevent)},[pending]);
 const resetSelection=()=>{setSelected(null);setNote("");setConfirm(false);setHistoryCursor("");setHistory(null)};
 const refresh=()=>{resetSelection();setVersion(v=>v+1)};
 const move=(next:string)=>{resetSelection();setQuery(next);setVersion(v=>v+1)};
 const submit=async()=>{
  if(lock.current||busy||pending||!selected||!confirm)return;
  const command=supplementCommand(mode,selected,note);if(!command)return;
  const row=selected,key=crypto.randomUUID();lock.current=true;setBusy(true);setResult("");setPending({row,key});
  try{
   const response=await fetch(endpoint,{method:"POST",headers:{...headers,"Content-Type":"application/json","Idempotency-Key":key,"If-Match":'"'+row.revision+'"'},credentials:"same-origin",cache:"no-store",body:JSON.stringify(command)});
   if(response.ok){
    const receipt=isMatchingReceipt(row,await readJSON(response));
    if(!receipt)throw Error("invalid receipt");
    setPending(null);setResult("已确认提交补充资料要求，回执："+receipt.operationId);refresh();
   }else if([400,401,403,404,409,412,422].includes(response.status)){
    setPending(null);setResult("操作未通过校验或业务状态已变化，请重新读取记录。");refresh();
   }else{setResult("提交结果未知。不要重新提交，请核验原回执。")}
  }catch{setResult("提交结果未知。不要重新提交，请核验原回执。")}finally{lock.current=false;setBusy(false)}
 };
 const recover=async()=>{
  if(lock.current||!pending||!canReceipt)return;
  lock.current=true;setBusy(true);
  try{
   const q=new URLSearchParams({key:pending.key,recordId:pending.row.id});
   const response=await fetch("/api/admin/receipts/supply?"+q,{headers,credentials:"same-origin",cache:"no-store"});
   if(!response.ok)throw Error("receipt unavailable");
   const p=receiptLookup.safeParse(await readJSON(response));
   const receipt=p.success?isMatchingReceipt(pending.row,{recordId:p.data.receipt.value.recordId,revision:p.data.receipt.value.revision,operationId:p.data.receipt.value.operationId,replayed:p.data.receipt.value.replayed}):null;
   if(!receipt)throw Error("receipt unavailable");
   setResult("原操作回执已确认："+receipt.operationId);setPending(null);refresh();
  }catch{setResult("暂未核验到原操作回执，不代表操作失败，请保留核验编号。")}finally{lock.current=false;setBusy(false)}
 };
 const blocked=busy||pending!==null;
 const next=page&&"nextCursor" in page?page.nextCursor:null;
 return <section className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{reviewSections.find(s=>s.id===mode)!.label}</h2><p className="text-sm text-muted-foreground">读取原业务服务；不会自动提交审核或发布。</p></div><button className={button} disabled={blocked||loading} onClick={refresh}>刷新列表</button></div>
  {result&&<p role="status" className="rounded-lg border border-border bg-card p-4 break-all">{result}</p>}
  {pending&&<div className="rounded-lg border border-border bg-card p-4 space-y-2"><p>请保留以下核验信息，结果确认前不要离开页面或重新提交。</p><p className="break-all text-sm">记录编号：{pending.row.id}</p><p className="break-all text-sm">幂等键：{pending.key}</p>{canReceipt?<button className={button} disabled={busy} onClick={recover}>核验原回执</button>:<p className="text-sm">当前没有回执查询权限，请交由有权限人员核验。</p>}</div>}
  {loading&&<p role="status">正在读取正式业务记录…</p>}{notice&&<p role="status">{notice}</p>}
  {page&&<div className="overflow-x-auto rounded-lg border border-border bg-card"><div className="border-b border-border px-4 py-3 text-sm">原服务记录总数：{page.total}</div><table className="w-full text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{["申请名称","业务状态","版本","附件数量","操作"].map(v=><th key={v} className="px-4 py-3">{v}</th>)}</tr></thead><tbody>{page.items.map(v=><tr key={v.id} className="border-b border-border"><td className="px-4 py-3 break-all">{v.title}</td><td className="px-4 py-3">{stateLabel(v.state)}</td><td className="px-4 py-3">{v.revision}</td><td className="px-4 py-3">{v.attachmentCount}</td><td className="px-4 py-3"><button className={button} disabled={blocked} onClick={()=>{resetSelection();setSelected(v)}}>查看详情</button></td></tr>)}</tbody></table>{page.items.length===0&&<p className="p-4 text-sm text-muted-foreground">当前页没有业务记录。</p>}<div className="flex gap-2 p-3"><button className={button} disabled={blocked||!query} onClick={()=>move("")}>返回首页</button>{next&&<button className={button} disabled={blocked} onClick={()=>move("?after="+encodeURIComponent(next))}>下一页</button>}{"page" in page&&BigInt(page.page)*BigInt(20)<BigInt(page.total)&&<button className={button} disabled={blocked} onClick={()=>move("?page="+(page.page+1))}>下一页</button>}</div></div>}
  {selected&&<section className="rounded-lg border border-border bg-card p-5 space-y-4"><div className="flex justify-between gap-3"><h3 className="font-semibold break-all">{selected.title}</h3><button className={button} disabled={blocked} onClick={resetSelection}>关闭详情</button></div><dl className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2"><div><dt className="text-muted-foreground">记录编号</dt><dd className="break-all">{selected.id}</dd></div><div><dt className="text-muted-foreground">当前状态</dt><dd>{stateLabel(selected.state)}</dd></div><div><dt className="text-muted-foreground">记录版本</dt><dd>{selected.revision}</dd></div><div><dt className="text-muted-foreground">附件数量</dt><dd>{selected.attachmentCount}</dd></div><div><dt className="text-muted-foreground">记录时间</dt><dd>{"createdAt" in selected?selected.createdAt:selected.updatedAt}</dd></div>{"kind" in selected&&<div><dt className="text-muted-foreground">业务类型</dt><dd>{{official:"官方供货",selected:"硕米优选",connection:"货盘对接"}[selected.kind]}</dd></div>}</dl>
   <ReviewDetail key={selected.id+":"+selected.revision} mode={mode} row={selected} actorId={actorId} page={page&&"page" in page?page.page:1} blocked={blocked}/>
   {mode==="publication"&&<p className="text-sm text-muted-foreground">申请通过不等于已发布。发布及下架操作仍待真实状态和权限联动验收。</p>}
   {mode==="ecology"&&<p className="text-sm text-muted-foreground">请核验原申请资料及附件，正式审核决策仍待联动验收。</p>}
   {mode==="supply"&&<p className="text-sm text-muted-foreground">请核验原申请资料及历史记录；通过及驳回仍待联动验收。</p>}
   {canRequestSupplement(mode,selected)&&<div className="space-y-2 border-t border-border pt-4"><h4 className="font-medium">要求补充资料</h4><label className="block text-sm" htmlFor="supplement-note">需要补充的内容（必填）</label><textarea id="supplement-note" className="w-full rounded-md border border-border bg-background p-3 text-sm" rows={3} maxLength={2000} value={note} disabled={blocked} onChange={e=>{setNote(e.target.value);setConfirm(false)}}/><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirm} disabled={blocked} onChange={e=>setConfirm(e.target.checked)}/>我已核对当前申请编号和版本，确认向申请方发出以上补充要求。</label><button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={blocked||!confirm||!note.trim()} onClick={submit}>{busy?"提交中…":"确认要求补充"}</button></div>}
   {mode!=="ecology"&&canHistory&&<div className="space-y-2 border-t border-border pt-4"><h4 className="font-medium">业务历史记录</h4>{historyNotice&&<p role="status" className="text-sm">{historyNotice}</p>}{history&&<><p className="text-sm text-muted-foreground">原服务记录总数：{history.total}</p>{history.items.map(v=><div key={v.id} className="border-b border-border pb-2 text-sm"><p>{actionLabel(v.action)} · {stateLabel(v.state)}</p><p className="text-muted-foreground">{v.createdAt} · 操作人 {v.actorId}</p><p className="whitespace-pre-wrap break-all">{v.note}</p></div>)}{history.items.length===0&&<p className="text-sm">当前页没有历史记录。</p>}<button className={button} disabled={blocked||!historyCursor} onClick={()=>setHistoryCursor("")}>历史首页</button>{history.nextCursor&&<button className={button} disabled={blocked} onClick={()=>setHistoryCursor(history.nextCursor!)}>下一页历史</button>}</>}</div>}
  </section>}
 </section>
}
