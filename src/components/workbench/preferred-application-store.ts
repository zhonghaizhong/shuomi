"use client";
import {withDemoReviewLock} from "./admin-demo-review";
import {preferredWarehouseKey,readPreferredWarehouseRegister,findVerifiedPreferredWarehouse,type PreferredWarehouseRow} from "./preferred-warehouse-register";
import {preferredDemoQuotes,projectDemoProviderQuotes,readDemoProviderPrice,readDemoDeliveryTerms,type DemoProviderQuote} from "./provider-demo-pricing";
import {readSelectedCategoryDemo} from "./selected-category-demo";
import {selectedCategoryForProduct} from "@/lib/workbench/selected-category-contract";
import {readOwnProducts,ownProductUpdated,type OwnProductRecord} from "./showcase-own-product-data";
import {SHUOMI_ADAPTATION_TEMPLATE_ID,SHUOMI_ADAPTATION_TEMPLATE_NAME} from "./showcase-agent-template-store";
import {readOptimizedDatasets,optimizedDatasetsChanged,type OptimizedDataset,type OptimizedDatasetProduct} from "./showcase-optimized-datasets";

/** Showcase-only, tenant/member scoped preferred-supplier application records.
 * A browser demo decision is not an authenticated platform moderation result.
 * Production must persist applications and authorize review/publishing server-side.
 */
