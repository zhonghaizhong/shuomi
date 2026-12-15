"use client";
import {submitDemoReview,useDemoReview,simulateDemoReviewDecision,readDemoReview,readDemoReviewHistory,withDemoReviewLock,type DemoReview} from "./admin-demo-review";
import {makeDemoProviderQuote,readDemoProviderPrice,providerPricingChanged,providerQuotePrefix} from "./provider-demo-pricing";
import {quoteProviderOrder,type CommerceOrder} from "@/lib/workbench/provider-commerce";
import {evaluateEcologyDispatchWindow,ecologyCoverageAllows,ecologyQualifiedCandidates,ecologyCanViewAssignedOrder} from "@/lib/workbench/ecology-dispatch-region";
import {parseDemoCny} from "./provider-demo-pricing";
import {DemoAftercarePanel} from "./provider-demo-aftercare-panel";
import {readAftercare,readAftercareOrder,caseOpen,aftercareChanged,aftercareKey} from "./provider-demo-aftercare";
import {orderAmounts} from "@/lib/workbench/provider-commerce";
import {readDemoPurchases,reconcileDemoPurchases,commitDemoEcologyWalletPayment,useDemoPurchases} from "./showcase-purchases";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BadgeCheck, Building2, CheckCircle2, ClipboardCheck, Clock3, Search, X, ShieldCheck, FileText, Landmark, Calculator, Scale, Globe, Store, ShoppingCart, Package, Truck, Warehouse, Camera, Image, Video, Palette, Megaphone, BarChart3, Bot, Code, Database, GraduationCap, Headset, Users, Languages, CreditCard, Briefcase, FileSignature, Settings } from "lucide-react";
import styles from "./showcase-ecology-services.module.css";
import {validCredentialPolicy,credentialEvidenceValid,credentialsReady,type CredentialPolicy,type CredentialEvidence,type CredentialApproval} from "@/lib/workbench/ecology-credentials";
import {validMaterialForm,validMaterialAnswers,materialsApproved,registrationFromMaterials,type MaterialForm,type CustomerMaterials,type MaterialField,type MaterialAnswers,type MaterialValue} from "@/lib/workbench/ecology-material-form";

type Service = {
  id: string; name: string; category: string; categoryId?:string; description: string;
  points: readonly string[]; color: string; providerNote: string; Icon: typeof Building2; finalCents?:number;offerRevision?:number;display?:ServiceDisplay;materialForm?:MaterialForm;credentialPolicy?:CredentialPolicy;scope?:string;regionCode?:string;serviceTargetRegion?:string;dispatchPriority?:"customer"|"service"|"pool";dispatchWaitMinutes?:number;dispatchExpand?:boolean;
};
type ServiceDisplay={icon:string;color:string;points:string[];detail:string;duration:string;materials?:string;delivery:string;aftercare:string;tags?:string[];exclusions?:string;steps?:string;notes?:string};
const serviceIcons={building:Building2,badge:BadgeCheck,file:ClipboardCheck,check:CheckCircle2,shield:ShieldCheck,document:FileText,finance:Landmark,tax:Calculator,law:Scale,global:Globe,store:Store,cart:ShoppingCart,product:Package,logistics:Truck,warehouse:Warehouse,photo:Camera,image:Image,video:Video,design:Palette,marketing:Megaphone,analytics:BarChart3,ai:Bot,code:Code,data:Database,training:GraduationCap,support:Headset,people:Users,language:Languages,payment:CreditCard,business:Briefcase,contract:FileSignature,other:Settings};
const serviceColors=["#4fd1bd","#62a9ff","#ad8aff","#f4bf64","#7367F0","#00CFE8","#28C76F","#20B8A6","#FF9F43","#EA5455","#E879AB","#64748B","#4059AD","#8B5CF6","#84CC16","#D97746"];
function validServiceDisplay(d:unknown):d is ServiceDisplay{
 if(!d||typeof d!=="object")return false;
 const v=d as ServiceDisplay;
 return typeof v.icon==="string"&&Object.hasOwn(serviceIcons,v.icon)&&serviceColors.includes(v.color)&&Array.isArray(v.points)&&v.points.length>=1&&v.points.length<=5&&new Set(v.points).size===v.points.length&&v.points.every(t=>typeof t==="string"&&t.trim()===t&&t.length>0&&t.length<=36)&&([[v.detail,1000],[v.duration,100],[v.delivery,1000],[v.aftercare,1000]] as const).every(([t,max])=>typeof t==="string"&&t.trim()===t&&t.length<=max)&&[v.materials,v.exclusions,v.steps,v.notes].every(t=>t===undefined||typeof t==="string"&&t.trim()===t&&t.length<=1000)&&(v.tags===undefined||Array.isArray(v.tags)&&v.tags.length<=6&&new Set(v.tags).size===v.tags.length&&v.tags.every(t=>typeof t==="string"&&t.trim()===t&&t.length>0&&t.length<=10));
}
const services: Service[] = [
  { id: "shuomi-cn-company", name: "中国公司注册", category: "公司注册", description: "中国企业设立资料准备及注册申请办理支持。", points: ["注册方案咨询", "申请资料指导", "办理进度跟进"], color: "#4fd1bd", providerNote: "适用于中国公司注册；具体城市、主体条件及包含费用由硕米确认。", Icon: Building2, finalCents:50000 },
  { id: "shuomi-us-company", name: "美国公司注册", category: "公司注册", description: "美国企业设立资料准备及注册申请办理支持。", points: ["注册方案咨询", "申请资料指导", "办理进度跟进"], color: "#62a9ff", providerNote: "适用于美国公司注册；具体州、主体条件及包含费用由硕米确认。", Icon: Building2, finalCents:80000 },
  { id: "shuomi-cn-trademark", name: "中国商标注册", category: "商标注册", description: "中国商标申请准备及注册办理支持。", points: ["注册前查询", "申请材料整理", "注册进度跟进"], color: "#ad8aff", providerNote: "适用于中国商标注册；申请类别、数量及包含费用由硕米确认。", Icon: BadgeCheck, finalCents:60000 },
];

type PlatformServiceProcurement={id:string;saleId:string;serviceId:string;supplierCents:number;createdAt:string;status:"待接单"|"服务中"|"待硕米审核"|"待用户验收"|"已完成";assignee?:{organizationId:string;memberId:string;offerId:string;providerId?:string};dispatchHistory?:{id:string;mode:"reserved"|"paused"|"pool";at:string;note:string;fingerprint:string;target?:{organizationId:string;memberId:string;providerId:string;qualificationId:string}}[];claimedAt?:string;submittedAt?:string;reviewedAt?:string;completedAt?:string;workflowVersion?:1;acceptanceReview?:{deliveryId:string;reason:string;at:string;status:"待硕米审核"|"已退回整改"|"已驳回";reviewNote?:string;reviewedAt?:string};acceptanceHistory?:{deliveryId:string;reason:string;at:string;status:string;reviewNote?:string;reviewedAt?:string}[];supplementHistory?:{status:string;note:string;at:string;reviewNote?:string}[];supplement?:{status:"待硕米审核"|"待客户补充"|"待复审"|"已完成"|"已驳回";note:string;at:string;reviewNote?:string};refundReconfirmations?:{fingerprint:string;at:string;note:string}[];costClosures?:{fingerprint:string;at:string;note:string;netSupplierCents:number}[];materials?:{at:string;scope:string};deliveries?:{id:string;summary:string;at:string;status:"待审核"|"已退回"|"已通过";reviewNote?:string;reviewedAt?:string}[]};
type ServiceRecord = {
  id: string; service: string; status: "服务中" | "待确认" | "待验收" | "已完成" | "待支付" | "已取消";
  progress: string; updated: string; createdAt?:string; action: string; next: string; detail?: string; contact?: string; region?: string; serviceId?:string;serviceRegionCode?:string;serviceTargetRegion?:string;customerRegistrationRegion?:string;customerRegionVerification?:{region:string;note:string;at:string};dispatchPriority?:"customer"|"service"|"pool";dispatchWaitMinutes?:number;dispatchExpand?:boolean;
  customerMaterials?:CustomerMaterials;
  serviceSnapshot?:{name:string;description:string;category:string;points:readonly string[];scope?:string;display?:ServiceDisplay};
  procurement?:PlatformServiceProcurement;
  commerce?:CommerceOrder & {payment?:{id:string;at:string;amountCents:number;demo:true;method?:"wallet"|"alipay"|"wechat"};deliveredAt?:string;acceptedAt?:string};
};
const records: ServiceRecord[] = [
  { id: "SV-20260801", service: "公司注册", status: "服务中", progress: "登记资料审核中", updated: "2026-08-06 10:30", action: "查看进度", next: "等待服务方完成登记资料审核，必要时补充资料。" },
  { id: "SV-20260726", service: "商标注册", status: "待确认", progress: "商标申请资料待核对", updated: "2026-08-05 09:15", action: "核对信息", next: "核对商标名称、注册类别和申请人信息后再确认。" },
  { id: "SV-20260718", service: "店铺开通服务", status: "待验收", progress: "店铺开通成果待验收", updated: "2026-08-04 16:40", action: "查看交付", next: "核对店铺权限、开通结果及交付资料，确认是否符合约定。" },
  { id: "SV-20260601", service: "店铺代运营", status: "已完成", progress: "本期运营成果已交付", updated: "2026-08-20 14:20", action: "查看成果", next: "可查看本期演示成果说明；真实交付资料须由服务方提供。" },
];

// V7 scoped request storage; never assign old unscoped records to a tenant.
const ecoOrdersKey=(org:string,member:string)=>"shuomi:eco-demo-requests-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export const ecologyOrdersChanged="shuomi:ecology-orders-changed";
// Preserve historical order values; never invent missing contact or identity fields.
function unpaidMaterials(r:ServiceRecord):CustomerMaterials|undefined{
 if(r.customerMaterials)return r.customerMaterials;
 if(r.status!=="待支付"||!r.commerce||r.commerce.paid||r.procurement||!catalogService(r.serviceId))return undefined;
 const fields:MaterialField[]=[{id:"mf-historical-detail",label:"需求说明",type:"textarea",required:true,help:"原订单办理需求"},{id:"mf-historical-contact",label:"原联系人及联系方式",type:"text",required:false,help:"仅供硕米联系；没有原始值则留空"},{id:"mf-historical-registration",label:"客户注册地",type:"registration",required:false,help:"由硕米核验"}];
 const answers:MaterialAnswers={"mf-historical-detail":typeof r.detail==="string"?r.detail.trim():"","mf-historical-contact":typeof r.contact==="string"?r.contact.trim():"","mf-historical-registration":typeof r.customerRegistrationRegion==="string"?r.customerRegistrationRegion:""};
 return {form:{version:1,fields},answers,status:"待填写"};
}
function readScopedEcoOrders(org:string,member:string):ServiceRecord[]{
 const value=readDemo<unknown>(ecoOrdersKey(org,member),[]);
 return Array.isArray(value)?value.filter((r):r is ServiceRecord=>Boolean(r&&typeof r.id==="string"&&typeof r.service==="string"&&stages.includes(r.status)&&typeof r.updated==="string")):[];
}
export function readEcologyOrderMonitor(org:string,member:string){
 return readScopedEcoOrders(org,member).map(r=>({id:r.id,status:buyerStatus(r,org,member),updated:r.updated,service:r.service,...(validDemoPayment(r)&&r.commerce?{purchaseId:"PO-"+r.id,supplierCents:r.commerce.price.supplierCents,saleCents:r.commerce.price.customerCents}: {})}));
}
const ECO_JOIN_KEY="shuomi:eco-demo-provider-v1";
const scopeKey=(key:string,org:string,member:string)=>key+":"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export const ecologyProviderChanged="shuomi:ecology-catalog-changed";
export const ecologyRequestChanged=ecologyOrdersChanged;
const stages:ServiceRecord["status"][]=["待确认","服务中","待验收","已完成","待支付","已取消"];
function buyerStatus(r:ServiceRecord,org?:string,member?:string){if(org&&member&&validDemoPayment(r)){try{const cases=readAftercare({organizationId:org,memberId:member}).filter(c=>c.source.kind==="ecology"&&c.source.id===r.id);if(cases.some(c=>c.status==="refund_pending"))return "退款处理中";if(cases.some(caseOpen))return "售后处理中";if(ecologyProcurementHold(org,member,r.id,!!r.procurement?.assignee)==="已全额退款")return "已退款";}catch{return "待核验";}}if(r.status==="待支付"||r.status==="待验收"||r.status==="已完成"||r.status==="已取消")return r.status; if(r.customerMaterials?.status==="待补充"||r.customerMaterials?.status==="待填写")return "待补充资料";if(r.customerMaterials?.status==="待审核")return "审核中";if(r.status==="待确认")return r.customerMaterials?.status==="已审核"?"服务中":"审核中";return r.status;}
function buyerActionLabel(r:ServiceRecord,org:string,member:string){const state=buyerStatus(r,org,member);if(["退款处理中","售后处理中","已退款","待核验"].includes(state))return "查看详情";return state==="待补充资料"?"去补充":state==="审核中"?"查看详情":state==="待验收"?"去验收":state==="服务中"?"查看进度":r.action;}
const stageLabel=(status:ServiceRecord["status"])=>status==="已取消"?"订单已取消":status==="待支付"?"等待模拟支付":status==="待确认"?"等待确认需求":status==="服务中"?"正在办理服务":status==="待验收"?"交付成果待验收":"服务已完成";
function readDemo<T>(key:string,fallback:T):T{if(typeof window==="undefined")return fallback;try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback}catch{return fallback}}
const ecologyRegionDirectory=[["CN","中国"],["CN-ZJ","浙江省"],["CN-ZJ-YIW","义乌市"],["CN-ZJ-HGH","杭州市"],["CN-ZJ-NGB","宁波市"],["CN-ZJ-WNZ","温州市"],["CN-GD","广东省"],["CN-GD-SZX","深圳市"],["CN-GD-CAN","广州市"],["CN-JS","江苏省"],["CN-JS-NKG","南京市"],["CN-FJ","福建省"],["CN-FJ-XMN","厦门市"],["CN-SH","上海市"],["CN-BJ","北京市"],["US","美国"],["US-CA","加利福尼亚州"],["US-CA-LAX","洛杉矶"],["US-NY","纽约州"],["US-NY-NYC","纽约市"],["US-DE","特拉华州"],["GB","英国"],["DE","德国"],["JP","日本"]] as const;
function ecologyRegionName(code:string){return ecologyRegionDirectory.find(r=>r[0]===code)?.[1]??(code==="ANY"?"不限地区":code)}
function EcologyRegistrationPicker({value,onChange}:{value:string;onChange:(v:string)=>void}){const [search,setSearch]=useState("");const [country,setCountry]=useState("");const [province,setProvince]=useState("");const [city,setCity]=useState("");const matches=ecologyRegionDirectory.filter(([code,name])=>!search.trim()||code.toLowerCase().includes(search.trim().toLowerCase())||name.includes(search.trim()));return <div className={styles.ecoFormRow} style={{flexWrap:"wrap"}}><label>搜索常用地区<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索名称或编码"/></label>{search.trim()&&<label>搜索结果<select value="" onChange={e=>{if(e.target.value)onChange(e.target.value)}}><option value="">请选择</option>{matches.map(([code,name])=><option key={code} value={code}>{name} · {code}</option>)}</select></label>}<label>国家<select value={country} onChange={e=>{setCountry(e.target.value);setProvince("");setCity("");onChange(e.target.value)}}><option value="">请选择</option>{ecologyRegionDirectory.filter(([code])=>!code.includes("-")).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label><label>省 / 州<select value={province} disabled={!country} onChange={e=>{setProvince(e.target.value);setCity("");onChange(e.target.value||country)}}><option value="">不限省州</option>{ecologyRegionDirectory.filter(([code])=>code.startsWith(country+"-")&&code.split("-").length===2).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label><label>城市<select value={city} disabled={!province} onChange={e=>{setCity(e.target.value);onChange(e.target.value||province)}}><option value="">不限城市</option>{ecologyRegionDirectory.filter(([code])=>code.startsWith(province+"-")&&code.split("-").length===3).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label><small>当前选择：{value?ecologyRegionName(value):"未填写"}。常用地区目录，未收录地区可补充编码，须由硕米核验。</small></div>}
// The current demo account settings are session-scoped and belong only to this demo tenant.
function accountDispatchRegion(org:string,member:string):string|undefined{
 if(org!=="SM-ENT-000001"||member!=="admin")return undefined;
 try{const raw=sessionStorage.getItem("shuomi-demo-account-settings-"+org);if(!raw)return undefined;const a=JSON.parse(raw);const normalize=(v:unknown)=>typeof v==="string"?v.trim():"";const country=normalize(a.country),province=normalize(a.province),city=normalize(a.city);
 const root=country==="中国大陆"?"CN":ecologyRegionDirectory.find(([code,name])=>!code.includes("-")&&(code===country||name===country))?.[0];if(!root)return undefined;
 const state=ecologyRegionDirectory.find(([code,name])=>code.startsWith(root+"-")&&code.split("-").length===2&&(code===province||name===province))?.[0];
 const town=state&&ecologyRegionDirectory.find(([code,name])=>code.startsWith(state+"-")&&code.split("-").length===3&&(code===city||name===city))?.[0];return town||state||root;
 }catch{return undefined}
}
type RequestDraft={region:string;selectedTargetRegion?:string;details:string;contactName:string;contactWay:string};
type JoinDraft={company:string;contact:string;category:string;region:string;description:string};
type JoinStatus="待审核"|"待补充资料"|"审核通过"|"已签署"|"服务待审核"|"已入驻";
type JoinRecord=JoinDraft&{id:string;bridgeReviewId?:string;status:JoinStatus;subjectType?:string;subjectVerified?:boolean;documents?:string[];reviewNote?:string;agreementAt?:string;offerRevision?:string;offer?:{name:string;price:string;duration:string;description:string}};
function readScopedJoin(org:string,member:string):JoinRecord|null{
 const saved=readDemo<JoinRecord|null>(scopeKey(ECO_JOIN_KEY,org,member),null);
 if(saved)return saved;
 // Only migrate an old unscoped record if the V5 bridge proves its owner.
 const legacy=readDemo<JoinRecord|null>(ECO_JOIN_KEY,null);
 return legacy?.bridgeReviewId&&readDemoReview("providerReview",org,member,legacy.bridgeReviewId)?legacy:null;
}
export function readApprovedEcologyProvider(org:string,member:string){
 const row=readScopedJoin(org,member);
 if(!row||row.status!=="已入驻"||!row.subjectVerified||!row.agreementAt||!row.bridgeReviewId||
 readDemoReview("providerReview",org,member,row.bridgeReviewId)?.status!=="已通过")return null;
 return {id:row.id,name:row.offer?.name??"",price:row.offer?.price??"",description:row.offer?.description??"",duration:row.offer?.duration??"",hasLegacyOffer:!!row.offer,applicationId:row.bridgeReviewId,quoteItemId:row.id+":"+(row.offerRevision||"legacy")};
}
/** Seed exactly one explicitly simulated approved provider for the existing apparel-demo account.
 * Caller checks paid apparel lineage; do not overwrite any existing onboarding application,
 * provider offer, pricing decision, orders or real credentials. This is not production approval.
 */
export async function seedExistingApparelEcologyDemo(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!navigator.locks?.request)return false;
 return withDemoReviewLock(()=>{
  const joinKey=scopeKey(ECO_JOIN_KEY,org,member),applicationId="DEMO-APPAREL-ECOLOGY-20261205",id="JOIN-DEMO-APPAREL-ECOLOGY",revision="DEMO-V1";
  if(localStorage.getItem(joinKey)!==null||readScopedJoin(org,member)||readDemoReviewHistory("providerReview",org,member).length)return false;
  const reviewKey="shuomi:admin-review-demo-v1:providerReview:"+encodeURIComponent(applicationId);
  const now="2026-12-05T00:00:00.000Z";
  const offer={name:"SHEIN 店铺运营诊断",price:"¥ 300 / 次",duration:"3 天",description:"基于店铺经营数据提供运营问题诊断、商品优化建议及改进清单；仅演示服务。"};
  const quote=makeDemoProviderQuote(org,member,"ecology",applicationId,id+":"+revision,offer.price);
  if(!quote)return false;
  const quoteKey=providerQuotePrefix+quote.id,decisionKey="shuomi:provider-pricing-demo-v1:decision:"+quote.id;
  if([reviewKey,quoteKey,decisionKey].some(k=>localStorage.getItem(k)!==null))return false;
  const review:DemoReview={schema:1,section:"providerReview",id:applicationId,organizationId:org,memberId:member,status:"已通过",createdAt:now,updatedAt:now,reviewNote:"既有服装供货账号的生态服务入驻演示；主体与服务模拟审核通过，非正式认证。"};
  const record:JoinRecord={id,bridgeReviewId:applicationId,status:"已入驻",company:"当前管理员演示企业",contact:"仅演示，不提供真实联系方式",category:"店铺服务",region:"美国站",description:"跨境电商运营诊断演示",subjectType:"企业",subjectVerified:true,documents:[],reviewNote:review.reviewNote,agreementAt:now,offerRevision:revision,offer};
  const decision={schema:1,quoteId:quote.id,supplierUnitCents:quote.supplierUnitCents,currency:"CNY",rule:{id:"DEMO-APPAREL-ECOLOGY-MARKUP",version:"DEMO-V1",mode:"percent",basisPoints:2000,fixedCents:0,fixedBasis:"unit"},customerCents:36000};
  const inserted:string[]=[];
  try{
   for(const [key,value] of [[reviewKey,review],[quoteKey,quote],[decisionKey,decision],[joinKey,record]] as const){localStorage.setItem(key,JSON.stringify(value));inserted.push(key)}
   if(!readApprovedEcologyProvider(org,member)||readDemoProviderPrice(quote)?.customerCents!==36000)throw Error("演示服务审核或核价不一致");
  }catch{for(const key of inserted)localStorage.removeItem(key);return false}
  window.dispatchEvent(new Event("shuomi:admin-review-demo-changed"));
  window.dispatchEvent(new Event(providerPricingChanged));window.dispatchEvent(new Event(ecologyProviderChanged));
  return true;
 });
}
// One scoped source record, with a serialized write for payment and fulfillment.
// Browser-local demonstration only. No production buyer/provider authorization.
function ecoLocked<T>(org:string,member:string,operation:()=>T):Promise<T>{
 if(!navigator.locks?.request)return Promise.reject(Error("当前浏览器不支持安全的演示订单写入"));
 return navigator.locks.request(ecoOrdersKey(org,member)+":write",operation);
}

