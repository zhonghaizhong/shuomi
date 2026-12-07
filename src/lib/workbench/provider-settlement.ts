import {aftercareSettlementCandidate,type AftercareCase} from "./provider-aftercare";
import {type CommerceOrder,type ProviderKind} from "./provider-commerce";
export type SettlementLine=Readonly<{id:string;orderId:string;amountCents:number;kind:"settlement"|"refund_adjustment"|"dispatch_fee";refundIds:readonly string[];at:string}>;
export type SettlementStatement=Readonly<{id:string;cutoff:string;at:string;lineIds:readonly string[];positiveCents:number;adjustmentCents:number;carryInCents:number;payableCents:number;carryOutCents:number}>;
export type SettlementOffset=Readonly<{id:string;statementId:string;lineIds:readonly string[];amountCents:number;at:string;reason:string}>;
export type SettlementBook=Readonly<{offsets?:readonly SettlementOffset[];providerId:string;kind:ProviderKind;currency:string;lines:readonly SettlementLine[];statements:readonly SettlementStatement[]}>;
export type SettlementSource={order:CommerceOrder;cases:readonly AftercareCase[]};
const sum=(ns:readonly number[])=>ns.reduce((a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error("结算金额超出安全范围");return n},0);
export function emptySettlementBook(providerId:string,kind:ProviderKind,currency:string):SettlementBook{return {providerId,kind,currency,lines:[],statements:[]}}
/** Append-only corrections against an unpaid bill. Negative entries may be
 * consumed exactly once, either by a periodic bill or by a bill correction. */
export function statementLineIds(book:SettlementBook,id:string):string[]{return [...(book.statements.find(s=>s.id===id)?.lineIds??[]),...(book.offsets??[]).filter(o=>o.statementId===id).flatMap(o=>o.lineIds)]}
export function statementPayable(book:SettlementBook,id:string):number{
 const s=book.statements.find(s=>s.id===id);if(!s)throw Error("账单不存在");
 const n=s.payableCents-sum((book.offsets??[]).filter(o=>o.statementId===id).map(o=>o.amountCents));
 if(!Number.isSafeInteger(n)||n<0)throw Error("账单修正金额异常");return n;
}
export function usedSettlementLines(book:SettlementBook){return new Set(book.statements.flatMap(s=>statementLineIds(book,s.id)))}
/** A prior refund allocation is covered only after the entire carry chain is
 * cleared and any positive amount of that clearing statement has a matching
 * receipt. Zero-net statements have no cash receipt by design. */