export type PreferredDecision="待审核"|"已通过"|"未通过";
export type PreferredSupply={stock:string;moq:string;dispatch:string;origin:string;pricing:string;returns:string; supplyKind?:"现货"|"定制"|"POD";warehouseMode?:"硕米仓库"|"已验证自有仓"|"新增自有仓";warehouseId?:string;warehouseName?:string;warehouseAddress?:string;currency?:string;unitPrice?:string;maxQuantity?:string;dropship?:boolean;packageWeight?:string;packageSize?:string;shippingCountries?:string;skuPrices?:Record<string,{price:string;quantity:string;moq?:string;weight?:string;size?:string}>;skuOverrides?:Record<string,{price?:string;quantity?:string;moq?:string;weight?:string;size?:string}>;defaultSkuQuantity?:string;defaultSkuMoq?:string;supplierName?:string;supplierContact?:string;supplierPhone?:string;supplierLocation?:string;supplierAgreement?:boolean;productionCapacity?:string; tierPrices?:string};
export const emptyPreferredSupply:PreferredSupply={stock:"",moq:"",dispatch:"",origin:"",pricing:"",returns:""};
export type PreferredSkuSnapshot={id:number;skuCode:string;name:string;images:string[]};
export type PreferredProductSnapshot={
 sourceProductId:string;sku:string;name:string;image:string;category:string;
 batchId:string;versionId:string;versionName:string;platform:string;site:string;
 description:string;skuCount:number;
 /** Captured at application submission; never hydrate from editable source after approval. */
 skuSnapshots?:PreferredSkuSnapshot[];
};
export function preferredApprovedImages(product:PreferredProductSnapshot):string[]{
 return [...new Set([product.image,...(product.skuSnapshots??[]).flatMap(s=>s.images)].filter((s):s is string=>typeof s==="string"&&s.trim().length>0))];
}
export function preferredApprovedSku(product:PreferredProductSnapshot,offerKey:string):PreferredSkuSnapshot|undefined{
 return product.skuSnapshots?.find(s=>offerKey===product.sourceProductId+":"+String(s.id));
}
/** Legacy rows retain only their recorded main image and opaque SKU offer keys. Do not substitute live source photos. */
export function preferredApprovedSkuId(product:PreferredProductSnapshot,offerKey:string):string{
 return preferredApprovedSku(product,offerKey)?.skuCode||offerKey;
}
export type PreferredApplicationRecord={
 id:string;createdAt:string;updatedAt:string;status:PreferredDecision;
 reviewNote:string;reviewOrigin:"未审核"|"仅演示";
 products:PreferredProductSnapshot[];supply:PreferredSupply;
 secondaryOptimization?: "待二次优化"|"已完成";
 imageOptimizationRequired?:boolean; originalProducts?:PreferredProductSnapshot[]; imageOptimizationStatus?:ImageOptimizationTask["status"];
};
export type PreferredCandidate={
 product:OwnProductRecord;optimized?:OptimizedDataset;
 snapshot?:PreferredProductSnapshot;
 status:"待申请"|"审核中"|"审核未通过"|"待二次优化"|"待上架"|"已入选";
 lastRejected?:string;
};
const key=(org:string,member:string)=>"shuomi:preferred-applications-demo-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
// Explicit administrator-demo workspace only. Share bounded submitted product and supply materials for this demo only; never contacts, phone, street address or private documents.
export const preferredReviewBridgePrefix="shuomi:admin-review-demo-v1:selection:";
const bridgeScope=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin";
const bridgeKey=(id:string)=>preferredReviewBridgePrefix+encodeURIComponent(id);
type ReviewSku={id:number;code:string;name:string;images:string[];imageCount:number;price?:string;quantity?:string;moq?:string;weight?:string;size?:string};
type PreferredReviewSummary={products:{name:string;skuCodes:string[];versionName:string;sourceProductId?:string;category?:string;description?:string;image?:string;skus?:ReviewSku[]}[];supplyKind:string;warehouseMode:string;origin:string;dispatch:string;agreement:boolean;returns?:string;moq?:string;currency?:string;stock?:string;productionCapacity?:string;supplierName?:string;warehouseName?:string;tierPrices?:string};
function preferredReviewSummary(row:PreferredApplicationRecord):PreferredReviewSummary|undefined{
 if(row.products.length>100||row.products.some(p=>p.skuCount>256))return undefined;
 // Only the designated demo workspace. Keep the immutable submission snapshot
 // bounded; unsupported images are explicitly unavailable, not substituted.
 let imageBudget=384000;
 const safeImage=(src:string):string=>{
  if(typeof src!=="string"||src.length>imageBudget||!(/^(?:\/shuomi\/assets\/|\/assets\/)[a-zA-Z0-9_./%-]+$/.test(src)&&!src.includes("..")||/^https:\/\/[^\s<>"']+$/i.test(src)||/^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(src)))return "";
  imageBudget-=src.length;return src;
 };
 const bounded=(v:unknown,max=200)=>typeof v==="string"?v.slice(0,max):"";
 return {products:row.products.map(p=>({name:bounded(p.name),skuCodes:(p.skuSnapshots?.map(s=>s.skuCode)??[]).slice(0,256).map(s=>bounded(s,128)),versionName:bounded(p.versionName),sourceProductId:bounded(p.sourceProductId,128),category:bounded(p.category),description:bounded(p.description,2000),image:safeImage(p.image),skus:(p.skuSnapshots??[]).slice(0,256).map(s=>{const offer=row.supply.skuPrices?.[p.sourceProductId+":"+s.id];return {id:s.id,code:bounded(s.skuCode,128),name:bounded(s.name),images:[...new Set(s.images)].slice(0,8).map(safeImage).filter(Boolean),imageCount:s.images.length,price:bounded(offer?.price,40),quantity:bounded(offer?.quantity,40),moq:bounded(offer?.moq,40),weight:bounded(offer?.weight,40),size:bounded(offer?.size,100)}})})),supplyKind:row.supply.supplyKind??"",warehouseMode:row.supply.warehouseMode??"",origin:bounded(row.supply.origin),dispatch:bounded(row.supply.dispatch),agreement:row.supply.supplierAgreement===true,returns:bounded(row.supply.returns,1000),moq:bounded(row.supply.moq,40),currency:bounded(row.supply.currency,16),stock:bounded(row.supply.stock,40),productionCapacity:bounded(row.supply.productionCapacity,200),supplierName:bounded(row.supply.supplierName,200),warehouseName:bounded(row.supply.warehouseName,200),tierPrices:bounded(row.supply.tierPrices,1000)};
}
type ImageOptimizationResult={productId:string;skuId:number;images:string[]};
type ImageOptimizationTask={id:string;agentId:string;status:"待执行"|"待提交结果"|"待确认优化结果"|"已确认";results?:ImageOptimizationResult[];confirmedAt?:string;source?:string};
type BridgeReview={imageOptimizationRequired?:boolean;imageOptimization?:ImageOptimizationTask;schema:1;section:"selectionReview";id:string;organizationId:string;memberId:string;productCount:number;skuCount:number;createdAt:string;status:PreferredDecision;updatedAt:string;reviewNote?:string;productKeys?:string[];preferredSummary?:PreferredReviewSummary};
function readBridge(org:string,member:string,id:string):BridgeReview|null{
 if(!bridgeScope(org,member))return null;
 try{const x=JSON.parse(localStorage.getItem(bridgeKey(id))||"null");return x?.schema===1&&x.section==="selectionReview"&&x.id===id&&x.organizationId===org&&x.memberId===member&&["待审核","已通过","未通过"].includes(x.status)?x:null}catch{return null}
}
function shareBridge(org:string,member:string,row:PreferredApplicationRecord,productKeys?:string[]){
 if(!bridgeScope(org,member))return;
 try{const old=readBridge(org,member,row.id);if(old&&old.status!=="待审核")return;
 const record:BridgeReview={...(row.imageOptimizationRequired?{imageOptimizationRequired:true}:{}),...(old?.imageOptimization?{imageOptimization:old.imageOptimization}:{}),schema:1,section:"selectionReview",id:row.id,organizationId:org,memberId:member,productCount:row.products.length,skuCount:row.products.reduce((n,p)=>n+p.skuCount,0),...((productKeys||old?.productKeys)?{productKeys:productKeys||old?.productKeys}:{}),createdAt:row.createdAt,status:row.status,updatedAt:row.updatedAt,...(old?.preferredSummary?{preferredSummary:old.preferredSummary}:row.status==="待审核"?{preferredSummary:preferredReviewSummary(row)}:{}),...(row.status!=="待审核"?{reviewNote:row.reviewNote.slice(0,500)}:{})};
 localStorage.setItem(bridgeKey(row.id),JSON.stringify(record));}catch{throw Error("演示审核队列保存失败，请检查浏览器存储权限")}
}
function confirmedOptimizedProducts(row:PreferredApplicationRecord,review:BridgeReview|null):PreferredProductSnapshot[]|null{
 const t=review?.imageOptimization,original=row.originalProducts??row.products;
 if(!review?.imageOptimizationRequired||review.status!=="已通过"||!t||t.id!=="IMG-OPT-"+row.id||t.agentId!==SHUOMI_ADAPTATION_TEMPLATE_ID||t.status!=="已确认"||!t.confirmedAt||!Number.isFinite(Date.parse(t.confirmedAt))||t.source!==JSON.stringify(review.preferredSummary)||!Array.isArray(t.results))return null;
 const expected=original.flatMap(p=>(p.skuSnapshots??[]).map(s=>({p,s})));
 if(!expected.length||expected.length!==original.reduce((n,p)=>n+p.skuCount,0)||t.results.length!==expected.length||expected.some(({p,s})=>{const matches=t.results!.filter(x=>x.productId===p.sourceProductId&&x.skuId===s.id);return matches.length!==1||!Array.isArray(matches[0].images)||!matches[0].images.length||matches[0].images.length>8||matches[0].images.some(src=>typeof src!=="string"||src.length>384000||!(/^(?:\/shuomi\/assets\/|\/assets\/)[a-zA-Z0-9_./%-]+$/.test(src)&&!src.includes("..")||/^https:\/\/[^\s<>"']+$/i.test(src)||/^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(src))||preferredApprovedImages(p).includes(src))}))return null;
 return original.map(p=>{const skuSnapshots=p.skuSnapshots!.map(s=>({...s,images:[...t.results!.find(x=>x.productId===p.sourceProductId&&x.skuId===s.id)!.images]}));return {...p,skuSnapshots,image:skuSnapshots[0].images[0],versionId:t.id+":"+p.sourceProductId,versionName:SHUOMI_ADAPTATION_TEMPLATE_NAME+" · 已确认图片优化"}})
}
export const preferredPublicationSourcePrefix="shuomi:preferred-publication-source-demo-v1:";
export const preferredPublicationDecisionPrefix="shuomi:preferred-publication-decision-demo-v1:";
export type PreferredDemoPublicationSource={schema:1;organizationId:string;memberId:string;applicationId:string;productId:string;versionId:string;name:string;skuCount:number;quoteIds:string[];optimizationComplete:boolean;imageOptimizationTaskId?:string;hasProductMaterials:boolean;platformSkuIds?:string[]};
export function projectPreferredPublicationSources(org:string,member:string,rows:readonly PreferredApplicationRecord[]){
 if(!bridgeScope(org,member))return;
 const quotes=preferredDemoQuotes(org,member,rows);
 projectDemoProviderQuotes(quotes);
 const seen=new Set<string>();
 for(const row of [...rows].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))){
  const review=readBridge(org,member,row.id);
  if(row.status!=="已通过"||review?.status!=="已通过")continue;
  const required=row.imageOptimizationRequired||review.imageOptimizationRequired,confirmed=required?confirmedOptimizedProducts(row,review):null;
  for(const p of row.products){
   const productId="OWN-DEMO-"+p.sourceProductId;
   if(seen.has(productId))continue;seen.add(productId);
   const q=quotes.filter(q=>q.applicationId===row.id&&q.sourceProductId===p.sourceProductId);
   const source:PreferredDemoPublicationSource={schema:1,organizationId:org,memberId:member,applicationId:row.id,productId,versionId:p.versionId,name:p.name,skuCount:p.skuCount,quoteIds:q.map(x=>x.id).sort(),optimizationComplete:row.secondaryOptimization==="已完成"&&(!required||!!confirmed&&confirmed.some(x=>JSON.stringify(x)===JSON.stringify(p))),...(required&&confirmed?{imageOptimizationTaskId:review.imageOptimization!.id}:{}),hasProductMaterials:!!p.name.trim()&&!!p.description.trim()&&preferredApprovedImages(p).length>0,...(row.supply.warehouseMode==="硕米仓库"&&p.skuSnapshots?.length===p.skuCount?{platformSkuIds:p.skuSnapshots.map(s=>s.skuCode).sort()}: {})};
   const k=preferredPublicationSourcePrefix+encodeURIComponent(productId),v=JSON.stringify(source);
   try{const raw=localStorage.getItem(k);const prior=JSON.parse(raw||"null");if(prior?.applicationId===row.id&&prior.optimizationComplete&&!source.optimizationComplete)continue;if(raw!==v)localStorage.setItem(k,v)}catch{/* unavailable source cannot authorize publication */}
  }
 }
}
/** Only explicitly released new products enter the showcase marketplace.
 * Legacy fixed catalog fixtures have a separate, existing publication path. */
export function isPreferredDemoReleased(org:string,member:string,applicationId:string,product:PreferredProductSnapshot){
 const review=readBridge(org,member,applicationId);
 if(!bridgeScope(org,member)||review?.status!=="已通过")return false;
 if(review.imageOptimizationRequired&&(!review.imageOptimization||review.imageOptimization.status!=="已确认"||product.versionId!==review.imageOptimization.id+":"+product.sourceProductId))return false;
 try{
  const id="OWN-DEMO-"+product.sourceProductId;
  const source=JSON.parse(localStorage.getItem(preferredPublicationSourcePrefix+encodeURIComponent(id))||"null") as PreferredDemoPublicationSource|null;
  const decision=JSON.parse(localStorage.getItem(preferredPublicationDecisionPrefix+encodeURIComponent(id))||"null");
  return !!selectedCategoryForProduct(readSelectedCategoryDemo(localStorage),id)&&!!source&&source.schema===1&&source.organizationId===org&&source.memberId===member&&source.applicationId===applicationId&&source.productId===id&&source.versionId===product.versionId&&source.optimizationComplete&&(!review.imageOptimizationRequired||source.imageOptimizationTaskId===review.imageOptimization?.id)&&source.hasProductMaterials&&source.skuCount===product.skuCount&&decision?.schema===1&&decision.productId===id&&decision.active===true&&decision.source===JSON.stringify(source)&&Array.isArray(decision.prices)&&decision.prices.length===source.quoteIds.length&&source.quoteIds.length===source.skuCount&&source.quoteIds.every((q,i)=>{const quote=JSON.parse(localStorage.getItem("shuomi:provider-pricing-demo-v1:quote:"+q)||"null") as DemoProviderQuote|null;return quote?.id===q&&quote.applicationId===applicationId&&quote.sourceProductId===product.sourceProductId&&typeof decision.prices[i]==="string"&&decision.prices[i]===localStorage.getItem("shuomi:provider-pricing-demo-v1:decision:"+q)&&!!readDemoProviderPrice(quote)&&!!readDemoDeliveryTerms(quote)});
 }catch{return false}
}
export const preferredApplicationChanged="shuomi:preferred-applications-changed";
const signal=(org:string,member:string)=>{window.dispatchEvent(new CustomEvent(preferredApplicationChanged,{detail:{organizationId:org,memberId:member}}));};
export function readPreferredApplications(org:string,member:string):PreferredApplicationRecord[]{
 if(typeof window==="undefined")return [];
 try{
  const data:unknown=JSON.parse(sessionStorage.getItem(key(org,member))||"[]");
  const rows=Array.isArray(data)?data.filter((row):row is PreferredApplicationRecord=>
   Boolean(row&&typeof row==="object"&&typeof row.id==="string"&&["待审核","已通过","未通过"].includes(row.status)&&Array.isArray(row.products)&&row.supply&&typeof row.createdAt==="string")
  ):[];
  let changed=false;
  const next=rows.map(row=>{
   const review=readBridge(org,member,row.id);if(!review||review.status==="待审核")return row;
   let result=row;
   if(row.status==="待审核"){const approved=review.status==="已通过";result={...row,status:review.status,updatedAt:review.updatedAt,reviewOrigin:"仅演示",secondaryOptimization:approved?"待二次优化":undefined,reviewNote:approved?"后台演示审核通过，待官方模板二次优化；尚未进入优选展示。"+(review.reviewNote?" 审核意见："+review.reviewNote:""):review.reviewNote||"后台演示审核未通过，请补充后重新申请。"}}
   if(result.status==="已通过"&&(result.imageOptimizationRequired||review.imageOptimizationRequired)){
    const products=confirmedOptimizedProducts(result,review);
    result={...result,imageOptimizationRequired:true,imageOptimizationStatus:review.imageOptimization?.status,secondaryOptimization:products?"已完成":"待二次优化",...(products?{originalProducts:result.originalProducts??result.products,products}:{})};
   }
   if(JSON.stringify(result)!==JSON.stringify(row))changed=true;
   return result;
  });
  if(changed)sessionStorage.setItem(key(org,member),JSON.stringify(next));
  projectPreferredPublicationSources(org,member,next);
  return next;
 }catch{return []}
}
function findOptimizedProduct(own:OwnProductRecord,versions:OptimizedDataset[]){
 const matches:{dataset:OptimizedDataset;entry:OptimizedDatasetProduct}[]=[];
 for(const dataset of versions){
  if(dataset.sourceKind!=="自有商品库"||dataset.sourceBatchId!==own.batchId)continue;
  for(const entry of dataset.products){
   if(entry.sourceProductId===own.id||
    (entry.skuCodes?.length>0&&own.skus.some(sku=>Boolean(sku.skuCode)&&entry.skuCodes.includes(sku.skuCode!)))){
    matches.push({dataset,entry});
   }
  }
 }
 matches.sort((a,b)=>b.dataset.version-a.dataset.version||String(b.dataset.createdAt).localeCompare(String(a.dataset.createdAt)));
 return matches[0];
}
export function readPreferredCandidates(org:string,member:string):PreferredCandidate[]{
 const own=readOwnProducts(org,member),applications=readPreferredApplications(org,member);
 // Candidate source is the approved own-product library only.
 return own.filter(p=>p.status==="已入库"&&!p.missing.length&&p.skus.length>0).map(product=>{
  const latest=applications.filter(record=>record.products.some(p=>p.sourceProductId===product.id))
   .sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  const sourceSnapshot:PreferredProductSnapshot={
   sourceProductId:product.id,
   sku:product.skus.map(p=>p.skuCode||String(p.id)).join(" / "),
   name:product.skus[0].name,
   image:product.skus[0].images.find(Boolean)||"",
   category:product.name,
   batchId:product.batchId,
   versionId:"shuomi-own-intake:"+product.id,
   versionName:"自有商品已入库",
   platform:"硕米平台",
   site:"自有商品库",
   description:product.skus[0].description,
   skuCount:product.skus.length,
   skuSnapshots:product.skus.map(s=>({id:s.id,skuCode:s.skuCode||String(s.id),name:s.name,images:[...s.images]}))
  };
  const status:PreferredCandidate["status"]=latest?.status==="已通过"
    ?latest.secondaryOptimization==="已完成"?(isPreferredDemoReleased(org,member,latest.id,latest.products.find(p=>p.sourceProductId===product.id)!)?"已入选":"待上架"):"待二次优化"
    :latest?.status==="待审核"?"审核中"
    :latest?.status==="未通过"?"审核未通过":"待申请";
  return {product,snapshot:sourceSnapshot,status,
   lastRejected:latest?.status==="未通过"?latest.reviewNote:undefined};
 });
}
function validateSupply(supply:PreferredSupply){
 const moq=Number(supply.moq),stock=Number(supply.stock);
 if(!Number.isSafeInteger(moq)||moq<1)throw Error("请填写有效的最小起订量");
 if(!Number.isSafeInteger(stock)||stock<1||moq>stock)throw Error("请填写有效的可售库存或可接单量，且不能小于起订量");
 if(!supply.dispatch.trim()||!supply.origin.trim())throw Error("请补充发货或生产时效及发货地");
 if(supply.supplyKind){
  if(!supply.supplierName?.trim()||!supply.supplierContact?.trim()||!supply.supplierPhone?.trim()||!supply.supplierAgreement)throw Error("请完善供应商档案并同意合作规则");
  // Each SKU owns its own price, weight and dimensions; bulk defaults are optional.
  // Destination coverage and aftersales terms are agreed with the Shuomi account manager, not collected here.
  if(supply.supplyKind==="现货"&&supply.warehouseMode==="新增自有仓"&&(!supply.warehouseName?.trim()||!supply.warehouseAddress?.trim()))throw Error("请填写新增自有仓名称与地址以提交仓库验证");
  if(supply.supplyKind==="现货"&&supply.warehouseMode==="已验证自有仓"&&!supply.warehouseId)throw Error("请选择已验证的自有仓库");
  const skuOffers=Object.values(supply.skuPrices??{});
  if(!skuOffers.length||skuOffers.some(v=>!Number.isFinite(Number(v.price))||Number(v.price)<=0||!Number.isSafeInteger(Number(v.quantity))||Number(v.quantity)<0||
   (v.moq!==undefined&&(!Number.isSafeInteger(Number(v.moq))||Number(v.moq)<1))||
   (!v.weight?.trim()||!Number.isFinite(Number(v.weight))||Number(v.weight)<=0)||
   (!v.size?.trim()||!/^\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*$/.test(v.size))))
   throw Error("请补充有效的 SKU 报价、库存、起订量及包装规格（长×宽×高）");

 }
}

export function submitPreferredDemoApplication(org:string,member:string,productIds:string[],supply:PreferredSupply,productKeys?:string[]):PreferredApplicationRecord{
 if(typeof window==="undefined")throw Error("演示申请只能在浏览器中操作");
 const ids=[...new Set(productIds)];
 if(!ids.length)throw Error("请先选择至少一件可申请商品");
 validateSupply(supply);
 const candidates=readPreferredCandidates(org,member);
 const eligible=ids.map(id=>candidates.find(c=>c.product.id===id));
 if(eligible.some(c=>!c||!["待申请","审核未通过"].includes(c.status)||!c.snapshot))throw Error("所选商品已变化或尚未完成自有商品入库审核或已发起优选申请，请刷新商品列表");
 const now=new Date().toISOString();
 const row:PreferredApplicationRecord={
  id:"SQ-DEMO-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase(),
  createdAt:now,updatedAt:now,status:"待审核",imageOptimizationRequired:bridgeScope(org,member),
  reviewNote:"演示申请已记录，等待审核。正式业务需要服务端审核与通知。",
  reviewOrigin:"未审核",
  products:eligible.map(c=>({...c!.snapshot!})),supply:{...supply}
 };
 const records=readPreferredApplications(org,member);
 const warehouseKey=preferredWarehouseKey(org);
 let previousWarehouseRaw:string|null=null,newWarehouse:PreferredWarehouseRow|undefined,warehouseRows:PreferredWarehouseRow[]=[];
 if(supply.supplyKind==="现货"&&supply.warehouseMode==="已验证自有仓"){
  if(!findVerifiedPreferredWarehouse(org,supply))throw Error("仓库验证状态已变化，请重新选择");
 }
 if(supply.supplyKind==="现货"&&supply.warehouseMode==="新增自有仓"){
  previousWarehouseRaw=localStorage.getItem(warehouseKey);
  warehouseRows=readPreferredWarehouseRegister(org);
  const name=supply.warehouseName!.trim(),address=supply.warehouseAddress!.trim();
  if(name.length>200||address.length>500)throw Error("仓库名称或地址过长");
  if(warehouseRows.some(w=>w.name===name&&w.address===address&&w.status!=="验证失效"))throw Error("相同仓库已有申请，请等待验证或选择已验证仓库");
  newWarehouse={id:"WH-DEMO-"+crypto.randomUUID(),name,address,status:"待验证",revision:1,applicationId:row.id,createdAt:now};
  row.supply={...row.supply,warehouseId:newWarehouse.id,warehouseName:name,warehouseAddress:address};
 }
 sessionStorage.setItem(key(org,member),JSON.stringify([row,...records]));
 try{
  if(newWarehouse)localStorage.setItem(warehouseKey,JSON.stringify([...warehouseRows,newWarehouse]));
  shareBridge(org,member,row,productKeys);
 }catch(e){
  sessionStorage.setItem(key(org,member),JSON.stringify(records));
  if(newWarehouse){if(previousWarehouseRaw===null)localStorage.removeItem(warehouseKey);else localStorage.setItem(warehouseKey,previousWarehouseRaw)}
  throw e
 }
 signal(org,member);
 return row;
}
/** Hash only opaque demo source IDs; no product names, supplier data or prices enter the shared queue. */
export async function submitPreferredDemoApplicationLocked(org:string,member:string,productIds:string[],supply:PreferredSupply){
 if(!bridgeScope(org,member))return submitPreferredDemoApplication(org,member,productIds,supply);
 const fingerprints=await Promise.all([...new Set(productIds)].map(async id=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(org+":"+member+":"+id)))).map(x=>x.toString(16).padStart(2,"0")).join("")));
 return withDemoReviewLock(()=>{
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k?.startsWith(preferredReviewBridgePrefix))continue;
   const id=decodeURIComponent(k.slice(preferredReviewBridgePrefix.length)),row=readBridge(org,member,id);
   if(row&&row.status!=="未通过"&&Array.isArray(row.productKeys)&&row.productKeys.some(p=>fingerprints.includes(p)))throw Error("所选商品已有待审核或已通过的申请，请在原申请页面查看。");
  }
  return submitPreferredDemoApplication(org,member,productIds,supply,fingerprints);
 });
}
/** Explicit demo review controls; never imply the browser has authority to approve real suppliers. */
export function simulatePreferredReview(org:string,member:string,id:string,decision:"已通过"|"未通过",reason?:string):PreferredApplicationRecord{
 if(typeof window==="undefined")throw Error("当前无法执行演示审核");
 const rows=readPreferredApplications(org,member),row=rows.find(item=>item.id===id);
 if(!row||row.status!=="待审核")throw Error("仅允许审核当前账号下的待审核演示申请");
 if(row.imageOptimizationRequired)throw Error("请由管理后台审核客户端提交的申请");
 const next={...row,status:decision,secondaryOptimization:decision==="已通过"?"待二次优化" as const:undefined,updatedAt:new Date().toISOString(),reviewOrigin:"仅演示" as const,
  reviewNote:decision==="已通过"?"演示申请审核通过，待使用官方「硕米适配」模板完成二次优化；尚未进入优选展示。":reason?.trim()||"演示审核未通过：请补充资料后重新发起申请。"};
 shareBridge(org,member,next);
 sessionStorage.setItem(key(org,member),JSON.stringify(rows.map(item=>item.id===id?next:item)));
 signal(org,member);
 return next;
}
export async function simulatePreferredReviewLocked(org:string,member:string,id:string,decision:"已通过"|"未通过",reason?:string){
 return bridgeScope(org,member)?withDemoReviewLock(()=>simulatePreferredReview(org,member,id,decision,reason)):simulatePreferredReview(org,member,id,decision,reason);
}
/** Explicit second-stage demo operation after a distinct preferred application approval.
 * It preserves the source-product version and never pretends that an AI model ran.
 */
export function completePreferredSecondaryOptimizationDemo(org:string,member:string,id:string):PreferredApplicationRecord{
 const rows=readPreferredApplications(org,member);
 const row=rows.find(item=>item.id===id);
 if(!row||row.status!=="已通过")throw Error("优选申请审核通过后才可执行二次优化");
 if(row.imageOptimizationRequired||readBridge(org,member,id)?.imageOptimizationRequired)throw Error("图片优化由平台指定智能体任务处理，必须确认优化结果后才可上架");
 if(row.secondaryOptimization==="已完成")return row;
 const own=readOwnProducts(org,member);
 if(row.products.some(p=>!own.some(source=>source.id===p.sourceProductId&&source.status==="已入库")))
  throw Error("原始自有商品已不存在或未入库，无法完成二次优化");
 const next:PreferredApplicationRecord={
  ...row,secondaryOptimization:"已完成",updatedAt:new Date().toISOString(),
  products:row.products.map(product=>({
   ...product,
   versionId:"shuomi-official-secondary-demo:"+SHUOMI_ADAPTATION_TEMPLATE_ID+":"+product.sourceProductId,
   versionName:SHUOMI_ADAPTATION_TEMPLATE_NAME+" · 二次优化（演示）"
  })),
  reviewNote:"申请审核已通过；已使用官方「硕米适配」模板完成本地演示字段整理，非真实 AI 生成或正式平台发布。"
 };
 sessionStorage.setItem(key(org,member),JSON.stringify(rows.map(item=>item.id===id?next:item)));
 projectPreferredPublicationSources(org,member,[next]);
 signal(org,member);
 return next;
}
/** Only approved snapshots appear in the preferred showcase; originals are untouched. */
export function readDemoSelectedCatalog(org:string,member:string):{applicationId:string;product:PreferredProductSnapshot;supply:PreferredSupply;reviewOrigin:string}[]{
 const map=new Map<string,{applicationId:string;product:PreferredProductSnapshot;supply:PreferredSupply;reviewOrigin:string}>();
 for(const record of readPreferredApplications(org,member).filter(row=>row.status==="已通过"&&row.secondaryOptimization==="已完成")){
  for(const product of record.products)if(!map.has(product.sourceProductId))map.set(product.sourceProductId,{
   applicationId:record.id,product,supply:record.supply,reviewOrigin:record.reviewOrigin
  });
 }
 return [...map.values()];
}
export {ownProductUpdated,optimizedDatasetsChanged};