export type EcologyCategory="企业服务"|"店铺服务";
export const ecologyExpansionKey="shuomi:demo-ecology-expansion-v1:SM-ENT-000001:admin";
type CategoryApplication={id:string;providerId:string;kind:"category";category:EcologyCategory;reason:string;status:"待审核"|"已通过"|"已驳回";createdAt:string;note?:string};
type ServiceVersion={id:string;providerId:string;kind:"offer";serviceId:string;revision:number;baseRevision:number;category:EcologyCategory;name:string;description:string;duration:string;supplierCents:number;reason:string;status:"待审核"|"待核价发布"|"已发布"|"已驳回";createdAt:string;note?:string;basisPoints?:number;customerCents?:number;publishedAt?:string};
type Expansion=CategoryApplication|ServiceVersion;
const expansionScoped=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin"&&typeof window!=="undefined";
const categoryValid=(c:unknown):c is EcologyCategory=>c==="企业服务"||c==="店铺服务";
const priceForVersion=(v:ServiceVersion)=>quoteProviderOrder({kind:"ecology",providerId:"SM-ENT-000001",itemId:v.serviceId+":"+v.revision,currency:"CNY",quantity:1,supplierUnitCents:v.supplierCents,rules:{item:{id:"ECO-DEMO-EXPANSION:"+v.serviceId,version:"V"+v.revision,mode:"percent",basisPoints:v.basisPoints!,fixedCents:0,fixedBasis:"unit"}}});
function expansionRows():Expansion[]{
 const rows=JSON.parse(localStorage.getItem(ecologyExpansionKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&typeof r.providerId==="string"&&categoryValid(r.category)&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.createdAt==="string"&&(r.kind==="category"?["待审核","已通过","已驳回"].includes(r.status):r.kind==="offer"&&typeof r.serviceId==="string"&&Number.isSafeInteger(r.revision)&&r.revision>=1&&Number.isSafeInteger(r.baseRevision)&&r.baseRevision>=0&&r.baseRevision<r.revision&&typeof r.name==="string"&&r.name.trim()&&r.name.length<=120&&typeof r.description==="string"&&r.description.trim()&&r.description.length<=1000&&typeof r.duration==="string"&&r.duration.trim()&&r.duration.length<=100&&Number.isSafeInteger(r.supplierCents)&&r.supplierCents>0&&r.supplierCents<=100000000&&["待审核","待核价发布","已发布","已驳回"].includes(r.status)&&(r.status!=="已发布"||Number.isSafeInteger(r.basisPoints)&&r.basisPoints>=0&&r.basisPoints<=1000000&&r.customerCents===priceForVersion(r).customerCents&&typeof r.publishedAt==="string"))))throw Error("生态服务扩展记录异常");
 return rows;
}
export function readEcologyExpansion(org:string,member:string):Expansion[]{
 if(!expansionScoped(org,member))return [];
 const provider=readApprovedEcologyProvider(org,member);if(!provider)return [];
 try{return expansionRows().filter(r=>r.providerId===provider.id)}catch{return []}
}
export function approvedEcologyCategories(org:string,member:string):EcologyCategory[]{
 const p=readApprovedEcologyProvider(org,member),join=readScopedJoin(org,member);
 if(!p||!join||!expansionScoped(org,member))return [];
 const base:EcologyCategory=join.category==="店铺服务"?"店铺服务":"企业服务";
 return [...new Set([base,...readEcologyExpansion(org,member).filter((r):r is CategoryApplication=>r.kind==="category"&&r.status==="已通过").map(r=>r.category)])];
}
type ApprovedEcologyOffer=Omit<NonNullable<ReturnType<typeof readApprovedEcologyProvider>>,"hasLegacyOffer">&{category:EcologyCategory;revision:number;version?:ServiceVersion};
export function readApprovedEcologyOffers(org:string,member:string):ApprovedEcologyOffer[]{
 const p=readApprovedEcologyProvider(org,member),join=readScopedJoin(org,member);if(!p||!join)return [];
 const base:ApprovedEcologyOffer={...p,category:join.category==="店铺服务"?"店铺服务":"企业服务",revision:1};
 if(!expansionScoped(org,member))return p.hasLegacyOffer?[base]:[];
 const rows=readEcologyExpansion(org,member),categories=approvedEcologyCategories(org,member),byId=new Map<string,ApprovedEcologyOffer>(p.hasLegacyOffer?[[base.id,base]]:[]);
 for(const r of rows){
  if(r.kind!=="offer"||r.status!=="已发布"||!categories.includes(r.category))continue;
  const previous=byId.get(r.serviceId);if(previous&&previous.revision>=r.revision)continue;
  byId.set(r.serviceId,{id:r.serviceId,name:r.name,price:"¥ "+(r.supplierCents/100).toFixed(2)+" / 次",description:r.description,duration:r.duration,applicationId:r.id,quoteItemId:r.serviceId+":"+r.revision,category:r.category,revision:r.revision,version:r});
 }
 return [...byId.values()];
}
export function readEcologyOfferPrice(org:string,member:string,offer:ApprovedEcologyOffer){
 return offer.version?priceForVersion(offer.version):readDemoProviderPrice(makeDemoProviderQuote(org,member,"ecology",offer.applicationId,offer.quoteItemId,offer.price));
}
export async function submitEcologyCategory(org:string,member:string,category:EcologyCategory,reason:string){
 if(!expansionScoped(org,member)||!categoryValid(category)||!reason.trim()||reason.trim().length>500)throw Error("请填写有效类别及申请说明");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member);if(!p)throw Error("请先完成服务商入驻");
  const rows=expansionRows();
  if(approvedEcologyCategories(org,member).includes(category)||rows.some(r=>r.kind==="category"&&r.providerId===p.id&&r.category===category&&r.status==="待审核"))throw Error("类别已开通或正在审核");
  const row:CategoryApplication={id:"ECO-CATEGORY-"+crypto.randomUUID(),providerId:p.id,kind:"category",category,reason:reason.trim(),status:"待审核",createdAt:new Date().toISOString()};
  localStorage.setItem(ecologyExpansionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return row;
 });
}
export async function submitEcologyOffer(org:string,member:string,category:EcologyCategory,name:string,price:string,duration:string,description:string,reason:string,serviceId?:string,expectedRevision?:number){
 const cents=parseDemoCny(price);name=name.trim();duration=duration.trim();description=description.trim();reason=reason.trim();
 if(!expansionScoped(org,member)||!categoryValid(category)||!name||name.length>120||cents===null||!duration||duration.length>100||!description||description.length>1000||!reason||reason.length>500)throw Error("请完整填写名称、供货价、周期、服务说明及申请原因");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member);if(!p)throw Error("请先完成服务商入驻");
  if(!approvedEcologyCategories(org,member).includes(category))throw Error("服务类别尚未审核通过");
  const rows=expansionRows(),current=serviceId?readApprovedEcologyOffers(org,member).find(o=>o.id===serviceId):undefined;
  if(serviceId&&(!current||current.revision!==expectedRevision||current.category!==category))throw Error("服务生效版本已变化，请重新打开");
  const id=serviceId||"ECO-OFFER-"+crypto.randomUUID(),history=rows.filter((r):r is ServiceVersion=>r.kind==="offer"&&r.providerId===p.id&&r.serviceId===id);
  if(history.some(r=>r.status==="待审核"||r.status==="待核价发布"))throw Error("该服务已有待审核申请");
  if(current&&current.name===name&&parseDemoCny(current.price)===cents&&current.duration===duration&&current.description===description)throw Error("服务资料没有变化");
  const row:ServiceVersion={id:"ECO-VERSION-"+crypto.randomUUID(),providerId:p.id,kind:"offer",serviceId:id,revision:Math.max(current?.revision??0,...history.map(r=>r.revision))+1,baseRevision:current?.revision??0,category,name,description,duration,supplierCents:cents,reason,status:"待审核",createdAt:new Date().toISOString()};
  localStorage.setItem(ecologyExpansionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return row;
 });
}