export function settlementAdjustmentCovered(book:SettlementBook,lineId:string,receipts:readonly {statementId:string;amountCents:number}[]){
 const line=book.lines.find(l=>l.id===lineId);
 if(!line||line.kind!=="refund_adjustment"||!Number.isSafeInteger(line.amountCents)||line.amountCents>=0)return false;
 const matches=book.statements.map((st,i)=>({st,i})).filter(({st})=>statementLineIds(book,st.id).includes(lineId));
 if(matches.length!==1)return false;
 const {i}=matches[0];
 for(let index=i;index<book.statements.length;index++){
  const st=book.statements[index],previous=book.statements[index-1];
  if(![st.positiveCents,st.adjustmentCents,st.carryInCents,st.payableCents,st.carryOutCents].every(Number.isSafeInteger)||st.carryInCents!==(previous?.carryOutCents??0)||st.positiveCents<0||st.adjustmentCents>0||st.carryInCents<0)return false;
  const net=st.positiveCents+st.adjustmentCents-st.carryInCents;
  if(!Number.isSafeInteger(net)||st.payableCents!==Math.max(0,net)||st.carryOutCents!==Math.max(0,-net))return false;
  if(st.carryOutCents>0)continue;
  const amount=statementPayable(book,st.id);
  return amount===0||receipts.some(r=>r.statementId===st.id&&r.amountCents===amount);
 }
 return false;
}
export function reconcileUnpaidStatement(book:SettlementBook,input:{id:string;statementId:string;now:string;reason:string;paidIds:readonly string[];pendingIds:readonly string[]}):SettlementBook{
 const st=book.statements.find(s=>s.id===input.statementId);
 if(!st||input.paidIds.includes(st.id)||input.pendingIds.includes(st.id))throw Error("已到账或提现中的账单不得调整");
 if(!input.id||!input.reason.trim()||input.reason.length>500||!Number.isFinite(Date.parse(input.now)))throw Error("请填写有效核对说明");
 if((book.offsets??[]).some(o=>o.id===input.id))throw Error("重复核对指令");
 const original=book.lines.filter(l=>st.lineIds.includes(l.id)&&l.kind==="settlement");
 const related=new Set(original.map(l=>l.orderId)),used=usedSettlementLines(book);
 const candidates=book.lines.filter(l=>l.kind==="refund_adjustment"&&related.has(l.orderId)&&!used.has(l.id)&&Date.parse(l.at)>=Date.parse(st.at));
 if(!candidates.length)throw Error("没有未抵扣的关联退款；已结转的退款需人工核对，不得重复扣减");
 if(candidates.some(l=>l.amountCents>=0||!Number.isSafeInteger(l.amountCents)||book.lines.some(p=>p.kind==="settlement"&&p.orderId===l.orderId&&!st.lineIds.includes(p.id))))throw Error("退款涉及多个账单或金额异常，需人工核对");
 const amountCents=-sum(candidates.map(l=>l.amountCents));
 if(amountCents>statementPayable(book,st.id))throw Error("退款超过本账单可抵扣金额，需人工核对");
 return {...book,offsets:[...(book.offsets??[]),{id:input.id,statementId:st.id,lineIds:candidates.map(l=>l.id),amountCents,at:input.now,reason:input.reason.trim()}]};
}
function validSource(book:SettlementBook,source:SettlementSource){const p=source.order.price;return source.order.paid&&p.providerId===book.providerId&&p.kind===book.kind&&p.currency===book.currency}
export function bookedFor(book:SettlementBook,orderId:string){return sum(book.lines.filter(x=>x.orderId===orderId).map(x=>x.amountCents))}
export function appendRefundAdjustments(book:SettlementBook,sources:readonly SettlementSource[],now:string):SettlementBook{
 const lines=[...book.lines];
 for(const source of sources){
  if(!validSource(book,source))continue;
  const o=source.order,prior=bookedFor({...book,lines},o.id);
  const candidate=aftercareSettlementCandidate(o,source.cases,now,prior).entry;
  if(!candidate||candidate.amountCents>=0)continue;
  const refundIds=o.refunds.map(r=>r.id);
  if(!refundIds.length)throw Error("负向调整缺少已确认退款");
  const id="ADJ:"+o.id+":"+refundIds.slice().sort().join(",");
  if(lines.some(x=>x.id===id))throw Error("调整流水金额异常，请核对历史账");
  lines.push({id,orderId:o.id,amountCents:candidate.amountCents,kind:"refund_adjustment",refundIds,at:now});
 }
 return lines.length===book.lines.length?book:{...book,lines};
}
/** Charge only shipped dispatch lines; stable IDs make reconciliation idempotent. */
export function appendDispatchFees(book:SettlementBook,fees:readonly {id:string;amountCents:number;at:string}[]):SettlementBook{
 if(book.kind!=="preferred")return book;
 const lines=[...book.lines];
 for(const f of fees){
  if(!f.id||!Number.isSafeInteger(f.amountCents)||f.amountCents<0||!Number.isFinite(Date.parse(f.at)))throw Error("代发费用凭证异常");
  if(!f.amountCents)continue;
  const id="DISPATCH-FEE:"+f.id,prior=lines.find(l=>l.id===id);
  if(prior){if(prior.kind!=="dispatch_fee"||prior.amountCents!==-f.amountCents||prior.orderId!==f.id||prior.at!==f.at)throw Error("已入账代发费用不可覆盖");continue}
  lines.push({id,orderId:f.id,amountCents:-f.amountCents,kind:"dispatch_fee",refundIds:[],at:f.at});
 }
 return lines.length===book.lines.length?book:{...book,lines};
}
export function pendingSettlement(book:SettlementBook,sources:readonly SettlementSource[],cutoff:string){
 return sources.filter(s=>validSource(book,s)).flatMap(s=>{
  const entry=aftercareSettlementCandidate(s.order,s.cases,cutoff,bookedFor(book,s.order.id)).entry;
  return entry&&entry.amountCents>0?[{orderId:s.order.id,amountCents:entry.amountCents}]:[];
 });
}
export function closeSettlement(book:SettlementBook,sources:readonly SettlementSource[],input:{id:string;cutoff:string;now:string}):SettlementBook{
 if(!input.id||!Number.isFinite(Date.parse(input.cutoff))||!Number.isFinite(Date.parse(input.now))||Date.parse(input.cutoff)>Date.parse(input.now))throw Error("结算截止时间无效");
 if(book.statements.some(s=>s.id===input.id))return book;
 const next=appendRefundAdjustments(book,sources,input.now);
 const last=next.statements[next.statements.length-1];
 if(last&&Date.parse(input.cutoff)<Date.parse(last.cutoff))throw Error("结算截止日不能早于前期");
 const pending=pendingSettlement(next,sources,input.cutoff);
 const used=usedSettlementLines(next);
 const adjustments=next.lines.filter(x=>(x.kind==="refund_adjustment"||x.kind==="dispatch_fee"&&Date.parse(x.at)<=Date.parse(input.cutoff))&&!used.has(x.id));
 if(!pending.length&&!adjustments.length)throw Error("没有新增可结算记录");
 const added:SettlementLine[]=pending.map(p=>({id:"SET:"+input.id+":"+p.orderId,orderId:p.orderId,amountCents:p.amountCents,kind:"settlement",refundIds:[],at:input.now}));
 const positiveCents=sum(added.map(x=>x.amountCents)),adjustmentCents=sum(adjustments.map(x=>x.amountCents)),carryInCents=last?.carryOutCents??0;
 const net=sum([positiveCents,adjustmentCents,-carryInCents]);
 const statement:SettlementStatement={id:input.id,cutoff:input.cutoff,at:input.now,lineIds:[...added,...adjustments].map(x=>x.id),positiveCents,adjustmentCents,carryInCents,payableCents:Math.max(0,net),carryOutCents:Math.max(0,-net)};
 return {...next,lines:[...next.lines,...added],statements:[...next.statements,statement]};
}
