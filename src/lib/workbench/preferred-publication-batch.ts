import type {SelectedCategoryState} from "./selected-category-contract";
import {preferredPublicationIssues,preferredPublicationFingerprint,publishPreferredProduct,withdrawPreferredProduct,type PreferredPublication,type PreferredPublicationCandidate} from "./preferred-publication-contract";

export type PreferredPublicationBook=Readonly<{revision:number;rows:readonly PreferredPublication[]}>;
export type PreferredPublicationSources=Readonly<{categories:SelectedCategoryState;candidates:readonly PreferredPublicationCandidate[]}>;
export type PublicationOperation="publish"|"withdraw";
export type PublicationLine=Readonly<{productId:string;expectedRevision:number;fingerprint?:string;issues:readonly string[]}>;
export type PublicationPlan=Readonly<{operation:PublicationOperation;bookRevision:number;lines:readonly PublicationLine[]}>;
/** Caller must load verified sources and publication rows in the same server transaction. */
export function previewPreferredPublication(book:PreferredPublicationBook,sources:PreferredPublicationSources,operation:PublicationOperation,ids:readonly string[]):PublicationPlan{
 if(!ids.length||ids.length>500||new Set(ids).size!==ids.length||ids.some(id=>!id.trim()))throw Error("请选择不重复的商品（最多500款）");
 if(new Set(book.rows.map(r=>r.productId)).size!==book.rows.length)throw Error("发布记录重复");
 const lines=ids.map(productId=>{
  const prior=book.rows.find(r=>r.productId===productId),expectedRevision=prior?.revision??0;
  if(operation==="withdraw")return {productId,expectedRevision,issues:prior?.status==="published"?[]:["没有可下架的发布版本"]};
  const matches=sources.candidates.filter(c=>c.productId===productId);
  if(matches.length!==1)return {productId,expectedRevision,issues:["缺少唯一可核验的商品发布来源"]};
  const candidate=matches[0],issues=preferredPublicationIssues(candidate,sources.categories);
  return {productId,expectedRevision,issues,...(!issues.length?{fingerprint:preferredPublicationFingerprint(candidate,sources.categories)}:{})};
 });
 return {operation,bookRevision:book.revision,lines};
}
export type PublicationResult=Readonly<{productId:string;status:"success"|"blocked";reason?:string;publication?:PreferredPublication}>;
/** Pure execution: caller commits book and result atomically or commits neither.
 * Failed rows remain unchanged. Retry requires a fresh preview. */
export function executePreferredPublication(book:PreferredPublicationBook,sources:PreferredPublicationSources,plan:PublicationPlan):{book:PreferredPublicationBook;results:PublicationResult[]}{
 if(plan.bookRevision!==book.revision)throw Error("发布目录已变更，请重新预检");
 const fresh=previewPreferredPublication(book,sources,plan.operation,plan.lines.map(l=>l.productId));
 const rows=new Map(book.rows.map(r=>[r.productId,r]));
 let changed=false;
 const results:PublicationResult[]=plan.lines.map((line,i)=>{
  const now=fresh.lines[i],prior=rows.get(line.productId);
  try{
   if(line.issues.length)throw Error(line.issues.join("；"));
   if(now.issues.length)throw Error(now.issues.join("；"));
   if(now.expectedRevision!==line.expectedRevision||now.fingerprint!==line.fingerprint)throw Error("商品来源或发布状态已变化，请重新预检");
   const next=plan.operation==="withdraw"
    ?withdrawPreferredProduct(prior!,line.expectedRevision)
    :publishPreferredProduct(prior,sources.candidates.find(c=>c.productId===line.productId)!,sources.categories,line.expectedRevision,line.fingerprint!);
   rows.set(line.productId,next);if(next!==prior)changed=true;
   return {productId:line.productId,status:"success",publication:next};
  }catch(e){return {productId:line.productId,status:"blocked",reason:e instanceof Error?e.message:"发布处理失败"}}
 });
 return {book:changed?{revision:book.revision+1,rows:[...rows.values()]}:book,results};
}