// Platform catalog qualifications are independent of historical supplier offers.
export const ecologyQualificationKey="shuomi:ecology-qualification-demo-v1:SM-ENT-000001:admin";
export type EcologyQualification={id:string;providerId:string;serviceId:string;supplierCents:number;capability:string;createdAt:string;status:"待审核"|"待确认结算价"|"可接单"|"已暂停"|"已驳回";reviewNote?:string;confirmedAt?:string;approvedRegionCode?:string;verifiedProviderLocation?:string;applicationPriceAcceptedAt?:string;credentialSubmission?:{policy:CredentialPolicy;evidence:CredentialEvidence[]};credentialApproval?:CredentialApproval;pauseSource?:"provider"|"platform"};
const marketCategoryKey="shuomi:ecology-market-categories-demo-v1";
type MarketCategory={id:string;name:string;sort:number;enabled:boolean};
const defaultMarketCategories=():MarketCategory[]=>["公司注册","商标注册","其他服务"].map((name,i)=>({id:name,name,sort:(i+1)*10,enabled:true}));
const validCategoryId=(id:unknown)=>typeof id==="string"&&(["公司注册","商标注册","其他服务"].includes(id)||/^eco-cat-[0-9a-f-]{36}$/.test(id));
function readMarketCategories():MarketCategory[]{
 if(typeof window==="undefined")return defaultMarketCategories();
 const raw=localStorage.getItem(marketCategoryKey);if(raw===null)return defaultMarketCategories();
 const v=JSON.parse(raw),rows=v?.items as MarketCategory[];
 if(v?.schema!==1||!Array.isArray(rows)||rows.length>500||!rows.every(x=>x&&validCategoryId(x.id)&&typeof x.name==="string"&&x.name.trim()===x.name&&x.name.length>0&&x.name.length<=30&&x.name.normalize("NFKC")!=="全部服务"&&typeof x.enabled==="boolean"&&Number.isInteger(x.sort)&&x.sort>=0&&x.sort<=99999)||new Set(rows.map(x=>x.id)).size!==rows.length||new Set(rows.map(x=>x.name.normalize("NFKC").toLowerCase())).size!==rows.length)throw Error("服务分类配置异常");
 return rows.sort((a,b)=>a.sort-b.sort||a.id.localeCompare(b.id));
}
function visibleMarketCategories(){try{return readMarketCategories().filter(c=>c.enabled)}catch{return []}}
const platformTermsKey="shuomi:ecology-platform-service-terms-demo-v2";
const validRegionCode=(v:unknown):v is string=>typeof v==="string"&&/^(ANY|[A-Z]{2}(?:-[A-Z0-9]{1,8}){0,2})$/.test(v);
function regionForOrder(r:ServiceRecord){const current=catalogService(r.serviceId)?.regionCode;return r.serviceRegionCode===undefined?(current&&current!=="ANY"?"UNVERIFIED":undefined):r.serviceRegionCode;}
function validCoverage(v:unknown):v is string{if(typeof v!=="string")return false;const codes=v.split(",");return codes.length<=50&&new Set(codes).size===codes.length&&codes.every(validRegionCode)&&(!codes.includes("ANY")||codes.length===1)}
function regionAuthorized(required:string|undefined,approved:string|undefined){return ecologyCoverageAllows(required,approved);}
type CatalogTerm={id:string;saleCents:number;supplierCents:number;active:boolean;draft:boolean;service:Service};
// Keep in sync with the admin built-in demo catalog (verified by the cross-surface regression).
const ecoBuiltInTerms:Record<string,{saleCents:number;supplierCents:number;active:boolean;scope:string;updatedAt:string;categoryId:string;regionCode:string;serviceTargetRegion:string;dispatchPriority:"customer"|"service"|"pool";dispatchWaitMinutes:number;dispatchExpand:boolean;credentialPolicy:CredentialPolicy;materialForm:MaterialForm;product:{name:string;category:string;description:string;display:ServiceDisplay}}> = {"shuomi-cn-company":{"saleCents":50000,"supplierCents":35000,"active":true,"scope":"基础设立咨询、申请资料整理、办理协助及进度反馈；超出基础范围另行确认。","updatedAt":"2026-12-07T00:00:00.000Z","categoryId":"公司注册","regionCode":"ANY","serviceTargetRegion":"CN","dispatchPriority":"customer","dispatchWaitMinutes":30,"dispatchExpand":true,"credentialPolicy":{"requirements":[]},"materialForm":{"version":1,"fields":[{"id":"mf-legacy-details","label":"需求说明","type":"textarea","required":true,"help":"填写希望办理的事项"},{"id":"mf-legacy-name","label":"联系人","type":"text","required":true,"help":"仅供硕米联系"},{"id":"mf-legacy-contact","label":"联系方式","type":"text","required":true,"help":"不向服务商公开"},{"id":"mf-cn-name","label":"拟注册企业名称","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-cn-city","label":"拟注册城市","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-cn-type","label":"拟设立主体类型","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-cn-business","label":"拟经营范围","type":"textarea","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-cn-address","label":"注册地址情况","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-cn-owners","label":"股东及出资安排","type":"textarea","required":false,"help":"根据实际情况填写，演示可留空"}]},"product":{"name":"中国公司注册","category":"公司注册","description":"中国企业设立资料准备及注册申请办理支持。","display":{"icon":"building","color":"#4fd1bd","points":["注册方案咨询","申请资料指导","办理进度跟进"],"detail":"协助整理企业设立所需信息、核对申请资料并跟进办理。具体城市与主体类型由硕米核验。","duration":"资料审核后确认预计周期，以办理机构进度为准","materials":"按客户资料表单填写；仅演示，不提交真实证件。","delivery":"交付办理进度及结果说明；获受理或完成后提供相应官方回执或登记结果。","aftercare":"办理中可向硕米申请补充、咨询或售后，退款按订单实际办理情况审核。","tags":["企业设立","资料指导"],"exclusions":"未明确包含的政府规费、第三方服务及额外项目须由硕米另行确认。","steps":"填写办理资料\n订单支付\n硕米审核资料\n安排服务商办理\n成果审核及客户验收","notes":"本配置用于演示联动；正式服务范围、费用与时效需核实，不保证审批结果。"}}},"shuomi-us-company":{"saleCents":80000,"supplierCents":35000,"active":true,"scope":"基础设立咨询、申请资料整理、注册申请协助及结果反馈；州费及其他第三方费用另行确认。","updatedAt":"2026-12-07T00:00:00.000Z","categoryId":"公司注册","regionCode":"ANY","serviceTargetRegion":"US","dispatchPriority":"customer","dispatchWaitMinutes":30,"dispatchExpand":true,"credentialPolicy":{"requirements":[]},"materialForm":{"version":1,"fields":[{"id":"mf-legacy-details","label":"需求说明","type":"textarea","required":true,"help":"填写希望办理的事项"},{"id":"mf-legacy-name","label":"联系人","type":"text","required":true,"help":"仅供硕米联系"},{"id":"mf-legacy-contact","label":"联系方式","type":"text","required":true,"help":"不向服务商公开"},{"id":"mf-us-name","label":"拟注册英文公司名称","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-us-state","label":"拟注册州","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-us-type","label":"拟设立主体类型","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-us-business","label":"经营活动说明","type":"textarea","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-us-members","label":"成员或股东安排","type":"textarea","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-us-agent","label":"注册地址及注册代理安排","type":"text","required":false,"help":"根据实际情况填写，演示可留空"}]},"product":{"name":"美国公司注册","category":"公司注册","description":"美国企业设立资料准备及注册申请办理支持。","display":{"icon":"building","color":"#62a9ff","points":["注册方案咨询","申请资料指导","办理进度跟进"],"detail":"协助确认拟设立州、企业名称及主体类型，整理申请资料并跟进办理；具体方案由硕米核验。","duration":"资料审核后确认预计周期，以办理机构进度为准","materials":"按客户资料表单填写；仅演示，不提交真实证件。","delivery":"交付办理进度及结果说明；获受理或完成后提供相应州登记回执或文件。","aftercare":"办理中可向硕米申请补充、咨询或售后，退款按订单实际办理情况审核。","tags":["跨境创业","企业设立"],"exclusions":"未明确包含的政府规费、第三方服务及额外项目须由硕米另行确认。","steps":"填写办理资料\n订单支付\n硕米审核资料\n安排服务商办理\n成果审核及客户验收","notes":"本配置用于演示联动；正式服务范围、费用与时效需核实，不保证审批结果。"}}},"shuomi-cn-trademark":{"saleCents":60000,"supplierCents":35000,"active":true,"scope":"基础申请咨询、资料整理、申请协助及进度反馈；类别数量、官费及额外业务另行确认。","updatedAt":"2026-12-07T00:00:00.000Z","categoryId":"商标注册","regionCode":"ANY","serviceTargetRegion":"CN","dispatchPriority":"customer","dispatchWaitMinutes":30,"dispatchExpand":true,"credentialPolicy":{"requirements":[]},"materialForm":{"version":1,"fields":[{"id":"mf-legacy-details","label":"需求说明","type":"textarea","required":true,"help":"填写希望办理的事项"},{"id":"mf-legacy-name","label":"联系人","type":"text","required":true,"help":"仅供硕米联系"},{"id":"mf-legacy-contact","label":"联系方式","type":"text","required":true,"help":"不向服务商公开"},{"id":"mf-tm-name","label":"拟申请商标名称","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-tm-owner","label":"申请人名称","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-tm-type","label":"申请人类型","type":"text","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-tm-category","label":"拟申请商品或服务类别","type":"textarea","required":false,"help":"根据实际情况填写，演示可留空"},{"id":"mf-tm-logo","label":"商标图样","type":"image","required":false,"help":"演示图片占位，不上传真实资料","maxFiles":3}]},"product":{"name":"中国商标注册","category":"商标注册","description":"中国商标申请准备及注册办理支持。","display":{"icon":"badge","color":"#ad8aff","points":["注册前查询","申请材料整理","注册进度跟进"],"detail":"协助梳理商标名称、标识、申请人及商品服务类别，整理资料并跟进申请；不承诺审查通过。","duration":"资料审核后确认预计周期，以办理机构进度为准","materials":"按客户资料表单填写；仅演示，不提交真实证件。","delivery":"交付申请进度及结果说明；获受理或完成后提供相应官方回执或审查结果。","aftercare":"办理中可向硕米申请补充、咨询或售后，退款按订单实际办理情况审核。","tags":["品牌保护","商标申请"],"exclusions":"未明确包含的政府规费、第三方服务及额外项目须由硕米另行确认。","steps":"填写办理资料\n订单支付\n硕米审核资料\n安排服务商办理\n成果审核及客户验收","notes":"本配置用于演示联动；正式服务范围、费用与时效需核实，不保证审批结果。"}}}};
const ecoUntouchedLegacy=(t:any)=>t&&t.scope===""&&t.product===undefined&&t.materialForm===undefined&&t.regionCode===undefined&&t.serviceTargetRegion===undefined&&t.credentialPolicy===undefined&&t.dispatchPriority===undefined&&t.dispatchWaitMinutes===undefined&&t.dispatchExpand===undefined&&t.categoryId===undefined&&(!t.history||!t.history.length)&&t.updatedAt==="2026-12-07T00:00:00.000Z";
function currentMaterialForm(form:MaterialForm|undefined):MaterialForm|undefined{
 if(!form||!form.fields.some(f=>f.type==="registration"))return form;
 const fields=form.fields.filter(f=>f.type!=="registration");return fields.length?{version:form.version+1,fields}:undefined;
}
function readCatalogTerms():CatalogTerm[]{
 const defaults:CatalogTerm[]=services.map(s=>{const t=ecoBuiltInTerms[s.id],display=t.product.display;return {id:s.id,saleCents:t.saleCents,supplierCents:t.supplierCents,active:t.active,draft:false,service:{...s,description:t.product.description,points:display.points,color:display.color,providerNote:display.detail,display,scope:t.scope,materialForm:t.materialForm,credentialPolicy:t.credentialPolicy,regionCode:t.regionCode,serviceTargetRegion:t.serviceTargetRegion,dispatchPriority:t.dispatchPriority,dispatchWaitMinutes:t.dispatchWaitMinutes,dispatchExpand:t.dispatchExpand}}});
 if(typeof window==="undefined")return defaults;
 try{
  const categories=readMarketCategories();const resolve=(service:Service,id:string):Service=>({...service,categoryId:id,category:categories.find(c=>c.id===id)?.name??"待核实分类"});for(const d of defaults)d.service=resolve(d.service,d.service.category);const raw=localStorage.getItem(platformTermsKey);if(raw===null)return defaults;
  const v=JSON.parse(raw);if(v?.schema!==1||!v.items||typeof v.items!=="object"||Array.isArray(v.items))return [];
  const byId=new Map(defaults.map(d=>[d.id,d]));
  for(const id of Object.keys(v.items)){const rawTerm=v.items[id],seed=ecoBuiltInTerms[id],t=seed&&ecoUntouchedLegacy(rawTerm)?{...seed,saleCents:rawTerm.saleCents??seed.saleCents,supplierCents:rawTerm.supplierCents,active:rawTerm.active??seed.active}:rawTerm,d=byId.get(id),p=t?.product;
   let service=d?.service;
   if(!service){if(!/^shuomi-custom-[0-9a-f-]{36}$/.test(id)||!p||typeof p.name!=="string"||!p.name.trim()||p.name.length>100||!validCategoryId(p.category)||typeof p.description!=="string"||!p.description.trim()||p.description.length>500||typeof t.draft!=="boolean")throw Error("服务配置异常");
    if(p.display!==undefined&&!validServiceDisplay(p.display))throw Error("服务展示配置异常");
    const display:ServiceDisplay|undefined=validServiceDisplay(p.display)?p.display:undefined;
    service={id,name:p.name,category:p.category,description:p.description,points:display?.points??[],color:display?.color??"#7367F0",providerNote:display?.detail??"由硕米统一确认办理范围及交付约定。",Icon:display?serviceIcons[display.icon as keyof typeof serviceIcons]:Building2,display};
   }else if(p!==undefined){if(!p||p.name!==service.name||!validCategoryId(p.category)||typeof p.description!=="string"||!p.description.trim()||p.description.length>500||!validServiceDisplay(p.display))throw Error("服务展示配置异常");const display=p.display as ServiceDisplay;service={...service,description:p.description,points:display.points,color:display.color,providerNote:display.detail,Icon:serviceIcons[display.icon as keyof typeof serviceIcons],display};}
   const saleCents=t?.saleCents??d?.saleCents,supplierCents=t?.supplierCents,active=t?.active??true,draft=t?.draft??false;
   if(!Number.isSafeInteger(saleCents)||saleCents<=0||saleCents>100000000||!Number.isSafeInteger(supplierCents)||supplierCents<=0||supplierCents>saleCents||typeof active!=="boolean"||typeof draft!=="boolean"||active&&draft||typeof t.scope!=="string"||t.scope.length>1000||!Number.isFinite(Date.parse(t.updatedAt)))throw Error("服务配置异常");
   if(t.regionCode!==undefined&&!validCoverage(t.regionCode)||t.serviceTargetRegion!==undefined&&!validCoverage(t.serviceTargetRegion)||t.dispatchPriority!==undefined&&!["customer","service","pool"].includes(t.dispatchPriority)||t.dispatchWaitMinutes!==undefined&&(!Number.isSafeInteger(t.dispatchWaitMinutes)||t.dispatchWaitMinutes<1||t.dispatchWaitMinutes>10080)||t.dispatchExpand!==undefined&&typeof t.dispatchExpand!=="boolean")throw Error("服务地区配置异常");
   if(t.materialForm!==undefined&&!validMaterialForm(t.materialForm))throw Error("服务资料配置异常");if(t.credentialPolicy!==undefined&&!validCredentialPolicy(t.credentialPolicy))throw Error("服务专项资质配置异常");
   const categoryId=t.categoryId??p?.category??d?.service.categoryId;if(!validCategoryId(categoryId))throw Error("服务分类异常");byId.set(id,{id,saleCents,supplierCents,active,draft,service:{...resolve(service,categoryId),finalCents:saleCents,scope:t.scope,materialForm:currentMaterialForm(t.materialForm),credentialPolicy:t.credentialPolicy,regionCode:t.regionCode,serviceTargetRegion:t.serviceTargetRegion,dispatchPriority:t.dispatchPriority,dispatchWaitMinutes:t.dispatchWaitMinutes,dispatchExpand:t.dispatchExpand}});
  }
  const result=[...byId.values()];return new Set(result.map(t=>t.service.name)).size===result.length?result:[];
 }catch{return []}
}
function catalogService(id:string|undefined){return readCatalogTerms().find(t=>t.id===id)?.service??services.find(s=>s.id===id)}
function currentMarketServices():Service[]{const enabled=new Set(visibleMarketCategories().map(c=>c.id));return readCatalogTerms().filter(t=>t.active&&enabled.has(t.service.categoryId??t.service.category)).map(t=>({...t.service,finalCents:t.saleCents}))}
export function readEcologySupplyCatalog(){
 return readCatalogTerms().map(t=>({id:t.id,name:t.service.name,category:t.service.category,supplierCents:t.supplierCents,customerCents:t.saleCents,active:t.active,draft:t.draft,description:t.service.description,credentialPolicy:t.service.credentialPolicy,regionCode:t.service.regionCode,serviceTargetRegion:t.service.serviceTargetRegion,dispatchPriority:t.service.dispatchPriority,dispatchWaitMinutes:t.service.dispatchWaitMinutes,dispatchExpand:t.service.dispatchExpand}));
}
function qualificationRows():EcologyQualification[]{
 const rows=JSON.parse(localStorage.getItem(ecologyQualificationKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&typeof r.providerId==="string"&&!!catalogService(r.serviceId)&&Number.isSafeInteger(r.supplierCents)&&r.supplierCents>0&&typeof r.capability==="string"&&r.capability.trim()&&r.capability.length<=1000&&typeof r.createdAt==="string"&&(r.approvedRegionCode===undefined||validCoverage(r.approvedRegionCode))&&["待审核","待确认结算价","可接单","已暂停","已驳回"].includes(r.status)&&(r.status!=="可接单"||typeof r.confirmedAt==="string")))throw Error("承接资格记录异常");
 return rows;
}
export function readEcologyQualifications(org:string,member:string){
 if(!expansionScoped(org,member))return [];
 const provider=readApprovedEcologyProvider(org,member);if(!provider)return [];
 try{return qualificationRows().filter(r=>r.providerId===provider.id)}catch{return []}
}
export async function applyEcologyQualifications(org:string,member:string,ids:string[],capability:string,acceptedPrices?:Record<string,number>,credentials?:Record<string,{policy:CredentialPolicy;evidence:CredentialEvidence[]}>){
 if(!expansionScoped(org,member)||!capability.trim()||capability.trim().length>1000||!ids.length||new Set(ids).size!==ids.length)throw Error("请选择标准服务并填写服务能力及资质说明");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member),catalog=readEcologySupplyCatalog(),rows=qualificationRows();
  if(!p||ids.some(id=>!catalog.some(s=>s.id===id&&(s.active||s.draft))||rows.some(r=>r.providerId===p.id&&r.serviceId===id&&r.status!=="已驳回")))throw Error("服务不可申请或已有承接记录");
  if(acceptedPrices&&ids.some(id=>acceptedPrices[id]!==catalog.find(s=>s.id===id)?.supplierCents))throw Error("承接价已变化，请重新查看并确认");
  for(const id of ids){const policy=catalog.find(s=>s.id===id)?.credentialPolicy,submitted=credentials?.[id];if(policy?.requirements.length&&(!submitted||JSON.stringify(submitted.policy)!==JSON.stringify(policy)||!credentialEvidenceValid(policy,submitted.evidence)))throw Error("请提交完整且有效的专项资质演示凭证");}
  const now=new Date().toISOString();
  const next=ids.map(serviceId=>({id:"ECO-QUAL-"+crypto.randomUUID(),providerId:p.id,serviceId,supplierCents:catalog.find(s=>s.id===serviceId)!.supplierCents,capability:capability.trim(),createdAt:now,applicationPriceAcceptedAt:acceptedPrices?now:undefined,credentialSubmission:catalog.find(s=>s.id===serviceId)?.credentialPolicy?.requirements.length?credentials?.[serviceId]:undefined,status:"待审核" as const}));
  localStorage.setItem(ecologyQualificationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return next;
 });
}
export async function renewEcologyCredentials(org:string,member:string,id:string,submission:{policy:CredentialPolicy;evidence:CredentialEvidence[]}){
 if(!expansionScoped(org,member))throw Error("当前账号不可操作");
 return ecoLocked(org,member,()=>{const p=readApprovedEcologyProvider(org,member),rows=qualificationRows(),r=rows.find(q=>q.id===id&&q.providerId===p?.id),policy=catalogService(r?.serviceId)?.credentialPolicy;if(!r||!policy?.requirements.length||!["可接单","待确认结算价","已暂停","待审核"].includes(r.status)||r.pauseSource==="platform"||JSON.stringify(policy)!==JSON.stringify(submission.policy)||!credentialEvidenceValid(policy,submission.evidence))throw Error("请核对当前资质要求，或联系硕米处理");const next:EcologyQualification={...r,credentialSubmission:submission,credentialApproval:undefined,status:"待审核",confirmedAt:undefined,applicationPriceAcceptedAt:undefined};localStorage.setItem(ecologyQualificationKey,JSON.stringify(rows.map(q=>q.id===id?next:q)));window.dispatchEvent(new Event(ecologyProviderChanged));});
}
export async function confirmEcologyQualification(org:string,member:string,id:string,expectedCents:number){
 if(!expansionScoped(org,member))throw Error("当前账号不可操作");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member),rows=qualificationRows(),r=rows.find(x=>x.id===id&&x.providerId===p?.id),current=readEcologySupplyCatalog().find(s=>s.id===r?.serviceId);
  if(!r||r.status!=="待确认结算价"||r.supplierCents!==expectedCents||current?.supplierCents!==expectedCents||!credentialsReady(current?.credentialPolicy,r.credentialApproval)||!regionAuthorized(current?.regionCode,r.approvedRegionCode))throw Error("资格或结算价已变化，请由硕米重新审核");
  localStorage.setItem(ecologyQualificationKey,JSON.stringify(rows.map(x=>x.id===id?{...x,status:"可接单",confirmedAt:new Date().toISOString(),pauseSource:undefined}:x)));window.dispatchEvent(new Event(ecologyProviderChanged));
 });
}
export async function changeEcologyQualificationPause(org:string,member:string,id:string,pause:boolean){
 if(!expansionScoped(org,member))throw Error("当前账号不可操作");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member),rows=qualificationRows(),r=rows.find(x=>x.id===id&&x.providerId===p?.id),current=readEcologySupplyCatalog().find(s=>s.id===r?.serviceId);
  if(!r||!current||!r.confirmedAt||r.supplierCents!==current.supplierCents||(!pause&&!credentialsReady(current.credentialPolicy,r.credentialApproval))||!regionAuthorized(current.regionCode,r.approvedRegionCode))throw Error("资格、价格或地区已变化，请联系硕米重新核验");
  if(pause?r.status!=="可接单":r.status!=="已暂停"||r.pauseSource!=="provider")throw Error("当前状态不可自行操作");
  localStorage.setItem(ecologyQualificationKey,JSON.stringify(rows.map(x=>x.id===id?{...x,status:pause?"已暂停":"可接单",pauseSource:pause?"provider":undefined}:x)));window.dispatchEvent(new Event(ecologyProviderChanged));
 });
}
function matchingCatalogQualification(org:string,member:string,serviceId:string,cents:number,requiredRegion?:string){
 const provider=readApprovedEcologyProvider(org,member);if(!provider||!expansionScoped(org,member))return undefined;
 let rows:EcologyQualification[];try{rows=qualificationRows().filter(r=>r.providerId===provider.id&&r.serviceId===serviceId)}catch{return undefined}
 const policy=catalogService(serviceId)?.credentialPolicy;
 if(rows.length){rows=rows.filter(r=>credentialsReady(policy,r.credentialApproval));const identity={organizationId:org,memberId:member,providerId:provider.id};const candidates=ecologyQualifiedCandidates({serviceId,supplierCents:cents,requiredRegion},[identity],rows.map(q=>({...q,...identity,qualificationId:q.id,verifiedLocation:q.verifiedProviderLocation})));return rows.find(r=>candidates.some(q=>q.qualificationId===r.id));}
 // Retain exact previously-approved catalog offers as migrated cooperation; new
 // qualification applications supersede them, including paused/rejected records.
 if(policy?.requirements.length||requiredRegion!==undefined&&requiredRegion!=="ANY")return undefined; // legacy offers carry no reviewed region authorization
 const product=catalogService(serviceId);
 return readApprovedEcologyOffers(org,member).find(o=>o.category==="企业服务"&&o.name===product?.name&&parseDemoCny(o.price)===cents);
}
function writeEcoRows(org:string,member:string,rows:ServiceRecord[]){
 localStorage.setItem(ecoOrdersKey(org,member),JSON.stringify(rows));
 window.dispatchEvent(new Event(ecologyOrdersChanged));
}
function validDemoPayment(r:ServiceRecord){
 const x=r.commerce;
 return !!(x?.paid&&x.payment?.demo&&x.payment.id==="PAY-DEMO-"+r.id&&x.payment.amountCents===x.price.customerCents);
}
function ecologyRefundFingerprint(order:CommerceOrder){
 return JSON.stringify(order.refunds.map(r=>JSON.stringify([r.id,r.customerCents,r.supplierCents])).sort());
}
function validRefundDecision(d:{fingerprint:string;at:string;note:string}|undefined,order:CommerceOrder){
 return !!d&&d.fingerprint===ecologyRefundFingerprint(order)&&typeof d.note==="string"&&!!d.note.trim()&&d.note.length<=500&&typeof d.at==="string"&&Number.isFinite(Date.parse(d.at));
}
// A platform cost approval makes only the supplier settlement source eligible;
// it never changes buyer acceptance or service completion.
export function ecologyCostClosureAt(org:string,member:string,id:string):string|undefined{
 try{
  const scope={organizationId:org,memberId:member},source={kind:"ecology" as const,id},r=readScopedEcoOrders(org,member).find(v=>v.id===id),p=r?.procurement;
  if(!r||!p||!validDemoPayment(r)||p.id!=="PO-"+id||p.saleId!==id||p.serviceId!==r.serviceId||p.supplierCents!==r.commerce?.price.supplierCents||p.assignee?.organizationId!==org||p.assignee.memberId!==member||!p.assignee.offerId)return;
  const order=readAftercareOrder(scope,source);
  if(!order||readAftercare(scope).some(c=>c.source.kind==="ecology"&&c.source.id===id&&caseOpen(c)))return;
  const n=orderAmounts(order),d=p.costClosures?.at(-1);
  if(n.customerCents===0&&n.supplierCents>0&&validRefundDecision(d,order)&&d?.netSupplierCents===n.supplierCents)return d.at;
 }catch{return undefined}
}
export function ecologyProcurementHold(org:string,member:string,id:string,assigned:boolean){
 try{
  const scope={organizationId:org,memberId:member},source={kind:"ecology" as const,id},order=readAftercareOrder(scope,source);
  if(!order)return "原始订单待核验";
  const cases=readAftercare(scope).filter(c=>c.source.kind==="ecology"&&c.source.id===id);
  if(cases.some(caseOpen))return "售后处理中";
  if(orderAmounts(order).customerCents===0)return "已全额退款";
  if(!assigned&&(cases.some(c=>c.status==="completed")||order.refunds.length)){const p=readScopedEcoOrders(org,member).find(r=>r.id===id)?.procurement;if(orderAmounts(order).customerCents<order.price.supplierCents||!validRefundDecision(p?.refundReconfirmations?.at(-1),order))return "退款后待平台重新确认采购";}
  return "";
 }catch{return "售后记录待核验"}
}
function regionWindowAllowsClaim(r:ServiceRecord,org:string,member:string,qualificationId:string){
 // Legacy orders without a policy snapshot retain their existing pool behavior.
 if(r.dispatchWaitMinutes===undefined&&r.dispatchExpand===undefined)return true;
 const provider=readApprovedEcologyProvider(org,member);if(!provider||!r.procurement)return false;
 let location:string|undefined;try{location=qualificationRows().find(q=>q.id===qualificationId&&q.providerId===provider.id&&q.serviceId===r.serviceId)?.verifiedProviderLocation}catch{return false}
 const v=r.customerRegionVerification,verified=v&&v.region===r.customerRegistrationRegion&&validRegionCode(v.region)&&v.region!=="ANY"&&typeof v.note==="string"&&!!v.note.trim()&&Number.isFinite(Date.parse(v.at))?v.region:undefined;
 const result=evaluateEcologyDispatchWindow([{providerId:provider.id,qualificationId,eligible:true,verifiedLocation:location}],{priority:r.dispatchPriority??"customer",waitMinutes:r.dispatchWaitMinutes??30,expand:r.dispatchExpand??true},r.customerMaterials?.reviewedAt??r.procurement.createdAt,Date.now(),verified,r.serviceTargetRegion);
 return result.candidates.some(q=>q.qualificationId===qualificationId);
}
function dispatchAllowsClaim(r:ServiceRecord,org:string,member:string,qualificationId:string){
 const history=r.procurement?.dispatchHistory;
 if(history===undefined)return regionWindowAllowsClaim(r,org,member,qualificationId);
 if(!Array.isArray(history)||!history.length)return false;
 const d=history.at(-1);
 if(!d||typeof d.id!=="string"||typeof d.note!=="string"||!d.note.trim()||d.note.length>500||typeof d.at!=="string"||!Number.isFinite(Date.parse(d.at)))return false;
 const order=readAftercareOrder({organizationId:org,memberId:member},{kind:"ecology",id:r.id});
 if(!order||d.fingerprint!==ecologyRefundFingerprint(order))return false;
 if(d.mode==="pool")return !d.target&&regionWindowAllowsClaim(r,org,member,qualificationId);
 if(d.mode!=="reserved")return false;
 const p=readApprovedEcologyProvider(org,member);
 return !!p&&d.target?.organizationId===org&&d.target.memberId===member&&d.target.providerId===p.id&&d.target.qualificationId===qualificationId;
}
function supplierCanHandle(r:ServiceRecord,org:string,member:string){
 const offers=readApprovedEcologyOffers(org,member);
 const product=catalogService(r.serviceId);
 if(product){if(!expansionScoped(org,member)||!validDemoPayment(r)||!r.commerce)return false;const p=r.procurement;if(p&&(p.id!=="PO-"+r.id||p.saleId!==r.id||p.serviceId!==product.id||p.supplierCents!==r.commerce.price.supplierCents))return false;const a=p?.assignee;if(a){const provider=readApprovedEcologyProvider(org,member);if(!provider)return false;const identity={organizationId:org,memberId:member,providerId:provider.id};if(a.providerId)return ecologyCanViewAssignedOrder({serviceId:product.id,supplierCents:p!.supplierCents,assignee:{...a,providerId:a.providerId,qualificationId:a.offerId}},identity);return a.organizationId===org&&a.memberId===member&&(qualificationRows().some(q=>q.id===a.offerId&&q.providerId===provider.id&&q.serviceId===product.id)||offers.some(o=>o.id===a.offerId));}if(!materialsApproved(r.customerMaterials)||p&&p.status!=="待接单")return false;if(ecologyProcurementHold(org,member,r.id,false))return false;const qualification=matchingCatalogQualification(org,member,product.id,r.commerce.price.supplierCents,regionForOrder(r));return !!qualification&&dispatchAllowsClaim(r,org,member,qualification.id);}
 return offers.some(o=>o.id===r.serviceId)&&(!r.commerce||validDemoPayment(r));
}
export function readProviderDemoRequests(org:string,member:string){
 return readScopedEcoOrders(org,member).filter(r=>supplierCanHandle(r,org,member)).map(r=>({...r,materialVersion:r.customerMaterials?.history?.filter(v=>v.status==="待审核").length??(r.customerMaterials?1:0),procurement:r.procurement?{...r.procurement,materials:r.procurement.assignee?.organizationId===org&&r.procurement.assignee?.memberId===member?r.procurement.materials:r.procurement.materials?{at:r.procurement.materials.at,scope:"资料已由硕米核验，接单后查看授权说明"}:undefined}:undefined,customerMaterials:undefined,contact:undefined,customerRegistrationRegion:undefined,customerRegionVerification:undefined,...(catalogService(r.serviceId)?{detail:"由硕米统一核验及中转服务资料；不得直接联系客户。",region:r.serviceTargetRegion&&r.serviceTargetRegion!=="ANY"?ecologyRegionName(r.serviceTargetRegion):(r.serviceId==="shuomi-us-company"?"美国":r.serviceId?.startsWith("shuomi-custom-")?"由硕米核验":"中国")}:{})}));
}
export async function requestProviderMaterialSupplement(org:string,member:string,id:string,note:string){
 return navigator.locks.request(aftercareKey+":write",()=>ecoLocked(org,member,()=>{
  const rows=readScopedEcoOrders(org,member),r=rows.find(x=>x.id===id),p=r?.procurement;
  if(!r||!p||!supplierCanHandle(r,org,member)||p.assignee?.organizationId!==org||p.assignee.memberId!==member||p.status!=="服务中"||!p.materials||!materialsApproved(r.customerMaterials)||p.supplement&&!["已完成","已驳回"].includes(p.supplement.status)||ecologyProcurementHold(org,member,id,true))throw Error("当前订单不能申请补充资料");
  const reason=note.trim();if(!reason||reason.length>500)throw Error("请填写补充要求，最多500字");
  const at=new Date().toISOString(),historical:CustomerMaterials|undefined=r.customerMaterials??(r.detail?.trim()?{form:{version:1,fields:[{id:"mf-legacy-details",label:"需求说明",type:"textarea",required:true,help:"原订单办理说明"}]},answers:{"mf-legacy-details":r.detail.trim()},status:"已审核",reviewedAt:p.materials.at}:undefined);if(!historical||!validMaterialAnswers(historical.form,historical.answers))throw Error("历史订单缺少可核验资料，请联系硕米处理");
  writeEcoRows(org,member,rows.map(x=>x.id===id?{...r,customerMaterials:historical,updated:new Date().toLocaleString("sv-SE").slice(0,16),procurement:{...p,supplementHistory:[...(p.supplementHistory??[]),...(p.supplement?[p.supplement]:[])],supplement:{status:"待硕米审核",note:reason,at}}}:x));
 }));
}
export async function advanceProviderDemoRequest(org:string,member:string,id:string,expected?:ServiceRecord["status"],deliverySummary?:string){
 return navigator.locks.request(aftercareKey+":write",()=>ecoLocked(org,member,()=>{
  if(!readApprovedEcologyProvider(org,member))throw Error("没有已入驻的服务商身份");
  const rows=readScopedEcoOrders(org,member);
  const r=rows.find(x=>x.id===id&&supplierCanHandle(x,org,member));
  if(!r||(r.commerce&&!validDemoPayment(r))||!["待确认","服务中"].includes(r.status)||(expected&&r.status!==expected))throw Error("订单状态已变化或未支付，请刷新");
  if(r.procurement){
   const p=r.procurement,now=new Date().toISOString();
   const hold=ecologyProcurementHold(org,member,r.id,!!p.assignee);if(hold)throw Error(hold+"，暂不可继续履约");
   if(p.saleId!==r.id||p.id!=="PO-"+r.id||p.serviceId!==r.serviceId||p.supplierCents!==r.commerce?.price.supplierCents)throw Error("采购单凭证不一致");
   let next:ServiceRecord;
   if(r.status==="待确认"&&p.status==="待接单"&&!p.assignee){const offer=matchingCatalogQualification(org,member,p.serviceId,p.supplierCents,regionForOrder(r));if(!offer||!dispatchAllowsClaim(r,org,member,offer.id))throw Error("承接资格或平台派单已变化");next={...r,status:"服务中",progress:"硕米已安排服务办理",updated:new Date().toLocaleString("sv-SE").slice(0,16),next:"由硕米统一协调办理资料及进度。",procurement:{...p,status:"服务中",assignee:{organizationId:org,memberId:member,offerId:offer.id,providerId:readApprovedEcologyProvider(org,member)!.id},claimedAt:now}};}
   else if(r.status==="服务中"&&p.status==="服务中"&&p.assignee?.organizationId===org&&p.assignee.memberId===member){const summary=deliverySummary?.trim();if(p.workflowVersion===1&&(!p.materials||!materialsApproved(r.customerMaterials)||p.supplement&&!["已完成","已驳回"].includes(p.supplement.status)||!summary||summary.length>1000))throw Error("请等待硕米确认办理资料，并填写演示交付成果说明");if(p.deliveries?.some(d=>d.status==="待审核"))throw Error("已有待审核成果");const deliveries=summary?[...(p.deliveries??[]),{id:"DELIVERY-"+crypto.randomUUID(),summary,at:now,status:"待审核" as const}]:p.deliveries;next={...r,progress:"服务成果待硕米审核",updated:new Date().toLocaleString("sv-SE").slice(0,16),next:"服务成果已提交硕米，审核后由硕米交付。",procurement:{...p,status:"待硕米审核",submittedAt:now,deliveries}};}
   else throw Error("采购状态已变化，不能重复接单或提交");
   writeEcoRows(org,member,rows.map(x=>x.id===id?next:x));return next;
  }
  const status:ServiceRecord["status"]=r.status==="待确认"?"服务中":"待验收";
  const next:ServiceRecord={...r,status,progress:stageLabel(status),updated:new Date().toLocaleString("sv-SE").slice(0,16),next:status==="待验收"?"服务商已提交演示交付，等待需求方验收。":"服务商已确认演示需求。",...(r.commerce&&status==="待验收"?{commerce:{...r.commerce,deliveredAt:new Date().toISOString()}}:{})};
  writeEcoRows(org,member,rows.map(x=>x.id===id?next:x));return next;
 }));
}
async function changeBuyerCommercialOrder(org:string,member:string,id:string,operation:"pay"|"accept"|"cancel"|"reject",method:"wallet"|"alipay"|"wechat"="alipay",reason=""){
 return navigator.locks.request(aftercareKey+":write",()=>ecoLocked(org,member,async()=>{
  const rows=readScopedEcoOrders(org,member),r=rows.find(x=>x.id===id),x=r?.commerce;
  if(!r||!x||x.id!==id||x.price.kind!=="ecology"||x.price.providerId!==org)throw Error("原交易不存在");
  const now=new Date().toISOString();
  let next:ServiceRecord;
  if(operation==="cancel"){
   if(r.status!=="待支付"||x.paid||x.payment||r.procurement||readDemoPurchases(org).some(p=>p.id==="ECO-WALLET-"+id))throw Error("订单已付款或存在扣款凭证，不可取消，请恢复交易或申请售后");
   next={...r,status:"已取消",progress:"未付款订单已取消",next:"订单已关闭，未扣款、未生成采购单。",action:"查看详情",updated:new Date().toLocaleString("sv-SE").slice(0,16)};
  }else if(operation==="pay"){
   if(r.status!=="待支付"||x.paid||x.payment||r.procurement)throw Error("订单已支付或状态变化");
   if(!expansionScoped(org,member))throw Error("仅指定管理员演示账号可支付");
    const walletId="ECO-WALLET-"+id;
    const pinnedMaterials=r.customerMaterials??(catalogService(r.serviceId)?unpaidMaterials(r):undefined);
    if(pinnedMaterials&&!validMaterialAnswers(pinnedMaterials.form,pinnedMaterials.answers)&&!readDemoPurchases(org).some(p=>p.id===walletId))throw Error("办理资料不完整，请修改资料后再支付");
    if(id.startsWith("DEMO-ECO-REVIEW-")&&method==="wallet")throw Error("验收案例仅允许模拟扫码，不扣减普通演示钱包");
    if(method==="wallet"||readDemoPurchases(org).some(p=>p.id===walletId)){await commitDemoEcologyWalletPayment(org,r.service,x.price.customerCents,walletId);method="wallet";}
   next={...r,...(catalogService(r.serviceId)?{procurement:{id:"PO-"+id,saleId:id,serviceId:r.serviceId!,supplierCents:x.price.supplierCents,createdAt:now,status:"待接单" as const,workflowVersion:1 as const}}:{}),status:"待确认",...(pinnedMaterials?{customerMaterials:validMaterialAnswers(pinnedMaterials.form,pinnedMaterials.answers)?{...pinnedMaterials,status:"待审核" as const,submittedAt:now,history:[...(pinnedMaterials.history??[]),{at:now,status:"待审核" as const,answers:pinnedMaterials.answers}]}:pinnedMaterials}:{}),progress:pinnedMaterials?(validMaterialAnswers(pinnedMaterials.form,pinnedMaterials.answers)?"办理资料待硕米审核":"待填写办理资料"):stageLabel("待确认"),action:"查看进度",next:pinnedMaterials?"演示付款成功，硕米审核办理资料后安排服务。":"演示付款成功，由硕米安排服务办理。",updated:new Date().toLocaleString("sv-SE").slice(0,16),commerce:{...x,paid:true,payment:{id:"PAY-DEMO-"+id,at:now,amountCents:x.price.customerCents,demo:true,method}}};
  }else{
   if(r.procurement){const hold=ecologyProcurementHold(org,member,r.id,!!r.procurement.assignee);if(hold)throw Error(hold+"，暂不可验收")}
   if(r.status!=="待验收"||!validDemoPayment(r)||!x.deliveredAt||x.acceptedAt||r.procurement&&(r.procurement.acceptanceReview?.status==="待硕米审核"||r.procurement.status!=="待用户验收"||r.procurement.workflowVersion===1&&r.procurement.deliveries?.at(-1)?.status!=="已通过"))throw Error("尚未完成交付或已验收");
   if(operation==="reject"){const p=r.procurement,d=p?.deliveries?.at(-1),note=reason.trim();if(!p?.assignee||!d||!note||note.length>500)throw Error("请填写整改原因，最多500字；历史订单可通过售后处理");next={...r,progress:"客户验收反馈待硕米审核",next:"硕米正在审核整改要求，暂不可确认验收。",updated:new Date().toLocaleString("sv-SE").slice(0,16),procurement:{...p,acceptanceHistory:[...(p.acceptanceHistory??[]),...(p.acceptanceReview?[p.acceptanceReview]:[])],acceptanceReview:{deliveryId:d.id,reason:note,at:now,status:"待硕米审核"}}};}
   else next={...r,...(r.procurement?{procurement:{...r.procurement,status:"已完成" as const,completedAt:now}}:{}),status:"已完成",progress:stageLabel("已完成"),action:"查看成果",next:"买家已确认演示验收。未配置合同售后期限，暂不允许结算。",updated:new Date().toLocaleString("sv-SE").slice(0,16),commerce:{...x,fulfillment:"completed",acceptedAt:now}};
  }
  writeEcoRows(org,member,rows.map(y=>y.id===id?next:y));return next;
 }));
}
function MaterialInput({field,value,onChange}:{field:MaterialField;value:MaterialValue|undefined;onChange:(v:MaterialValue)=>void}){
 const label=field.label+(field.required?" *":""),v=typeof value==="string"?value:"";
 if(field.type==="group"){
  const rows=(Array.isArray(value)&&value.every(x=>typeof x==="object")?value:[]) as Record<string,string|string[]>[];
  return <section className={styles.requestIntro}><strong>{label}</strong>{field.help&&<p>{field.help}</p>}{rows.map((row,i)=><div className={styles.ecoForm} key={i}><strong>第 {i+1} 组</strong>{field.children?.map(f=><MaterialInput key={f.id} field={f} value={row[f.id]} onChange={x=>onChange(rows.map((r,j)=>i===j?{...r,[f.id]:x}:r) as MaterialValue)}/>)}<button type="button" onClick={()=>onChange(rows.filter((_,j)=>j!==i))}>移除此组</button></div>)}<button type="button" disabled={rows.length>=10} onClick={()=>onChange([...rows,{}])}>＋ 添加{field.label}</button></section>;
 }
 if(field.type==="multiple"||field.type==="radio"){
  const selected=Array.isArray(value)?value as string[]:[v];
  return <fieldset><legend>{label}</legend>{field.help&&<small>{field.help}</small>}{field.options?.map(o=><label key={o} style={{display:"flex",alignItems:"center",gap:8}}><input style={{width:"auto"}} type={field.type==="radio"?"radio":"checkbox"} checked={selected.includes(o)} onChange={e=>onChange(field.type==="radio"?o:e.target.checked?[...selected,o]:selected.filter(x=>x!==o))}/>{o}</label>)}</fieldset>;
 }
 if(field.type==="file"||field.type==="image"){
  const files=Array.isArray(value)?value as string[]:[];
  return <div className={styles.requestIntro}><strong>{label}</strong><p>{field.help||"演示附件占位；请勿选择或上传真实证件。"}</p><p>已模拟添加 {files.length} / {field.maxFiles??1} 份</p>{(field.fileFormats?.length||field.maxFileMB)&&<small>演示配置：{field.fileFormats?.join("、")}{field.maxFileMB?" · 单个不超过 "+field.maxFileMB+" MB":""}</small>}<button type="button" disabled={files.length>=(field.maxFiles??1)} onClick={()=>onChange([...files,"DEMO-附件-"+(files.length+1)])}>模拟添加{field.type==="image"?"图片":"附件"}</button>{files.length>0&&<button type="button" onClick={()=>onChange(files.slice(0,-1))}>移除附件</button>}</div>;
 }
 if(field.type==="registration")return <div><strong>{label}</strong>{field.help&&<small>{field.help}</small>}<EcologyRegistrationPicker value={v} onChange={onChange}/><label>{field.label}<input value={v} maxLength={20} placeholder="例如 CN-ZJ-YIW" onChange={e=>onChange(e.target.value.toUpperCase())}/></label></div>;
 return <label>{label}{field.type==="textarea"||field.type==="address"?<textarea value={v} placeholder={field.placeholder} rows={2} maxLength={1000} onChange={e=>onChange(e.target.value)}/>:field.type==="select"?<select value={v} onChange={e=>onChange(e.target.value)}><option value="">请选择</option>{field.options?.map(o=><option key={o}>{o}</option>)}</select>:<input value={v} placeholder={field.placeholder} maxLength={field.type==="text"?500:1000} type={field.type==="number"?"number":field.type==="date"?"date":field.type==="email"?"email":field.type==="phone"?"tel":"text"} onChange={e=>onChange(e.target.value)}/ >}{field.help&&<small>{field.help}</small>}</label>;
}
function MaterialFields({form,answers,onChange,correctionIds}:{form:MaterialForm;answers:MaterialAnswers;onChange:(a:MaterialAnswers)=>void;correctionIds?:string[]}){
 return <>{form.fields.map((f,i)=><div key={f.id} data-material-field-id={f.id}>{f.section&&f.section!==form.fields[i-1]?.section&&<h3 style={{margin:"12px 0 4px"}}>{f.section}</h3>}{correctionIds?.length&&!correctionIds.includes(f.id)?<div className={styles.requestIntro}><strong>{f.label}</strong><p>已提交，无需修改</p></div>:<MaterialInput field={f} value={answers[f.id]} onChange={v=>onChange({...answers,[f.id]:v})}/>}</div>)}</>;
}
function CustomerMaterialForm({materials,onSave,busy,prepayment=false}:{materials:CustomerMaterials;onSave:(a:MaterialAnswers,submit:boolean)=>void;busy:boolean;prepayment?:boolean}){
 const [answers,setAnswers]=useState<MaterialAnswers>(materials.answers);
 useEffect(()=>setAnswers(materials.answers),[materials.submittedAt,materials.reviewedAt,materials.status]);
 const editable=materials.status==="待填写"||materials.status==="待补充";
 return <section className={styles.requestIntro} aria-label="客户办理资料"><strong>客户办理资料 · V{materials.form.version}</strong><p>{materials.status}</p>{materials.note&&<p>审核意见：{materials.note}</p>}{(materials.correctionFieldIds??materials.correctionFields)?.length?<p>只需修改指定字段，其余资料保持不变。</p>:null}{materials.history?.length?<details><summary>资料提交与审核记录（{materials.history.length}）</summary>{materials.history.map((v,i)=><p key={i}>V{i+1} · {v.status} · {v.at.slice(0,16).replace("T"," ")} {v.note}</p>)}</details>:null}<p className={styles.demoHint}>仅使用虚构演示资料，不输入真实身份证、营业执照或个人敏感信息；附件仅为模拟占位。</p>{editable?<div className={styles.ecoForm}><MaterialFields form={materials.form} answers={answers} onChange={setAnswers} correctionIds={materials.status==="待补充"?(materials.correctionFieldIds??materials.correctionFields):undefined}/><footer className={styles.dialogActions}>{!prepayment&&<button type="button" disabled={busy} onClick={()=>onSave(answers,false)}>保存资料草稿</button>}<button type="button" disabled={busy} className={styles.primary} onClick={()=>onSave(answers,true)}>{prepayment?"保存修改":"提交办理资料"}</button></footer></div>:<p>{materials.status==="已审核"?"资料已审核，硕米安排服务商办理。":"已提交，等待硕米核验。"}</p>}</section>;
}

