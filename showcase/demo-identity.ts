"use client";
import {useCallback,useEffect,useState} from "react";
import {showcaseTenant as tenant} from "@/components/workbench/account/showcase-tenant";

export type DemoOrganization={id:string;name:string};
export type DemoIdentity={organizationId:string;memberId:string};
export type DemoMembership={organizationId:string;memberId:string;name:string;email:string;role:"管理员"|"子账号"};
export const colleagueId="SIM-COLLEAGUE-01";
export const demoOtherOrganizations:DemoOrganization[]=[
 {id:"SIM-ORG-COLLEAGUE-ADMIN",name:"模拟企业A（运营公司）"},
 {id:"SIM-ORG-COLLEAGUE-MEMBER",name:"模拟企业B（供应链公司）"}
];
export const colleagueOtherMemberships:DemoMembership[]=[
 {organizationId:demoOtherOrganizations[0].id,memberId:colleagueId,name:"模拟同事01",email:"colleague01@example.test",role:"管理员"},
 {organizationId:demoOtherOrganizations[1].id,memberId:colleagueId,name:"模拟同事01",email:"colleague01@example.test",role:"子账号"}
];
const KEY="shuomi-showcase-active-identity-v1";
const ORGS="shuomi-showcase-organizations-v1";
export const initialIdentity:DemoIdentity={organizationId:tenant.id,memberId:"admin"};
const primary:DemoOrganization={id:tenant.id,name:tenant.name};
const validMembership=(identity:DemoIdentity)=>identity.organizationId===tenant.id||colleagueOtherMemberships.some(m=>m.organizationId===identity.organizationId&&m.memberId===identity.memberId);
export function getDemoMembership(identity:DemoIdentity):DemoMembership|null{
 return colleagueOtherMemberships.find(m=>m.organizationId===identity.organizationId&&m.memberId===identity.memberId)||null;
}
const safeOrgs=(items:unknown):DemoOrganization[]=>{
 const extra=Array.isArray(items)?items.filter((o):o is DemoOrganization=>!!o&&typeof o.id==="string"&&o.id.startsWith("SIM-ORG-")&&typeof o.name==="string"&&o.name.trim().length>0).slice(0,8):[];
 return [primary,...demoOtherOrganizations,...extra.filter(o=>!demoOtherOrganizations.some(d=>d.id===o.id))];
};
export function useDemoIdentity(){
 const [identity,setIdentity]=useState<DemoIdentity>(initialIdentity);
 const [organizations,setOrganizations]=useState<DemoOrganization[]>(safeOrgs(null));
 useEffect(()=>{
  try{
   const orgs=safeOrgs(JSON.parse(localStorage.getItem(ORGS)||"null"));
   const selected=JSON.parse(sessionStorage.getItem(KEY)||"null") as Partial<DemoIdentity>|null;
   setOrganizations(orgs);
   if(selected&&typeof selected.organizationId==="string"&&typeof selected.memberId==="string"
    &&orgs.some(o=>o.id===selected.organizationId)
    &&validMembership({organizationId:selected.organizationId,memberId:selected.memberId})){
    setIdentity({organizationId:selected.organizationId,memberId:selected.memberId});
   }
  }catch{/* Keep the built-in demo identity. */}
 },[]);
 const switchIdentity=useCallback((next:DemoIdentity)=>{
  if(!validMembership(next))return;
  setIdentity(next);
  try{sessionStorage.setItem(KEY,JSON.stringify(next))}catch{}
 },[]);
 return {identity,organizations,switchIdentity};
}

/** The external demo organization has a single, explicitly scoped mock
 * certification request shared with the existing admin review screen.
 * Never use this local fixture as production certification or authorization. */
const orgAReviewId="DEMO-VERIFY-ORG-A-01";
const orgAReviewKey="shuomi:admin-review-demo-v1:verify:"+orgAReviewId;
function readExternalCertification(identity:DemoIdentity):string{
 if(!getDemoMembership(identity))return "";
 if(identity.organizationId===demoOtherOrganizations[1].id)return "未认证（演示）";
 try{
  const r=JSON.parse(localStorage.getItem(orgAReviewKey)||"null");
  if(r?.schema!==1||r.id!==orgAReviewId||r.section!=="verify"||r.organizationId!==identity.organizationId||r.memberId!==identity.memberId)return "待核实";
  return r.status==="待审核"?"待审核（演示）":r.status==="已通过"?"已认证（演示）":r.status==="未通过"?"审核未通过（演示）":"待核实";
 }catch{return "待核实"}
}
export function useExternalCertification(identity:DemoIdentity){
 const [status,setStatus]=useState("");
 useEffect(()=>{
  const refresh=()=>setStatus(readExternalCertification(identity));
  refresh();
  const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===orgAReviewKey)refresh()};
  window.addEventListener("storage",onStorage);window.addEventListener("focus",refresh);
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("focus",refresh)};
 },[identity.organizationId,identity.memberId]);
 return status;
}
