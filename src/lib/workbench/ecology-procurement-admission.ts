/** Reference domain contract for fixed-price platform procurement.
 * NOT an authorization boundary, database, payment handler or production endpoint.
 * The owner service must derive actor/qualification from trusted identity and
 * atomically commit state + receipt with a version compare-and-swap. */
export type Procurement = Readonly<{
 id:string; serviceId:string; buyerOrg:string; customerCents:number; supplierCents:number;
 paid:boolean; held:boolean; version:number; status:"open"|"claimed"|"closed";
 assignment?:Readonly<{org:string;member:string;qualificationId:string}>;
 dispatch:Readonly<{mode:"pool"|"paused"|"reserved";targetOrg?:string;targetQualificationId?:string;deadline?:string}>;
}>;
export type ClaimActor=Readonly<{org:string;member:string;active:boolean;canClaim:boolean}>;
export type ClaimQualification=Readonly<{id:string;org:string;serviceId:string;confirmedCents:number;active:boolean;confirmed:boolean}>;
export type ClaimReceipt=Readonly<{requestId:string;procurementId:string;org:string;member:string;qualificationId:string;expectedVersion:number;resultVersion:number}>;
export type ClaimCommand=Readonly<{requestId:string;expectedVersion:number}>;
const validId=(s:string)=>typeof s==="string"&&s.trim().length>0;
const positive=(v:number)=>Number.isSafeInteger(v)&&v>0;
const timestamp=(v:string)=>/(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function claimProcurement(order:Procurement,actor:ClaimActor,q:ClaimQualification,cmd:ClaimCommand,now:string,prior?:ClaimReceipt){
 if(!validId(order.id)||!validId(order.serviceId)||!validId(order.buyerOrg)||!positive(order.customerCents)||!positive(order.supplierCents)||order.supplierCents>order.customerCents||!Number.isSafeInteger(order.version)||order.version<0)throw Error("采购凭证异常");
 if(!validId(actor.org)||!validId(actor.member)||!actor.active||!actor.canClaim||actor.org===order.buyerOrg)throw Error("无承接权限或禁止本组织自买自接");
 if(!validId(cmd.requestId)||!Number.isSafeInteger(cmd.expectedVersion)||cmd.expectedVersion<0||!timestamp(now)||!validId(q.id))throw Error("接单指令异常");
 if(prior){
  if(prior.requestId!==cmd.requestId||prior.procurementId!==order.id||prior.org!==actor.org||prior.member!==actor.member||prior.qualificationId!==q.id||prior.expectedVersion!==cmd.expectedVersion)throw Error("幂等请求冲突");
  if(order.assignment?.org!==prior.org||order.assignment.member!==prior.member||order.assignment.qualificationId!==prior.qualificationId||order.version<prior.resultVersion)throw Error("原接单结果待核验");
  return {order,receipt:prior,replayed:true};
 }
 if(!order.paid||order.held||order.status!=="open"||order.assignment||order.version!==cmd.expectedVersion)throw Error("采购不可接单或版本已变化");
 if(!q.active||!q.confirmed||q.org!==actor.org||q.serviceId!==order.serviceId||q.confirmedCents!==order.supplierCents)throw Error("承接资格或原订单价格不匹配");
 const d=order.dispatch;
 if(d.mode!=="pool"&&d.mode!=="reserved")throw Error("派单已暂停");
 if(d.mode==="reserved"&&(d.targetOrg!==actor.org||d.targetQualificationId!==q.id))throw Error("非指定承接方");
 if(d.deadline&&(!timestamp(d.deadline)||Date.parse(now)>=Date.parse(d.deadline)))throw Error("接单已超时，待平台处理");
 const version=order.version+1;if(!Number.isSafeInteger(version))throw Error("版本超出范围");
 const next:Procurement={...order,version,status:"claimed",assignment:{org:actor.org,member:actor.member,qualificationId:q.id}};
 const receipt:ClaimReceipt={requestId:cmd.requestId,procurementId:order.id,org:actor.org,member:actor.member,qualificationId:q.id,expectedVersion:cmd.expectedVersion,resultVersion:version};
 return {order:next,receipt,replayed:false};
}
/** Only configured deadlines are evaluated; no invented SLA. */
export function procurementNeedsDispatchReview(order:Procurement,now:string):boolean{
 if(!timestamp(now))throw Error("核验时间无效");
 const deadline=order.dispatch.deadline;
 if(deadline&&!timestamp(deadline))throw Error("接单期限待核验");
 return order.paid&&!order.held&&order.status==="open"&&!order.assignment&&!!deadline&&Date.parse(now)>=Date.parse(deadline);
}