const joinActions:Record<JoinStatus,string>={"待审核":"查看申请进度","待补充资料":"补充申请资料","审核通过":"签署合作协议","已签署":"完成入驻","服务待审核":"查看审核进度","已入驻":"管理我的供应"};

/** Platform-owned customer catalog; provider approvals cannot append public products. */
export function readShowcaseEcologyCatalog(){return currentMarketServices().map(({id,name,category,description,finalCents})=>({id,name,category,description,finalCents}));}

type DialogState =
  | { kind: "service"; service: Service }
  | { kind: "request"; service: Service }
  | { kind: "record"; record: ServiceRecord }
  | { kind: "join"; tab: "requirements" | "preview" };

function AccessibleDialog({ title, children, onClose, side = false }: {
  title: string; children: ReactNode; onClose: () => void; side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const previous = document.activeElement;
    const element = ref.current;
    if (element && !element.open) element.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={ref} className={side ? styles.drawer : styles.dialog} aria-labelledby={label}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <header className={styles.dialogHead}><h2 id={label}>{title}</h2><button type="button" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button></header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}

// Shared public rendering: the editor preview and the storefront use the same components.
function EcologyServiceCard({service:s,onDetails}:{service:Service;onDetails:()=>void}){
 return <article className={styles.serviceCard} style={{ "--accent": s.color } as CSSProperties}>
          <div className={styles.serviceCardTop}><span className={styles.serviceIcon}><s.Icon size={23} aria-hidden="true" /></span><div><div className={styles.serviceCardTitle}><h2 title={s.name}>{s.name}</h2></div><p title={s.description}>{s.description}</p>{!!s.display?.tags?.length&&<div className={styles.serviceCardTags} aria-label="服务标签">{s.display.tags.map(t=><span key={t} title={t}>{t}</span>)}</div>}</div></div>
          <div className={styles.points}><strong>服务要点</strong><ul>{s.points.slice(0,3).map(point=><li key={point}><span title={point}>{point}</span></li>)}</ul></div>
           <div className={styles.platformPrice}><small>硕米服务价</small><strong>¥{s.finalCents===undefined?"—":(s.finalCents/100).toFixed(2)}</strong></div>
          <button type="button" onClick={onDetails}>查看详情</button>
        </article>;
}
function EcologyServiceDetail({service}:{service:Service}){
 return <>      <div className={styles.serviceDetailLead}>
        <span className={styles.serviceDetailIcon} style={{"--service-accent":service.color} as CSSProperties}><service.Icon size={27} aria-hidden="true"/></span>
        <div><span className={styles.serviceCategory}>{service.category}</span><h3>{service.name}</h3><p>{service.description}</p></div>
      </div>
      {!!service.display?.tags?.length&&<div className={styles.serviceDetailTags}>{service.display.tags.map(t=><span key={t}>{t}</span>)}</div>}
      <div className={styles.serviceDetailGrid}>
        <section className={styles.serviceDetailPanel}><h3>服务要点</h3><ul className={styles.dialogList}>{service.points.map(t=><li key={t}><CheckCircle2 size={16}/>{t}</li>)}</ul></section>
        <div className={styles.serviceDetailAside}>
          {service.providerNote.trim()&&<section className={styles.serviceDetailPanel}><h3>服务范围</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{service.providerNote}</p></section>}
          <section className={styles.serviceDetailPanel}><h3>办理周期与费用</h3>{service.display?.duration?.trim()&&<p>{service.display.duration}</p>}<p>{service.finalCents!==undefined?"平台服务价：¥"+(service.finalCents/100).toFixed(2)+" / 次":"办理周期及服务费用由服务方根据具体需求评估，并在双方确认方案后提供。"}</p></section>
        </div>
      </div>
      {[["费用包含范围",service.scope],["费用不包含项",service.display?.exclusions],["办理资料说明",service.display?.materials],["办理流程",service.display?.steps],["交付标准",service.display?.delivery],["注意事项",service.display?.notes],["售后规则",service.display?.aftercare]].some(([,value])=>value?.trim())&&<div className={styles.serviceDetailGrid}>{[["费用包含范围",service.scope],["费用不包含项",service.display?.exclusions],["办理资料说明",service.display?.materials],["办理流程",service.display?.steps],["交付标准",service.display?.delivery],["注意事项",service.display?.notes],["售后规则",service.display?.aftercare]].filter(([,value])=>value?.trim()).map(([label,value])=><section key={label} className={styles.serviceDetailPanel}><h3>{label}</h3>{label==="办理流程"?<ol className={styles.serviceWorkflow} role="list" aria-label="办理流程步骤">{value!.split(/\r?\n/).map(t=>t.trim()).filter(Boolean).map((t,i)=><li key={i}><span className={styles.workflowIndex} aria-hidden="true">{i+1}</span><span className={styles.workflowText}>{t}</span></li>)}</ol>:<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{value}</p>}</section>)}</div>}
      <p className={styles.disclaimer}>服务信息为本地演示，具体服务范围、费用包含项、办理条件及交付周期由硕米确认。</p>
</>;
}
type EcologyPreviewPayload={id?:string;name:string;category:string;description:string;saleCents?:number;scope:string;display?:ServiceDisplay;light:boolean};
export function EcologyServiceEditorPreview(){
 const [draft,setDraft]=useState<EcologyPreviewPayload|null>(null);
 const [mode,setMode]=useState<"card"|"detail"|"materials">("card");
 const [materialPreview,setMaterialPreview]=useState<MaterialForm|null>(null);const [previewAnswers,setPreviewAnswers]=useState<MaterialAnswers>({});
 useEffect(()=>{
  if(window.parent===window)return;
  const receive=(event:MessageEvent)=>{
   if(event.origin!==window.location.origin||event.source!==window.parent)return;
    if(event.data?.type==="shuomi:ecology-material-preview"){const form=event.data.payload;if(form!==null&&!validMaterialForm(form))return;setMaterialPreview(form);setPreviewAnswers({});setMode("materials");return}if(event.data?.type!=="shuomi:ecology-editor-preview")return;
   const v=event.data.payload;
   if(!v||typeof v.name!=="string"||typeof v.category!=="string"||typeof v.description!=="string"||typeof v.scope!=="string")return;
   const d=v.display,clip=(x:unknown,max:number)=>typeof x==="string"?x.slice(0,max):"";
   const display=d&&typeof d==="object"?{icon:typeof d.icon==="string"&&Object.hasOwn(serviceIcons,d.icon)?d.icon:"building",color:serviceColors.includes(d.color)?d.color:"#7367F0",points:Array.isArray(d.points)?d.points.slice(0,5).map((p:unknown)=>clip(p,36)):[],detail:clip(d.detail,1000),duration:clip(d.duration,100),materials:clip(d.materials,1000),delivery:clip(d.delivery,1000),aftercare:clip(d.aftercare,1000),tags:Array.isArray(d.tags)?[...new Set<string>(d.tags.slice(0,6).map((t:unknown)=>clip(t,10).trim()).filter(Boolean))]:[],exclusions:clip(d.exclusions,1000),steps:clip(d.steps,1000),notes:clip(d.notes,1000)}:undefined;
   setDraft({id:clip(v.id,100),name:clip(v.name,100),category:clip(v.category,30),description:clip(v.description,500),scope:clip(v.scope,1000),saleCents:Number.isSafeInteger(v.saleCents)&&v.saleCents>0&&v.saleCents<=100000000?v.saleCents:undefined,display,light:v.light===true});
  };
  window.addEventListener("message",receive);window.parent.postMessage({type:"shuomi:ecology-editor-preview-ready"},window.location.origin);
  return()=>window.removeEventListener("message",receive);
 },[]);
 if(!draft)return <p style={{padding:16}}>等待编辑内容…</p>;
 const base=services.find(s=>s.id===draft.id),d=draft.display;
 const service:Service={id:draft.id||"editor-preview",name:draft.name||"服务名称",category:draft.category||"服务分类",description:draft.description||(!d?base?.description:undefined)||"填写服务简介后显示",points:d?d.points.filter(Boolean):base?.points??[],color:d?.color??base?.color??"#7367F0",Icon:d?serviceIcons[d.icon as keyof typeof serviceIcons]:base?.Icon??Building2,providerNote:d?d.detail:base?.providerNote||"",display:d,scope:draft.scope,finalCents:draft.saleCents};
 return <div className={draft.light?"light":""}><main className={styles.page+" "+styles.editorPreview} data-eco-page="market" data-ecology-editor-preview>
  <div className={styles.editorPreviewTabs}><button type="button" aria-pressed={mode==="card"} onClick={()=>setMode("card")}>商城卡片</button><button type="button" aria-pressed={mode==="detail"} onClick={()=>setMode("detail")}>服务详情</button>{materialPreview&&<button type="button" aria-pressed={mode==="materials"} onClick={()=>setMode("materials")}>客户表单</button>}</div>
  {mode==="materials"?<section className={styles.dialog+" "+styles.editorDetail}><div className={styles.dialogBody}><h3>客户办理资料预览</h3><p className={styles.demoHint}>仅预览，不保存资料、不产生订单。</p>{materialPreview?<div className={styles.ecoForm}><MaterialFields form={materialPreview} answers={previewAnswers} onChange={setPreviewAnswers}/></div>:<p>尚未配置字段</p>}<footer className={styles.dialogActions}><button type="button" onClick={()=>setMode("card")}>返回卡片</button><button type="button" className={styles.primary} disabled>订单支付</button></footer></div></section>:mode==="card"?<EcologyServiceCard service={service} onDetails={()=>setMode("detail")}/>:<section className={styles.dialog+" "+styles.editorDetail}><div className={styles.dialogBody}><EcologyServiceDetail service={service}/><footer className={styles.dialogActions}><button type="button" onClick={()=>setMode("card")}>返回卡片</button><button type="button" className={styles.primary} disabled>填写资料</button></footer></div></section>}
 </main></div>;
}

export function ShowcaseEcologyServices({ pathname, navigate,organizationId,memberId }: {
  pathname: string; navigate: (path: string) => void;organizationId:string;memberId:string;
}) {
  const isHome = pathname === "/workbench/services";
  const isMarket = pathname.endsWith("/market");
  const isMine = pathname.endsWith("/mine");
  const isJoin = pathname.endsWith("/join");
  const [category, setCategory] = useState("全部服务");
  const [status, setStatus] = useState("全部服务");
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [serviceType, setServiceType] = useState("全部类型");
  const [order, setOrder] = useState("更新时间");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [commerceError,setCommerceError]=useState("");const [commerceBusy,setCommerceBusy]=useState(false);
  const creatingOrder=useRef(false);
  const requestKey=ecoOrdersKey(organizationId,memberId),joinKey=scopeKey(ECO_JOIN_KEY,organizationId,memberId);
  const [extraRecords,setExtraRecords]=useState<ServiceRecord[]>(()=>readScopedEcoOrders(organizationId,memberId));
  const [materialDraft,setMaterialDraft]=useState<MaterialAnswers>({});
  const [editingUnpaid,setEditingUnpaid]=useState(false),[cancelConfirm,setCancelConfirm]=useState(false),[rejectOpen,setRejectOpen]=useState(false),[rejectReason,setRejectReason]=useState("");
  const [requestDraft,setRequestDraft]=useState<RequestDraft>({region:"",details:"",contactName:"",contactWay:""});
  const [joinDraft,setJoinDraft]=useState<JoinDraft>({company:"",contact:"",category:"企业服务",region:"",description:""});
  const [joinRecord,setJoinRecord]=useState<JoinRecord|null>(()=>readScopedJoin(organizationId,memberId));
  useEffect(()=>{setJoinRecord(readScopedJoin(organizationId,memberId));const refresh=()=>{const rows=readScopedEcoOrders(organizationId,memberId);setExtraRecords(rows);setDialog(d=>d?.kind==="record"&&rows.some(r=>r.id===d.record.id)?{kind:"record",record:rows.find(r=>r.id===d.record.id)!}:d)};const onStorage=(e:StorageEvent)=>{if(e.key===requestKey||e.key===aftercareKey||e.key===null)refresh()};refresh();window.addEventListener(ecologyRequestChanged,refresh);window.addEventListener(aftercareChanged,refresh);window.addEventListener("storage",onStorage);return()=>{window.removeEventListener(ecologyRequestChanged,refresh);window.removeEventListener(aftercareChanged,refresh);window.removeEventListener("storage",onStorage)}},[organizationId,memberId,requestKey]);
  const onboardingReview=useDemoReview("providerReview",organizationId,memberId,joinRecord?.bridgeReviewId);
  const [joinError,setJoinError]=useState("");
  useEffect(()=>{
   if(!joinRecord?.bridgeReviewId||joinRecord.status!=="待审核"||onboardingReview?.id!==joinRecord.bridgeReviewId||onboardingReview.status==="待审核")return;
   const approved=onboardingReview.status==="已通过";
   const next:JoinRecord={...joinRecord,status:approved?"审核通过":"待补充资料",subjectVerified:approved,reviewNote:onboardingReview.reviewNote||(approved?"后台演示初审通过，请确认合作协议。":"后台初审未通过，请补充申请资料。")};
   try{localStorage.setItem(joinKey,JSON.stringify(next));setJoinRecord(next);window.dispatchEvent(new Event("shuomi:ecology-catalog-changed"))}catch{setJoinError("审核结果已收到，但本地保存失败")}
  },[joinRecord,onboardingReview]);

  const [subjectType,setSubjectType]=useState("企业");
  const [documents,setDocuments]=useState<string[]>([]);
  const [agreement,setAgreement]=useState(false);
  
  const [marketServices,setMarketServices]=useState(currentMarketServices);const [marketCategories,setMarketCategories]=useState(visibleMarketCategories);
  useEffect(()=>{const refresh=()=>{setMarketServices(currentMarketServices());const next=visibleMarketCategories();setMarketCategories(next);setCategory(old=>old==="全部服务"||next.some(c=>c.id===old)?old:"全部服务")};const onStorage=(e:StorageEvent)=>{if(e.key===platformTermsKey||e.key===marketCategoryKey||e.key===null)refresh()};refresh();window.addEventListener("storage",onStorage);window.addEventListener(ecologyProviderChanged,refresh);return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener(ecologyProviderChanged,refresh)}},[]);
  const [paymentMethod,setPaymentMethod]=useState<"wallet"|"alipay"|"wechat">("alipay");
  const {purchases}=useDemoPurchases(organizationId);
  const wallet=reconcileDemoPurchases(purchases,organizationId);
  const walletReceipt=dialog?.kind==="record"&&dialog.record.commerce?purchases.find(p=>p.id==="ECO-WALLET-"+dialog.record.id&&p.type==="生态服务"&&p.status==="模拟购买成功"&&Math.round(p.amountCny*100)===dialog.record.commerce!.price.customerCents&&p.detail===dialog.record.service):undefined;
  const activePaymentMethod=walletReceipt?"wallet":paymentMethod;
  const [showExamples,setShowExamples]=useState(true);
  const [scenarioMessage,setScenarioMessage]=useState("");
  const allRecords=useMemo(()=>[...extraRecords.filter(r=>showExamples||!r.id.startsWith("DEMO-ECO-REVIEW-")),...(showExamples?records:[])],[extraRecords,showExamples]);
  const seedScenarios=async()=>{
   if(!expansionScoped(organizationId,memberId)||commerceBusy)return;setCommerceBusy(true);setScenarioMessage("");
   try{const result=await ecoLocked(organizationId,memberId,()=>{
    const prior=readScopedEcoOrders(organizationId,memberId),catalog=currentMarketServices().filter(x=>x.finalCents&&readCatalogTerms().some(t=>t.id===x.id&&t.supplierCents>0&&t.supplierCents<=x.finalCents!));if(!catalog.length)throw Error("暂无可用服务产品");
    const now=new Date(),at=now.toISOString(),provider=readApprovedEcologyProvider(organizationId,memberId),add:ServiceRecord[]=[];
    const fallback:MaterialForm={version:1,fields:[{id:"mf-demo-company",label:"演示企业名称",type:"text",required:true,help:"仅用于模拟"},{id:"mf-demo-note",label:"演示办理说明",type:"textarea",required:true,help:"仅用于模拟"}]};
    const qualified=catalog.find(x=>{const t=readCatalogTerms().find(t=>t.id===x.id)!;return !!matchingCatalogQualification(organizationId,memberId,x.id,t.supplierCents,x.regionCode??"ANY")});
    const cases=["unpaid","review","supplement","waiting","working","provider-request","delivery","completed","payment-failed","cancelled","provider-supplement","provider-recheck","provider-rejected","delivery-returned","wallet-low","acceptance-rework","cannot-supplement","refund-request","partial-refund","full-refund"];
    for(const [i,kind] of cases.entries()){
      const id="DEMO-ECO-REVIEW-"+kind;if(prior.some(r=>r.id===id))continue;
      const assigned=["working","provider-request","delivery","completed","provider-supplement","provider-recheck","provider-rejected","delivery-returned","acceptance-rework"].includes(kind);if(assigned&&!qualified)continue;
      const service=assigned?qualified!:catalog[i%catalog.length],term=readCatalogTerms().find(t=>t.id===service.id)!;
      // An explicitly marked synthetic form is independent from the live catalog configuration.
      const form=fallback,answers={"mf-demo-company":"演示企业 "+(i+1),"mf-demo-note":"模拟办理资料，不含真实个人信息"};
      const materialStatus:CustomerMaterials["status"]=["unpaid","payment-failed","cancelled","wallet-low"].includes(kind)?"待填写":["review","provider-recheck"].includes(kind)?"待审核":["supplement","provider-supplement","cannot-supplement"].includes(kind)?"待补充":"已审核";
      const price=quoteProviderOrder({kind:"ecology",providerId:organizationId,itemId:service.id,currency:"CNY",quantity:1,supplierUnitCents:term.supplierCents,rules:{item:{id:"SHUOMI-ECO-"+service.id,version:"V2",mode:"fixed",basisPoints:0,fixedCents:term.saleCents-term.supplierCents,fixedBasis:"unit"}}});
      const paid=!["unpaid","payment-failed","cancelled","wallet-low"].includes(kind),done=kind==="completed",delivery=kind==="delivery"||kind==="acceptance-rework"||done,status:ServiceRecord["status"]=kind==="cancelled"?"已取消":!paid?"待支付":done?"已完成":delivery?"待验收":assigned?"服务中":"待确认";
      const offer=assigned?matchingCatalogQualification(organizationId,memberId,service.id,term.supplierCents,service.regionCode??"ANY"):undefined;
      const row:ServiceRecord={id,service:service.name+"（验收演示）",serviceId:service.id,status,createdAt:at,updated:now.toLocaleString("sv-SE").slice(0,16),progress:["等待模拟支付","办理资料待硕米审核","需补充演示企业名称","资料审核通过，待安排承接","正在办理","服务商补充要求待硕米审核","成果已审核，待验收","演示服务已完成","上次模拟付款失败，可重新扫码支付","未付款订单已取消","已接单，等待客户补充","已接单，等待硕米复审","补充要求已驳回，可继续办理","交付成果被退回，等待重新提交","验收专用钱包余额不足，请切换扫码","客户验收整改测试：请提交退回要求","资料无法补齐：请申请取消服务","退款流程测试：请发起售后并审核","部分退款测试：请按实际演示金额发起退款","全额退款测试：请发起取消服务并审核"][i],action:status==="待支付"?"去支付":"查看详情",next:"验收专用模拟订单；不发生真实付款或交付。",customerMaterials:{form,answers,status:materialStatus,submittedAt:paid?at:undefined,reviewedAt:materialStatus==="已审核"||materialStatus==="待补充"?at:undefined,...(["supplement","provider-supplement","provider-recheck","cannot-supplement"].includes(kind)?{note:"请修改演示企业名称",correctionFieldIds:["mf-demo-company"]}:{})},serviceRegionCode:service.regionCode??"ANY",serviceTargetRegion:service.serviceTargetRegion??"ANY",dispatchPriority:"pool",commerce:{id,price,paid,fulfillment:done?"completed":"pending",eligibleAt:null,openDispute:false,refunds:[],...(paid?{payment:{id:"PAY-DEMO-"+id,at,amountCents:price.customerCents,demo:true,method:"alipay"}}:{}),...(delivery?{deliveredAt:at}:{}),...(done?{acceptedAt:at}:{})},...(paid?{procurement:{id:"PO-"+id,saleId:id,serviceId:service.id,supplierCents:term.supplierCents,createdAt:at,status:done?"已完成":delivery?"待用户验收":assigned?"服务中":"待接单",workflowVersion:1,...(materialStatus==="已审核"?{materials:{at,scope:"已核验演示客户资料"}}:{}),...(assigned&&offer&&provider?{assignee:{organizationId,memberId,offerId:offer.id,providerId:provider.id},claimedAt:at}:{}),...(["provider-request","provider-supplement","provider-recheck","provider-rejected"].includes(kind)?{supplement:{status:kind==="provider-request"?"待硕米审核" as const:kind==="provider-supplement"?"待客户补充" as const:kind==="provider-recheck"?"待复审" as const:"已驳回" as const,note:"请核对演示企业名称",at,...(kind==="provider-rejected"?{reviewNote:"演示：现有资料可正常办理"}:{})}}:{}),...(kind==="delivery-returned"?{deliveries:[{id:"DELIVERY-"+id,summary:"第一次演示办理成果",at,status:"已退回" as const,reviewNote:"请补充成果清单",reviewedAt:at}]}:{}),...(delivery?{submittedAt:at,reviewedAt:at,deliveries:[{id:"DELIVERY-"+id,summary:"演示办理成果清单",at,status:"已通过",reviewedAt:at}]}:{}),...(done?{completedAt:at}:{})}}:{})};
      add.push(row);
    }
    if(add.length)writeEcoRows(organizationId,memberId,[...add,...prior]);return {count:add.length,qualified:!!qualified};
   });setScenarioMessage("新增 "+result.count+" 条验收演示订单，已有记录不覆盖。"+(result.qualified?"":"当前无可核验承接资格，服务商已接单案例未生成；请先完成承接资格审核。"));
   }catch(e){setScenarioMessage(e instanceof Error?e.message:"生成失败")}finally{setCommerceBusy(false)}
  };
  const [resetScenarioConfirm,setResetScenarioConfirm]=useState(false);
  const resetScenarios=async()=>{if(!expansionScoped(organizationId,memberId)||commerceBusy)return;setCommerceBusy(true);setScenarioMessage("");try{const count=await navigator.locks.request(aftercareKey+":write",()=>ecoLocked(organizationId,memberId,()=>{const rows=readScopedEcoOrders(organizationId,memberId),cases=readAftercare({organizationId,memberId}),ledger=readDemoPurchases(organizationId);const removable=rows.filter(r=>r.id.startsWith("DEMO-ECO-REVIEW-")&&!cases.some(c=>c.source.kind==="ecology"&&c.source.id===r.id)&&!ledger.some(p=>p.id==="ECO-WALLET-"+r.id));if(removable.length)writeEcoRows(organizationId,memberId,rows.filter(r=>!removable.some(x=>x.id===r.id)));return removable.length}));setScenarioMessage("已清除 "+count+" 条无资金或售后关联的验收案例；关联凭证的案例保留。可重新生成。");setResetScenarioConfirm(false)}catch(e){setScenarioMessage(e instanceof Error?e.message:"重置失败")}finally{setCommerceBusy(false)}};
  const saveJoin=(next:JoinRecord)=>{try{localStorage.setItem(joinKey,JSON.stringify(next));setJoinRecord(next);window.dispatchEvent(new Event(ecologyProviderChanged))}catch{setJoinError("保存失败，请检查浏览器存储权限")}};
  const legacyForm:MaterialForm={version:1,fields:[{id:"mf-legacy-details",label:"需求说明",type:"textarea",required:true,help:"填写办理需求"},{id:"mf-legacy-name",label:"联系人",type:"text",required:true,help:"仅供硕米联系"},{id:"mf-legacy-contact",label:"联系方式",type:"text",required:true,help:"不向供应商公开"}]};
  const createRequest=async()=>{
    if(!dialog||dialog.kind!=="request"||commerceBusy||creatingOrder.current||(!dialog.service.materialForm&&(!requestDraft.details.trim()||!requestDraft.contactName.trim()||!requestDraft.contactWay.trim())))return;
    const selected=dialog.service,draft={...requestDraft};if(selected.materialForm&&!validMaterialAnswers(selected.materialForm,materialDraft)){setCommerceError("请核对必填字段及资料格式");return}creatingOrder.current=true;setCommerceBusy(true);setCommerceError("");
    try{
     const record=await ecoLocked(organizationId,memberId,()=>{
      const now=new Date(),id="DEMO-"+crypto.randomUUID();
      const product=currentMarketServices().find(v=>v.id===selected.id);
      if(!product||product.finalCents!==selected.finalCents||JSON.stringify(product.materialForm)!==JSON.stringify(selected.materialForm)||JSON.stringify(product.display)!==JSON.stringify(selected.display)||product.scope!==selected.scope||product.description!==selected.description)throw Error("服务、价格或资料配置已变化，请返回市场重新确认");
      if(!product.finalCents||organizationId!=="SM-ENT-000001"||memberId!=="admin")throw Error("当前仅管理员演示账号可模拟购买");
      const supplierCents=readCatalogTerms().find(t=>t.id===product.id&&t.active&&visibleMarketCategories().some(c=>c.id===(t.service.categoryId??t.service.category)))?.supplierCents??0;
      if(!Number.isSafeInteger(supplierCents)||supplierCents<=0||supplierCents>product.finalCents)throw Error("供货价配置异常");
      const price=quoteProviderOrder({kind:"ecology",providerId:organizationId,itemId:product.id,currency:"CNY",quantity:1,supplierUnitCents:supplierCents,rules:{item:{id:"SHUOMI-ECO-"+product.id,version:"V2",mode:"fixed",basisPoints:0,fixedCents:product.finalCents-supplierCents,fixedBasis:"unit"}}});
      const selectedTargetRegion=product.serviceTargetRegion??(product.id==="shuomi-us-company"?"US":product.id.startsWith("shuomi-cn-")?"CN":"ANY");
      if(product.materialForm&&!validMaterialAnswers(product.materialForm,materialDraft,true))throw Error("请核对必填办理资料及格式");
      const customerRegistrationRegion=accountDispatchRegion(organizationId,memberId);
      // Account location is an unverified dispatch hint; missing location does not block the order.
      if(!product.materialForm&&!validMaterialAnswers(legacyForm,{"mf-legacy-details":draft.details.trim(),"mf-legacy-name":draft.contactName.trim(),"mf-legacy-contact":draft.contactWay.trim()},true))throw Error("请核对办理资料");
      const status:ServiceRecord["status"]="待支付";
      const row:ServiceRecord={id,service:product.name,serviceId:product.id,serviceSnapshot:{name:product.name,description:product.description,category:product.category,points:product.points,scope:product.scope,display:product.display},status,createdAt:now.toISOString(),progress:stageLabel(status),updated:now.toLocaleString("sv-SE").slice(0,16),action:"去支付",next:"等待模拟支付；付款后生成采购待办。",customerMaterials:{form:product.materialForm??legacyForm,answers:product.materialForm?materialDraft:{"mf-legacy-details":draft.details.trim(),"mf-legacy-name":draft.contactName.trim(),"mf-legacy-contact":draft.contactWay.trim()},status:"待填写" as const},region:undefined,serviceRegionCode:product.regionCode??"ANY",serviceTargetRegion:selectedTargetRegion,customerRegistrationRegion:customerRegistrationRegion||undefined,dispatchPriority:product.dispatchPriority??"customer",dispatchWaitMinutes:product.dispatchWaitMinutes??30,dispatchExpand:product.dispatchExpand??true,commerce:{id,price,paid:false,fulfillment:"pending",eligibleAt:null,openDispute:false,refunds:[]}};
      writeEcoRows(organizationId,memberId,[row,...readScopedEcoOrders(organizationId,memberId)]);return row;
     });
     setEditingUnpaid(false);setCancelConfirm(false);setMaterialDraft({});setRequestDraft({region:"",details:"",contactName:"",contactWay:""});setPaymentMethod("alipay");setDialog({kind:"record",record});go("/mine");
    }catch(e){setCommerceError(e instanceof Error?e.message:"保存失败")}finally{creatingOrder.current=false;setCommerceBusy(false)}
  };
  const editUnpaidMaterials=async(record:ServiceRecord,answers:MaterialAnswers)=>{
   if(commerceBusy)return;setCommerceBusy(true);setCommerceError("");
   try{const row=await ecoLocked(organizationId,memberId,()=>{const rows=readScopedEcoOrders(organizationId,memberId),fresh=rows.find(r=>r.id===record.id),m=fresh&&unpaidMaterials(fresh);if(!fresh||!m||fresh.status!=="待支付"||fresh.commerce?.paid||fresh.procurement||readDemoPurchases(organizationId).some(p=>p.id==="ECO-WALLET-"+fresh.id)||JSON.stringify(m)!==JSON.stringify(unpaidMaterials(record))||!validMaterialAnswers(m.form,answers))throw Error("资料无效或订单状态已变化");const next:ServiceRecord={...fresh,customerMaterials:{...m,answers},customerRegistrationRegion:m.form.fields.some(f=>f.type==="registration")?registrationFromMaterials(m.form,answers):fresh.customerRegistrationRegion,customerRegionVerification:m.form.fields.some(f=>f.type==="registration")?undefined:fresh.customerRegionVerification,updated:new Date().toLocaleString("sv-SE").slice(0,16)};writeEcoRows(organizationId,memberId,rows.map(r=>r.id===fresh.id?next:r));return next});setDialog({kind:"record",record:row});setEditingUnpaid(false);setCommerceError("资料已保存，可继续支付")}catch(e){setCommerceError(e instanceof Error?e.message:"保存失败")}finally{setCommerceBusy(false)}
  };
  const saveCustomerMaterials=async(record:ServiceRecord,answers:MaterialAnswers,submit:boolean)=>{
   if(commerceBusy)return;setCommerceBusy(true);setCommerceError("");try{const row=await navigator.locks.request(aftercareKey+":write",()=>ecoLocked(organizationId,memberId,()=>{const rows=readScopedEcoOrders(organizationId,memberId),fresh=rows.find(r=>r.id===record.id),m=fresh?.customerMaterials;if(!fresh||!m||!validDemoPayment(fresh)||fresh.procurement?.assignee&&fresh.procurement.supplement?.status!=="待客户补充"||!["待填写","待补充"].includes(m.status)||ecologyProcurementHold(organizationId,memberId,fresh.id,!!fresh.procurement?.assignee))throw Error("订单资料状态已变化或售后处理中");if(JSON.stringify(m)!==JSON.stringify(record.customerMaterials)||!validMaterialAnswers(m.form,answers,submit)||m.status==="待补充"&&(m.correctionFieldIds??m.correctionFields)?.length&&m.form.fields.some(f=>!(m.correctionFieldIds??m.correctionFields)!.includes(f.id)&&JSON.stringify(answers[f.id])!==JSON.stringify(m.answers[f.id])))throw Error("请核对必填字段、格式或资料版本");const now=new Date().toISOString(),region=m.form.fields.some(f=>f.type==="registration")?registrationFromMaterials(m.form,answers):fresh.customerRegistrationRegion;const next:ServiceRecord={...fresh,customerMaterials:{...m,answers,status:submit?"待审核":m.status,...(submit?{submittedAt:now,reviewedAt:undefined,note:undefined,correctionFieldIds:undefined,correctionFields:undefined,history:[...(m.history??[]),{at:now,status:"待审核" as const,answers}]}:{})},...(fresh.procurement?.supplement&&submit?{procurement:{...fresh.procurement,supplement:{...fresh.procurement.supplement,status:"待复审" as const}}}:{}),customerRegistrationRegion:region,customerRegionVerification:m.form.fields.some(f=>f.type==="registration")?undefined:fresh.customerRegionVerification,progress:submit?"办理资料待硕米审核":"待填写办理资料",action:submit?"查看进度":"填写资料",next:submit?(fresh.procurement?.assignee?"等待硕米复审，审核通过后恢复原服务商办理。":"硕米审核通过后安排承接服务商。"):"请完善资料并提交审核。",updated:new Date().toLocaleString("sv-SE").slice(0,16)};writeEcoRows(organizationId,memberId,rows.map(r=>r.id===fresh.id?next:r));return next}));setDialog({kind:"record",record:row})}catch(e){setCommerceError(e instanceof Error?e.message:"资料保存失败")}finally{setCommerceBusy(false)}
  };
  const advanceRecord=async(record:ServiceRecord)=>{
    if(record.status==="已完成"||record.status==="已取消"||record.commerce||commerceBusy)return;
    setCommerceBusy(true);setCommerceError("");
    try{const updated=await ecoLocked(organizationId,memberId,()=>{
     const rows=readScopedEcoOrders(organizationId,memberId),fresh=rows.find(r=>r.id===record.id);
     if(!fresh||fresh.commerce||fresh.status!==record.status||fresh.status==="已完成"||fresh.status==="已取消"||fresh.status==="待支付")throw Error("需求状态已变化，请刷新");
     const next=stages[stages.indexOf(fresh.status)+1];
     const row={...fresh,status:next,progress:stageLabel(next),updated:new Date().toLocaleString("sv-SE").slice(0,16),next:next==="已完成"?"演示服务已完成，可查看过程记录。":"进入下一阶段，可继续模拟办理进度。"};
     writeEcoRows(organizationId,memberId,rows.map(r=>r.id===row.id?row:r));return row;
    });setDialog({kind:"record",record:updated})}catch(e){setCommerceError(e instanceof Error?e.message:"处理失败")}finally{setCommerceBusy(false)}
  };
  const buyerAction=async(record:ServiceRecord,action:"pay"|"accept"|"cancel"|"reject")=>{
   if(commerceBusy)return;setCommerceBusy(true);setCommerceError("");
   try{const updated=await changeBuyerCommercialOrder(organizationId,memberId,record.id,action,activePaymentMethod,rejectReason);setRejectOpen(false);setRejectReason("");setDialog({kind:"record",record:updated})}
   catch(e){setCommerceError(e instanceof Error?e.message:"处理失败")}finally{setCommerceBusy(false)}
  };
  const go = (route: string) => navigate("/workbench/services" + route + "?preview=1");
  const reset = () => {
    setCategory("全部服务"); setStatus("全部服务");
    setDraftSearch(""); setSearch(""); setServiceType("全部类型"); setOrder("更新时间");
  };
  const filteredServices = useMemo(() => marketServices.filter(s =>
    (category === "全部服务" || category === (s.categoryId??s.category)) &&
    [s.name, s.description, s.category, ...s.points].join(" ").toLowerCase().includes(search.trim().toLowerCase())), [category, search, marketServices]);
  const filteredRecords = useMemo(() => allRecords.filter(r =>
    (status === "全部服务" || buyerStatus(r,organizationId,memberId) === status) &&
    (serviceType === "全部类型" || r.service === serviceType) &&
    [r.service, r.id, r.progress, r.status].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => order === "最早更新" ? a.updated.localeCompare(b.updated) : b.updated.localeCompare(a.updated)), [allRecords,status, serviceType, order, search]);

  function Header({ section, title, description }: { section: string; title: string; description: string }) {
    return <header className={styles.head}><small>生态服务 / {section}</small><h1>{title}</h1><p>{description}</p></header>;
  }
  return <main className={styles.page} data-eco-page={isHome ? "home" : isMarket ? "market" : isMine ? "mine" : "join"}>
    {isHome && <>
      <Header section="总览" title="连接专业服务资源，补齐跨境经营关键环节" description="连接企业设立、品牌保护和店铺运营等专业服务资源，支持需求对接、交付跟进与统一管理。" />
      <section className={styles.homeCards} aria-label="生态服务入口">
        {[
          ["服务市场", "提供硕米统一定价的企业设立与品牌保护服务，可查看服务范围、办理周期及费用说明。", "专业服务", "浏览服务市场", "/market", "#62a9ff"],
          ["我的服务", "集中管理已提交和正在交付的服务需求，及时查看确认进度、交付节点及售后状态。", "需求管理", "查看我的服务", "/mine", "#4fd1bd"],
          ["申请加入", "面向具备专业能力的机构与服务团队，了解入驻条件，申请服务供货资格。", "生态合作", "了解入驻要求", "/join", "#ad8aff"],
        ].map(([title, body, tag, button, route, color]) => <article key={title} className={styles.homeCard} style={{ "--accent": color } as CSSProperties}>
          <div className={styles.cardHead}><h2>{title}</h2><span>{tag}</span></div><p>{body}</p><button type="button" onClick={() => go(route)}>{button}</button>
        </article>)}
      </section>
      <section className={styles.howto}><header><h2>如何获取服务</h2><p>按需选择服务，确认方案后提交需求，并持续跟进服务交付</p></header>
        <div className={styles.howtoGrid}>{[
          ["01", "查找服务", "按企业设立、品牌保护与店铺运营等业务场景筛选适合的服务，核对服务内容与适用地区。"],
          ["02", "了解方案", "了解服务范围、办理周期与费用，对关键交付条件进行确认，避免后续理解偏差。"],
          ["03", "提交需求", "填写业务目标、地区及具体要求，确认联系方式和需求范围，由硕米进一步确认方案。"],
          ["04", "跟进交付", "在「我的服务」查看办理阶段，跟进交付成果及待确认事项，必要时联系硕米。"],
        ].map(([n, name, desc], i) => <article data-step={i} key={n}><b>{n}</b><h3>{name}</h3><p>{desc}</p></article>)}</div>
      </section>
      <section className={styles.homeNotes}>
        <article><small>服务管理</small><h3>在哪里查看进度</h3><p>进入「我的服务」后，可按服务状态跟进确认事项、办理节点及交付结果，必要时与硕米核对。</p></article>
        <article><small>费用与资质</small><h3>服务信息如何确认</h3><p>申请前重点核对服务范围、报价与办理周期，并确认机构资质、资料要求和交付方式。</p></article>
      </section>
    </>}

    {isMarket && <>
      <Header section="服务市场" title="服务市场" description="硕米统一定价、统一服务，提供企业注册与品牌保护服务。" />
      <div className={styles.marketControls}>
        <div className={styles.segmentRow}><div><strong>服务分类</strong><small>按业务类型筛选专业服务</small></div>
          <div className={styles.segments}>{[{id:"全部服务",name:"全部服务"},...marketCategories].map(c=>[c.id,c.name+" "+marketServices.filter(s=>c.id==="全部服务"||(s.categoryId??s.category)===c.id).length]).map(([value,label])=><button type="button" key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{label}</button>)}</div>
        </div>
        <form className={styles.filterBar} onSubmit={e=>{e.preventDefault();setSearch(draftSearch);}}>
          <label className={styles.searchBox}><Search size={16} aria-hidden="true" /><input aria-label="搜索服务名称或关键词" placeholder="搜索服务名称或关键词" value={draftSearch} onChange={e=>setDraftSearch(e.target.value)}/></label>
          <button type="button" onClick={reset}>重置</button><button type="submit" className={styles.primary}>确认</button>
        </form>
      </div>
      {filteredServices.length ? <section className={styles.serviceGrid} aria-label="服务列表">
        {filteredServices.map(s=><EcologyServiceCard key={s.id} service={s} onDetails={()=>{setCommerceError("");setDialog({kind:"service",service:s})}}/>)}
      </section> : <p className={styles.empty}>没有找到匹配的服务，请调整分类或搜索条件。</p>}
      <section className={styles.marketNotes}>
        <article><h2>服务流程</h2><div><span>了解方案</span><span>确认需求</span><span>服务交付</span></div><p>办理与交付进展，可在「我的服务」中查看。</p></article>
        <article><h2>服务说明</h2><div><span>服务范围</span><span>费用标准</span><span>办理周期</span></div><p>硕米统一定价、承接需求与交付；具体办理条件及费用范围由硕米确认。</p></article>
      </section>
    </>}

    {isMine && <>
      <Header section="我的服务" title="我的服务" description="统一查看已提交和正在交付的服务，跟进确认、交付与售后进度。" />
      <section className={styles.segmentRow}><div><strong>服务状态</strong><small>按当前状态快速查看需要跟进的服务</small></div>
        <div className={styles.segments}>{[["全部服务","全部服务"],["待支付","待支付"],["审核中","审核中"],["待补充资料","待补充资料"],["服务中","服务中"],["待验收","待验收"],["已完成","已完成"],...["已取消","售后处理中","退款处理中","已退款","待核验"].filter(v=>allRecords.some(r=>buyerStatus(r,organizationId,memberId)===v)).map(v=>[v,v])].map(([val,label])=><button type="button" key={val} aria-pressed={status===val} onClick={()=>setStatus(val)}>{label} {val==="全部服务"?allRecords.length:allRecords.filter(r=>buyerStatus(r,organizationId,memberId)===val).length}</button>)}</div>
      </section>
      <form className={styles.filterBar} onSubmit={e=>{e.preventDefault();setSearch(draftSearch);}}>
        <label className={styles.searchBox}><Search size={16} aria-hidden="true"/><input aria-label="搜索服务名称或服务编号" placeholder="搜索服务名称或服务编号" value={draftSearch} onChange={e=>setDraftSearch(e.target.value)}/></label>
        <select aria-label="服务类型" value={serviceType} onChange={e=>setServiceType(e.target.value)}>{["全部类型",...new Set([...marketServices.map(s=>s.name),...allRecords.map(r=>r.service)])].map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="更新时间" value={order} onChange={e=>setOrder(e.target.value)}><option>更新时间</option><option>最近更新</option><option>最早更新</option></select>
        <button type="button" onClick={reset}>重置</button><button type="submit" className={styles.primary}>确定</button>
      </form>
      <section className={styles.recordsPanel} aria-label="服务记录">
        {extraRecords.some(r=>["待补充资料","待验收"].includes(buyerStatus(r,organizationId,memberId))&&r.procurement?.acceptanceReview?.status!=="待硕米审核")&&<div className={styles.requestIntro} aria-label="客户服务待办"><strong>待我处理</strong>{extraRecords.filter(r=>["待补充资料","待验收"].includes(buyerStatus(r,organizationId,memberId))&&r.procurement?.acceptanceReview?.status!=="待硕米审核").slice(0,5).map(r=><p key={r.id}><button type="button" onClick={()=>{setCommerceError("");setEditingUnpaid(false);setCancelConfirm(false);setRejectOpen(false);setRejectReason("");setDialog({kind:"record",record:r})}}>{r.service} · {buyerStatus(r,organizationId,memberId)==="待补充资料"?"补充资料":"验收成果"} · {r.id}</button></p>)}</div>}
        <header><h2>服务记录</h2><div className={styles.recordOptions}><small>共 {filteredRecords.length} 项 · 本地演示</small>{expansionScoped(organizationId,memberId)&&<><button type="button" disabled={commerceBusy} onClick={()=>{setShowExamples(true);void seedScenarios()}}>生成联动验收案例</button>{extraRecords.some(r=>r.id.startsWith("DEMO-ECO-REVIEW-"))&&<button type="button" disabled={commerceBusy} onClick={()=>setResetScenarioConfirm(v=>!v)}>重置验收案例</button>}</>}<label><input type="checkbox" checked={showExamples} onChange={e=>setShowExamples(e.target.checked)}/> 显示预置案例</label></div></header>{resetScenarioConfirm&&<p>仅清除无资金及售后关联的验收案例，不影响普通订单。<button type="button" disabled={commerceBusy} onClick={()=>void resetScenarios()}>确认重置</button><button type="button" onClick={()=>setResetScenarioConfirm(false)}>取消重置</button></p>}{scenarioMessage&&<p role="status">{scenarioMessage}</p>}
        <div className={styles.tableScroll}><div className={styles.records}>
          <div className={styles.tableHeader}><span>服务名称</span><span>服务状态</span><span>当前进度</span><span>更新时间</span><span>操作</span></div>
          {filteredRecords.map(r=><div className={styles.recordRow} key={r.id}>
            <div><strong>{r.service}</strong><small>{r.id}</small></div>
            <div><span className={styles.status} data-status={buyerStatus(r,organizationId,memberId)}>{buyerStatus(r,organizationId,memberId)}</span></div>
            <div>{r.progress}</div><time dateTime={r.updated.replace(" ","T")}>{r.updated}</time>
            <button type="button" onClick={()=>{setCommerceError("");setEditingUnpaid(false);setCancelConfirm(false);setRejectOpen(false);setRejectReason("");setPaymentMethod("alipay");setDialog({kind:"record",record:r})}}>{buyerActionLabel(r,organizationId,memberId)}</button>
          </div>)}
          {!filteredRecords.length&&<p className={styles.empty}>没有符合筛选条件的服务记录。</p>}
        </div></div>
      </section>
    </>}

    {isJoin && <>
      <Header section="申请加入" title="申请加入" description="面向专业服务机构与团队开放入驻，成为硕米认证生态服务商。" />
      <section className={styles.joinHero}><div><small>生态合作</small><h2>成为硕米认证服务商</h2><p>提供机构资质、服务范围与案例信息，经审核后可申请上架生态服务。</p></div>
        <aside><span>审核周期</span><strong>预计 3–7 个工作日</strong><small>以资料完整性及实际审核情况为准</small></aside>
      </section>
      <section className={styles.joinGrid}>
        <article className={styles.joinFlow}><h2>入驻流程</h2>
          {[
            ["01","提交机构资料","填写主体资料、服务领域与主要覆盖区域","资料准备"],
            ["02","资质与案例审核","统一审核主体真实性、行业资质及服务能力","资质审核"],
            ["03","签署合作协议","确认服务规范、交付标准与平台合作规则","合作确认"],
            ["04","申请承接服务","入驻后从硕米标准服务目录申请承接资格","资格确认"],
          ].map(([n,title,detail,state],i)=><div className={styles.joinStep} key={n} data-step={i}><b>{n}</b><span><strong>{title}</strong><small>{detail}</small></span><em>{state}</em></div>)}
        </article>
        <aside className={styles.joinAside}><h2>申请入口</h2>
          <div className={styles.joinInfo}><strong>入驻要求</strong><p>主体资质、服务能力与交付条件</p></div>
          <div className={styles.joinInfo}><strong>申请资料</strong><p>机构信息、资质证明及服务案例</p></div>
          {joinRecord&&<div className={styles.joinInfo}><strong>{joinRecord.status}</strong><p>申请编号：{joinRecord.id}</p>{joinRecord.reviewNote&&<p>{joinRecord.reviewNote}</p>}</div>}
          <button type="button" className={styles.primary} onClick={()=>{if(joinRecord?.status==="已入驻"&&readApprovedEcologyProvider(organizationId,memberId)){navigate("/workbench/my-supply/ecology?preview=1");return}if(joinRecord){setJoinDraft(joinRecord);setSubjectType(joinRecord.subjectType??"企业");setDocuments(joinRecord.documents??[]);}setDialog({kind:"join",tab:!joinRecord||joinRecord.status==="待补充资料"?"requirements":"preview"})}}>{joinRecord?joinActions[joinRecord.status]:"提交入驻申请"}</button>
          <section className={styles.joinNotice}><strong>合作说明</strong><p>入驻后可申请承接硕米标准服务。服务目录与销售价格由硕米统一管理，服务商负责履约，客户沟通由硕米中转。</p></section>
        </aside>
      </section>
    </>}

    {dialog?.kind==="service" && <AccessibleDialog key={"service:"+dialog.service.id} title={dialog.service.name+" · 服务详情"} onClose={()=>setDialog(null)}>
      <EcologyServiceDetail service={dialog.service}/>
      <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>关闭</button><button type="button" className={styles.primary} disabled={!services.some(s=>s.id===dialog.service.id)&&dialog.service.finalCents===undefined} onClick={()=>{setMaterialDraft({});setCommerceError("");setPaymentMethod("alipay");setDialog({kind:"request",service:dialog.service})}}>填写资料</button></footer>
    </AccessibleDialog>}
    {dialog?.kind==="request" && <AccessibleDialog key={"request:"+dialog.service.id} title="填写办理资料" onClose={()=>setDialog(null)}>
      <div className={styles.requestIntro}><strong>{dialog.service.name}</strong><p>填写业务需求，创建服务申请并在「我的服务」追踪办理进度。</p></div>
      {dialog.service.finalCents!==undefined&&<div className={styles.requestIntro}><strong>硕米服务价：¥{(dialog.service.finalCents/100).toFixed(2)}</strong><p>确认需求后进入统一模拟收银台，不发生真实付款。</p></div>}
      {commerceError&&<p role="alert">{commerceError}</p>}
      <form className={styles.ecoForm} onSubmit={e=>{e.preventDefault();void createRequest()}}>
        {dialog.service.materialForm?<><MaterialFields form={dialog.service.materialForm} answers={materialDraft} onChange={setMaterialDraft}/><p className={styles.demoHint}>请仅填写虚构演示资料；付款成功后由硕米审核。</p></>:<>
        <label>需求说明 *<textarea required rows={4} value={requestDraft.details} onChange={e=>setRequestDraft(p=>({...p,details:e.target.value}))} placeholder="说明业务目标、当前情况及希望交付的成果"/></label>
        <div className={styles.ecoFormRow}><label>联系人 *<input required value={requestDraft.contactName} onChange={e=>setRequestDraft(p=>({...p,contactName:e.target.value}))} placeholder="联系人姓名"/></label><label>联系方式 *<input required value={requestDraft.contactWay} onChange={e=>setRequestDraft(p=>({...p,contactWay:e.target.value}))} placeholder="仅供硕米联系，不向供应商公开"/></label></div></>}
        <p className={styles.demoHint}>演示申请保存在当前浏览器，不会向实际服务商发送信息或产生费用。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog({kind:"service",service:dialog.service})}>返回详情</button><button type="submit" className={styles.primary} disabled={commerceBusy}>订单支付</button></footer>
      </form>
    </AccessibleDialog>}
    {dialog?.kind==="record" && <AccessibleDialog key={"record:"+dialog.record.id} title={dialog.record.status==="待支付"?"订单支付":"服务办理进度"} side={dialog.record.status!=="待支付"} onClose={()=>setDialog(null)}>
      <div className={styles.drawerSummary}><small>{dialog.record.id}</small><h3>{dialog.record.service}</h3><span className={styles.status} data-status={buyerStatus(dialog.record,organizationId,memberId)}>{buyerStatus(dialog.record,organizationId,memberId)}</span><p>{dialog.record.progress}</p></div>
      <h3>办理阶段</h3>
      <div className={styles.progressSteps}>{["需求提交","需求确认","服务办理","交付验收"].map((step,i)=>{
        const current=dialog.record.status==="待支付"||dialog.record.status==="已取消"?0:buyerStatus(dialog.record,organizationId,memberId)==="审核中"||buyerStatus(dialog.record,organizationId,memberId)==="待补充资料"?1:dialog.record.status==="服务中"?2:dialog.record.status==="待验收"?3:4;
        return <div key={step} data-complete={i<current} data-active={i===Math.min(current-1,3)}><b>{i+1}</b><span><strong>{step}</strong><small>{i<current?"示例阶段":"待开始"}</small></span></div>;
      })}</div>
      <h3>当前事项</h3><p>{dialog.record.next}</p>{dialog.record.procurement&&ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee)&&<p role="status">{ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee)}</p>}{dialog.record.procurement?.workflowVersion===1&&<div className={styles.requestIntro}><strong>办理资料状态</strong><p>{dialog.record.procurement.materials?"硕米已核验演示办理资料":"等待硕米核验演示办理资料"}</p>{["待验收","已完成"].includes(dialog.record.status)&&dialog.record.procurement.deliveries?.at(-1)?.status==="已通过"&&<><strong>硕米已审核交付的成果（演示）</strong><p>{dialog.record.procurement.deliveries.at(-1)?.summary}</p></>}</div>}
      {dialog.record.status==="待支付"&&!walletReceipt&&unpaidMaterials(dialog.record)&&<><button type="button" onClick={()=>setEditingUnpaid(v=>!v)}>{editingUnpaid?"收起资料修改":"修改办理资料"}</button>{editingUnpaid&&<CustomerMaterialForm key={"unpaid:"+dialog.record.id} materials={unpaidMaterials(dialog.record)!} busy={commerceBusy} prepayment onSave={(answers)=>void editUnpaidMaterials(dialog.record,answers)}/>}</>}
      {dialog.record.customerMaterials&&validDemoPayment(dialog.record)&&<CustomerMaterialForm key={"materials:"+dialog.record.id} materials={dialog.record.customerMaterials} busy={commerceBusy} onSave={(answers,submit)=>void saveCustomerMaterials(dialog.record,answers,submit)}/>}
      {dialog.record.status==="待支付"&&!dialog.record.customerMaterials&&!catalogService(dialog.record.serviceId)&&<p className={styles.demoHint}>历史服务订单保留原成交和办理流程；如需变更原办理范围，请联系硕米核验。</p>}
      {dialog.record.customerMaterials&&!editingUnpaid&&<div className={styles.requestIntro}><strong>已填写的办理资料</strong><dl>{dialog.record.customerMaterials.form.fields.map(f=><div key={f.id}><dt>{f.label}</dt><dd>{typeof dialog.record.customerMaterials!.answers[f.id]==="string"?String(dialog.record.customerMaterials!.answers[f.id]||"—"):Array.isArray(dialog.record.customerMaterials!.answers[f.id])?(dialog.record.customerMaterials!.answers[f.id] as unknown[]).map(v=>typeof v==="string"?v:"已填写分组资料").join("、")||"—":"—"}</dd></div>)}</dl></div>}
      {dialog.record.detail&&!dialog.record.customerMaterials?<div className={styles.requestIntro}><strong>申请信息</strong><p>{dialog.record.region?dialog.record.region+" · ":""}{dialog.record.detail}</p><small>{dialog.record.contact}</small></div>:null}
      {dialog.record.commerce&&<div className={styles.requestIntro}><strong>成交价：¥{(dialog.record.commerce.price.customerCents/100).toFixed(2)}</strong><p>{dialog.record.status==="已取消"?"订单已取消，未付款":validDemoPayment(dialog.record)?"模拟支付成功 · "+dialog.record.commerce.payment?.id:"待模拟支付"}</p></div>}
      {commerceError&&<p role="alert">{commerceError}</p>}
      {dialog.record.status==="待支付"&&dialog.record.commerce&&<section className={styles.cashier} aria-label="支付方式"><h3>选择支付方式</h3><div className={styles.drawerTabs}><button type="button" aria-pressed={activePaymentMethod!=="wallet"} disabled={!!walletReceipt} onClick={()=>setPaymentMethod("alipay")}>扫码支付</button>{organizationId==="SM-ENT-000001"&&memberId==="admin"&&(!dialog.record.id.startsWith("DEMO-ECO-REVIEW-")||dialog.record.id==="DEMO-ECO-REVIEW-wallet-low")&&!!catalogService(dialog.record.serviceId)&&<button type="button" aria-pressed={activePaymentMethod==="wallet"} onClick={()=>setPaymentMethod("wallet")}>钱包支付</button>}</div>{activePaymentMethod==="wallet"?<div className={styles.requestIntro}><strong>钱包可用余额：¥{dialog.record.id==="DEMO-ECO-REVIEW-wallet-low"?"0.00（验收模拟）":wallet.recordedBalance.toFixed(2)}</strong><p>{dialog.record.id==="DEMO-ECO-REVIEW-wallet-low"?"验收专用余额不足，请切换扫码支付；不会扣减普通钱包。":walletReceipt?"已有钱包扣款凭证，确认后恢复原交易，不会重复扣款。":wallet.ok&&wallet.recordedBalance*100>=dialog.record.commerce.price.customerCents?"支付后余额：¥"+(wallet.recordedBalance-dialog.record.commerce.price.customerCents/100).toFixed(2):"钱包余额不足或账本异常，请选择扫码支付。"}</p></div>:<div className={styles.requestIntro}><div className={styles.drawerTabs}><button type="button" aria-pressed={activePaymentMethod==="alipay"} onClick={()=>setPaymentMethod("alipay")}>支付宝</button><button type="button" aria-pressed={activePaymentMethod==="wechat"} onClick={()=>setPaymentMethod("wechat")}>微信支付</button></div><p>扫码支付模拟：当前未接入商户支付接口，不提供可付款二维码。</p></div>}</section>}
      {dialog.record.status==="待支付"&&!walletReceipt&&<><button type="button" disabled={commerceBusy} onClick={()=>setCancelConfirm(v=>!v)}>取消订单</button>{cancelConfirm&&<div className={styles.requestIntro}><p>确认取消未付款订单？已保存资料保留为历史，不会产生采购单。</p><button type="button" disabled={commerceBusy} onClick={()=>{setCancelConfirm(false);void buyerAction(dialog.record,"cancel")}}>确认取消订单</button></div>}</>}
      {dialog.record.procurement?.acceptanceReview&&<section className={styles.requestIntro}><strong>验收整改记录</strong><p>{dialog.record.procurement.acceptanceReview.status} · {dialog.record.procurement.acceptanceReview.reason}</p>{dialog.record.procurement.acceptanceReview.reviewNote&&<p>硕米审核意见：{dialog.record.procurement.acceptanceReview.reviewNote}</p>}</section>}{dialog.record.status==="待验收"&&dialog.record.procurement?.deliveries?.at(-1)?.status==="已通过"&&dialog.record.procurement.acceptanceReview?.status!=="待硕米审核"&&!ecologyProcurementHold(organizationId,memberId,dialog.record.id,true)&&<><button type="button" disabled={commerceBusy} onClick={()=>setRejectOpen(v=>!v)}>退回整改</button>{rejectOpen&&<div className={styles.requestIntro}><label>整改原因<textarea maxLength={500} value={rejectReason} onChange={e=>setRejectReason(e.target.value)}/></label><button type="button" disabled={commerceBusy||!rejectReason.trim()} onClick={()=>void buyerAction(dialog.record,"reject")}>提交整改要求</button></div>}</>}
      {validDemoPayment(dialog.record)&&<DemoAftercarePanel key={"aftercare:"+dialog.record.id} organizationId={organizationId} memberId={memberId} source={{kind:"ecology",id:dialog.record.id}} actor="buyer"/>}<p className={styles.demoHint}>本地模拟流程，不代表真实服务商已受理或实际完成交付。</p>
      <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>关闭</button>{dialog.record.commerce?dialog.record.status==="待支付"?<button type="button" className={styles.primary} disabled={commerceBusy||editingUnpaid||(activePaymentMethod==="wallet"&&(dialog.record.id==="DEMO-ECO-REVIEW-wallet-low"||!wallet.ok||!walletReceipt&&Math.round(wallet.recordedBalance*100)<dialog.record.commerce.price.customerCents))} onClick={()=>void buyerAction(dialog.record,"pay")}>{activePaymentMethod==="wallet"?"确认钱包模拟支付":"模拟支付成功"}</button>:dialog.record.status==="待验收"?<button type="button" className={styles.primary} disabled={commerceBusy||dialog.record.procurement?.acceptanceReview?.status==="待硕米审核"||!!(dialog.record.procurement&&ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee))} onClick={()=>void buyerAction(dialog.record,"accept")}>确认验收（演示）</button>:null:dialog.record.id.startsWith("DEMO-")&&dialog.record.status!=="已完成"?<button type="button" className={styles.primary} disabled={commerceBusy} onClick={()=>void advanceRecord(dialog.record)}>模拟推进至下一阶段</button>:null}</footer>
    </AccessibleDialog>}
    {dialog?.kind==="join" && <AccessibleDialog key={"join:"+dialog.tab} title="申请加入 · 入驻资料" onClose={()=>setDialog(null)}>
      <div className={styles.drawerTabs}><button type="button" aria-pressed={dialog.tab==="requirements"} onClick={()=>setDialog({kind:"join",tab:"requirements"})}>申请资料</button><button type="button" aria-pressed={dialog.tab==="preview"} onClick={()=>setDialog({kind:"join",tab:"preview"})}>后续流程</button></div>
      {dialog.tab==="requirements"?<form className={styles.ecoForm} onSubmit={async e=>{e.preventDefault();if(joinRecord&&joinRecord.status!=="待补充资料")return;try{const review=await submitDemoReview("providerReview",organizationId,memberId,undefined,undefined,{company:joinDraft.company.slice(0,200),contact:joinDraft.contact.slice(0,200),category:joinDraft.category.slice(0,80),region:joinDraft.region.slice(0,200),description:joinDraft.description.slice(0,2000),subjectType,documents:documents.slice(0,30).map(name=>name.slice(0,240))});const next:JoinRecord={...joinDraft,id:joinRecord?.id??"JOIN-"+Date.now(),bridgeReviewId:review?.id,status:"待审核",subjectType,documents,subjectVerified:false};localStorage.setItem(joinKey,JSON.stringify(next));saveJoin(next);setJoinError("");setDialog({kind:"join",tab:"preview"})}catch{setJoinError("保存演示申请失败，请检查浏览器存储权限。")}}}>
        <div className={styles.requestIntro}><strong>主体信息</strong><p>无需提前完成主体认证，平台将在入驻时统一审核主体资料。</p></div>
        <label>主体类型<select value={subjectType} onChange={e=>setSubjectType(e.target.value)}><option>企业</option><option>个体工商户</option><option>个人</option></select></label>
        <label>机构名称 *<input required value={joinDraft.company} onChange={e=>setJoinDraft(p=>({...p,company:e.target.value}))} placeholder="请输入机构或团队名称"/></label>
        <div className={styles.ecoFormRow}><label>联系人及联系方式 *<input required value={joinDraft.contact} onChange={e=>setJoinDraft(p=>({...p,contact:e.target.value}))} placeholder="姓名 / 手机或邮箱"/></label><label>服务领域 *<select value={joinDraft.category} onChange={e=>setJoinDraft(p=>({...p,category:e.target.value}))}><option>企业服务</option><option>店铺服务</option></select></label></div>
        <label>覆盖地区 *<input required value={joinDraft.region} onChange={e=>setJoinDraft(p=>({...p,region:e.target.value}))} placeholder="主要服务国家和地区"/></label>
        <label>资质与服务能力说明 *<textarea required rows={4} value={joinDraft.description} onChange={e=>setJoinDraft(p=>({...p,description:e.target.value}))} placeholder="介绍机构资质、团队经验、服务案例及交付方式"/></label>
        <label>主体资质及代表案例<input type="file" multiple accept="image/*,.pdf" onChange={e=>setDocuments(p=>[...new Set([...p,...Array.from(e.target.files??[]).map(f=>f.name)])])}/></label>
        {documents.length>0&&<div className={styles.requestIntro}>{documents.map(name=><div key={name}>{name} <button type="button" onClick={()=>setDocuments(p=>p.filter(x=>x!==name))}>移除</button></div>)}</div>}
        <p>演示附件仅保存文件名称；正式审核需核验原件。</p>
        <p className={styles.demoHint}>演示入驻申请保存在当前浏览器，可以继续模拟审核流程。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="submit" className={styles.primary} disabled={!!joinRecord&&joinRecord.status!=="待补充资料"}>提交入驻申请</button></footer>
      </form>:<>
        {joinRecord?<div className={styles.requestIntro}><strong>{joinRecord.company}</strong><p>申请编号：{joinRecord.id}</p><span className={styles.status}>{joinRecord.status}</span><p>{joinRecord.description}</p></div>:<p>填写并提交入驻申请后，可以在这里查看审核流程。</p>}
        <div className={styles.progressSteps}>{["申请提交","资质审核","确认合作","开通身份"].map((x,i)=><div key={x}><b>{i+1}</b><span><strong>{x}</strong><small>{joinRecord?(i===0?"已提交":i===1?(joinRecord.subjectVerified?"审核通过":joinRecord.status):i===2?(joinRecord.agreementAt?"已签署": "待办理"):joinRecord.status==="已入驻"?"已开通":"待办理"):"待提交"}</small></span></div>)}</div>
        {joinError&&<p role="alert">{joinError}</p>}{joinRecord?.bridgeReviewId&&<p>后台审核编号：{joinRecord.bridgeReviewId}</p>}{joinRecord?.reviewNote&&<p role="status">{joinRecord.reviewNote}</p>}
        {joinRecord?.status==="审核通过"&&<div className={styles.requestIntro}><strong>生态服务商合作协议（演示）</strong><p>服务商须真实披露资质、价格及交付范围，保护客户信息，按约定完成交付及售后。</p><label><input type="checkbox" checked={agreement} onChange={e=>setAgreement(e.target.checked)}/> 我已阅读并同意合作规则</label></div>}
        
        <p className={styles.demoHint}>演示审核及协议不代表实际认证或真实签署；入驻身份不等于接单资格。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>{if(joinRecord){setJoinDraft(joinRecord);setSubjectType(joinRecord.subjectType??"企业");setDocuments(joinRecord.documents??[])}setDialog({kind:"join",tab:"requirements"})}}>返回申请资料</button>
          {joinRecord?.status==="待审核"&&<><button type="button" onClick={async()=>{const reason="请补充主体资质及代表案例。";if(joinRecord.bridgeReviewId&&!await simulateDemoReviewDecision("providerReview",organizationId,memberId,joinRecord.bridgeReviewId,"未通过",reason)){setJoinError("该审核已处理或无法保存，请刷新。");return}saveJoin({...joinRecord,status:"待补充资料",reviewNote:reason})}}>模拟退回补充</button><button type="button" className={styles.primary} onClick={async()=>{const reason="主体与服务能力模拟审核通过";if(joinRecord.bridgeReviewId&&!await simulateDemoReviewDecision("providerReview",organizationId,memberId,joinRecord.bridgeReviewId,"已通过",reason)){setJoinError("该审核已处理或无法保存，请刷新。");return}saveJoin({...joinRecord,status:"审核通过",subjectVerified:true,reviewNote:reason})}}>模拟审核通过</button></>}
          {joinRecord?.status==="待补充资料"&&<button type="button" className={styles.primary} onClick={()=>{setJoinDraft(joinRecord);setDialog({kind:"join",tab:"requirements"})}}>补充申请资料</button>}
          {joinRecord?.status==="审核通过"&&<button type="button" className={styles.primary} disabled={!agreement} onClick={()=>saveJoin({...joinRecord,status:"已入驻",agreementAt:new Date().toISOString()})}>确认签署协议</button>}
          {(joinRecord?.status==="已签署"||joinRecord?.status==="服务待审核")&&joinRecord.subjectVerified&&joinRecord.agreementAt&&<button type="button" className={styles.primary} onClick={()=>saveJoin({...joinRecord,status:"已入驻"})}>完成入驻</button>}
          {joinRecord?.status==="已入驻"&&<button type="button" className={styles.primary} onClick={()=>{setDialog(null);navigate("/workbench/my-supply/ecology?preview=1")}}>前往申请承接服务</button>}
          <button type="button" onClick={()=>setDialog(null)}>关闭</button>
        </footer>
      </>}
    </AccessibleDialog>}
  </main>;
}
