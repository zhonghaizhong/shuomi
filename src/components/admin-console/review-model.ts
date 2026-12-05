import {z} from "zod";
import type {AdminPermission} from "@/lib/server/admin-access-policy";
export const reviewSections=[
 {id:"supply",label:"供应链审核",permission:"admin.supply.review",endpoint:"/api/admin/reviews/supply"},
 {id:"ecology",label:"生态服务商审核",permission:"admin.ecology.review",endpoint:"/api/admin/reviews/ecology"},
 {id:"publication",label:"发布管理",permission:"admin.supply.publish",endpoint:"/api/admin/publications/supply"}
] as const satisfies readonly {id:string;label:string;permission:AdminPermission;endpoint:string}[];
export type ReviewMode=(typeof reviewSections)[number]["id"];
export const reviewID=z.string().uuid();
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const revision=z.string().regex(/^[1-9][0-9]{0,18}$/);
const common={id:reviewID,title:z.string(),revision,attachmentCount:count};
const supplyRow=z.object({...common,kind:z.enum(["official","selected","connection"]),state:z.enum(["DRAFT","SUBMITTED","EVALUATING","SUPPLEMENT_REQUIRED","APPROVED","REJECTED","PLAN_CONFIRMED","CLOSED"]),cooperationConfirmed:z.boolean(),createdAt:z.string()}).strict();
const ecologyRow=z.object({...common,state:z.enum(["SUBMITTED","APPROVED","REJECTED","ACTIVE"]),updatedAt:z.string()}).strict();
const supplyPage=z.object({mode:z.literal("read-only"),total:count,nextCursor:reviewID.nullable(),items:z.array(supplyRow).max(50)}).strict();
const ecologyPage=z.object({mode:z.literal("read-only"),page:z.number().int().positive(),total:z.string().regex(/^(0|[1-9][0-9]{0,18})$/),items:z.array(ecologyRow).max(100)}).strict();
export type ReviewRow=z.infer<typeof supplyRow>|z.infer<typeof ecologyRow>;
export type ReviewPage=z.infer<typeof supplyPage>|z.infer<typeof ecologyPage>;
export const historyPage=z.object({mode:z.literal("read-only"),recordId:reviewID,total:count,nextCursor:reviewID.nullable(),items:z.array(z.object({id:reviewID,recordId:reviewID,action:z.string(),state:z.string(),createdAt:z.string(),note:z.string(),actorId:z.string()}).strict()).max(50)}).strict();
export const confirmedReceipt=z.object({recordId:reviewID,revision,operationId:reviewID,replayed:z.boolean()}).strict();
export const receiptLookup=z.object({mode:z.literal("read-only"),receipt:z.object({status:z.literal("available"),value:confirmedReceipt.extend({releaseId:reviewID.nullable()})})}).strict();
export function parseReviewPage(mode:ReviewMode,value:unknown):ReviewPage|null{
 const p=(mode==="ecology"?ecologyPage:supplyPage).safeParse(value);
 return p.success?p.data:null;
}
export const stateLabel=(s:string)=>({DRAFT:"草稿",SUBMITTED:"待审核",EVALUATING:"评估中",SUPPLEMENT_REQUIRED:"待补充",APPROVED:"已通过",REJECTED:"已驳回",PLAN_CONFIRMED:"方案已确认",CLOSED:"已关闭",ACTIVE:"已启用"} as Record<string,string>)[s]??s;
export function canRequestSupplement(mode:ReviewMode,row:ReviewRow){
 return mode==="supply"&&"kind" in row&&row.kind==="selected"&&["SUBMITTED","EVALUATING"].includes(row.state)&&Number.isSafeInteger(Number(row.revision))&&Number(row.revision)>0;
}
export function supplementCommand(mode:ReviewMode,row:ReviewRow,note:string){
 const clean=note.trim();
 if(!canRequestSupplement(mode,row)||!clean||clean.length>2000)return null;
 return {action:"request_supplement" as const,id:row.id,expectedRevision:Number(row.revision),note:clean};
}
export function isMatchingReceipt(row:ReviewRow,value:unknown){
 const p=confirmedReceipt.safeParse(value);
 return p.success&&p.data.recordId===row.id&&BigInt(p.data.revision)>BigInt(row.revision)?p.data:null;
}
