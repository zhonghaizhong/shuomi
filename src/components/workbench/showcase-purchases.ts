"use client";
import {useEffect,useState} from "react";
import {plansDemoFacts,plansDemoRates,demoPriceCny,demoTariffVersion} from "./plans-demo-facts";
import {useShowcaseMeter,meterUsage} from "./showcase-meter-state";

/** Shared ledger for the single configured showcase tenant. Not a real payment system. */
export const DEMO_PURCHASES_KEY="shuomi-showcase-plans-direct-purchases-v1";
export const DEMO_PURCHASES_EVENT="shuomi-demo-purchases-changed";
export const PRIMARY_DEMO_ORG="SM-ENT-000001";
export function demoPurchaseKey(organizationId=PRIMARY_DEMO_ORG){return organizationId===PRIMARY_DEMO_ORG?DEMO_PURCHASES_KEY:DEMO_PURCHASES_KEY+"-"+organizationId;}
export type DemoPurchase={id:string;at:string;type:string;quantity:number;amountCny:number;detail:string;balanceAfter:number;tariffVersion?:string;status:"模拟购买成功"|"模拟充值成功"};
export function readDemoPurchases(organizationId=PRIMARY_DEMO_ORG):DemoPurchase[]{
 if(typeof window==="undefined")return [];
 try{
  const raw=JSON.parse(window.localStorage.getItem(demoPurchaseKey(organizationId))||"[]");
  return Array.isArray(raw)?raw.filter((x):x is DemoPurchase=>Boolean(x)&&typeof x.id==="string"&&typeof x.type==="string"&&Number.isFinite(x.amountCny)&&Number.isFinite(x.quantity)&&x.quantity>0&&Number.isFinite(x.balanceAfter)).slice(0,200):[];
 }catch{return []}
}
export function writeDemoPurchases(purchases:DemoPurchase[],organizationId=PRIMARY_DEMO_ORG):boolean{
 try{
  window.localStorage.setItem(demoPurchaseKey(organizationId),JSON.stringify(purchases.slice(0,200)));
  window.dispatchEvent(new CustomEvent(DEMO_PURCHASES_EVENT,{detail:organizationId}));
  return true;
 }catch{return false}
}
/** Compare the existing demo ledger in integer cents; never modify past entries. */
export function reconcileDemoPurchases(purchases:readonly DemoPurchase[],organizationId=PRIMARY_DEMO_ORG){
 const cents=(value:number)=>Math.round(value*100),seen=new Set<string>(),issues:string[]=[];
 let balance=organizationId===PRIMARY_DEMO_ORG?cents(plansDemoFacts.walletBalanceCny):0;
 for(const row of [...purchases].reverse()){
  if(seen.has(row.id)){issues.push("重复交易编号："+row.id);continue}seen.add(row.id);
  const topup=row.type==="账户充值"&&row.status==="模拟充值成功";
  const purchase=["店铺服务","token 积分","数据资源","企业存储"].includes(row.type)&&row.status==="模拟购买成功";
  if(!topup&&!purchase||!Number.isSafeInteger(cents(row.amountCny))||row.amountCny<=0||!Number.isFinite(row.balanceAfter)){issues.push("无效交易："+row.id);continue}
  balance+=topup?cents(row.amountCny):-cents(row.amountCny);
  if(balance<0||balance!==cents(row.balanceAfter))issues.push("余额不一致："+row.id);
  if(row.tariffVersion===demoTariffVersion&&cents(row.amountCny)!==cents(demoPriceCny(row.type,row.quantity)))issues.push("计费不一致："+row.id);
 }
 return {ok:issues.length===0,issues,expectedBalance:balance/100,recordedBalance:purchases[0]?.balanceAfter??(organizationId===PRIMARY_DEMO_ORG?plansDemoFacts.walletBalanceCny:0)};
}
/** Serialize demo wallet changes across tabs. No actual payments. */
export async function commitDemoPurchase(organizationId:string,type:string,quantity:number,detail:string,requestId:string){
 if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的模拟交易，请使用新版浏览器。");
 return navigator.locks.request("shuomi:demo-wallet:"+organizationId,{mode:"exclusive"},()=>{
  const fresh=readDemoPurchases(organizationId),raw=localStorage.getItem(demoPurchaseKey(organizationId));
  if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length!==fresh.length)throw Error("演示账本不完整，请先核对记录。")}
  if(fresh.some(p=>p.id===requestId))return fresh;
  if(fresh.length>=200)throw Error("演示账本达到记录上限，禁止覆盖历史交易。");
  if(!["账户充值","店铺服务","token 积分","数据资源","企业存储"].includes(type)||!Number.isFinite(quantity)||quantity<=0||Math.abs(quantity*100-Math.round(quantity*100))>0.000001||(["店铺服务","企业存储"].includes(type)&&!Number.isInteger(quantity)))throw Error("无效的购买数量或金额。");
  const reconciliation=reconcileDemoPurchases(fresh,organizationId);if(!reconciliation.ok)throw Error("演示账本对账异常，未执行交易。");
  const amount=demoPriceCny(type,quantity),freshBalance=reconciliation.recordedBalance;
  if(!Number.isSafeInteger(Math.round(amount*100))||amount<=0)throw Error("金额超出有效范围。");
  const balanceAfter=Math.round((freshBalance+(type==="账户充值"?amount:-amount))*100)/100;
  if(balanceAfter<0)throw Error("钱包余额不足，未执行购买。");
  const entry:DemoPurchase={id:requestId,at:new Date().toISOString(),type,quantity,amountCny:amount,detail,balanceAfter,status:type==="账户充值"?"模拟充值成功":"模拟购买成功",tariffVersion:demoTariffVersion};
  const next=[entry,...fresh];if(!writeDemoPurchases(next,organizationId))throw Error("当前浏览器无法保存交易，未扣款。");return next;
 });
}
export function demoResourceTotals(purchases:readonly DemoPurchase[],organizationId=PRIMARY_DEMO_ORG){
 const primary=organizationId===PRIMARY_DEMO_ORG;
 const purchased=(name:string)=>purchases.filter(p=>p.type===name&&p.status==="模拟购买成功").reduce((total,p)=>total+p.quantity,0);
 const money=(name:string)=>purchased(name);
 return {
  renewalPeriods:(primary?plansDemoFacts.renewalPeriods:0)+purchased("店铺服务"),
  aiPoints:(primary?plansDemoFacts.aiPoints:0)+Math.round(money("token 积分")*plansDemoRates.aiPointsPerCny),
  dataRows:(primary?plansDemoFacts.dataRows:0)+Math.round(money("数据资源")/plansDemoRates.dataCnyPerRow),
  storageGiB:(primary?plansDemoFacts.storageCapacityGiB:5)+purchased("企业存储")
 };
}
export function useDemoPurchases(organizationId=PRIMARY_DEMO_ORG){
 const [purchases,setPurchases]=useState<DemoPurchase[]>([]);
 const meter=useShowcaseMeter(organizationId);
 useEffect(()=>{
  const refresh=()=>setPurchases(readDemoPurchases(organizationId));
  refresh();
  const onStorage=(event:StorageEvent)=>{if(event.key===demoPurchaseKey(organizationId))refresh()};
  window.addEventListener("storage",onStorage);
  const onChange=(event:Event)=>{if((event as CustomEvent<string>).detail===organizationId)refresh()};
  window.addEventListener(DEMO_PURCHASES_EVENT,onChange);
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener(DEMO_PURCHASES_EVENT,onChange)};
 },[organizationId]);
 const gross=demoResourceTotals(purchases,organizationId),usage=meterUsage(meter);
 return {purchases,setPurchases,meter,usage,gross,totals:{...gross,aiPoints:Math.max(0,gross.aiPoints-usage.aiPoints),dataRows:Math.max(0,gross.dataRows-usage.dataRows)}};
}
