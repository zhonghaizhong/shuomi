"use client";
import {useEffect,useState} from "react";
export type ReviewSection="catalogReview"|"toolCustom"|"agentCustom"|"providerReview"|"verify";
export type ReviewStatus="待审核"|"已通过"|"未通过";
export type DemoReview={schema:1;section:ReviewSection;id:string;organizationId:string;memberId:string;status:ReviewStatus;createdAt:string;updatedAt:string;reviewNote?:string};
const prefix="shuomi:admin-review-demo-v1:";
const scope=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin";
const key=(section:ReviewSection,id:string)=>prefix+section+":"+encodeURIComponent(id);
const selectionKey=(section:ReviewSection)=>prefix+"current:"+section;
const event="shuomi:admin-review-demo-changed";
export function submitDemoReview(section:ReviewSection,org:string,member:string):DemoReview|null{
 if(!scope(org,member))return null;
 const existing=readDemoReview(section,org,member);if(existing?.status==="待审核")return existing;
 const now=new Date().toISOString(),id="DEMO-"+crypto.randomUUID();
 const row:DemoReview={schema:1,section,id,organizationId:org,memberId:member,status:"待审核",createdAt:now,updatedAt:now};
 localStorage.setItem(key(section,id),JSON.stringify(row));
 try{sessionStorage.setItem(selectionKey(section),id)}catch{localStorage.removeItem(key(section,id));throw Error("无法保存当前申请编号")}
 window.dispatchEvent(new Event(event));return row;
}
export function readDemoReview(section:ReviewSection,org:string,member:string,expectedId?:string):DemoReview|null{
 if(!scope(org,member))return null;
 try{const id=expectedId||sessionStorage.getItem(selectionKey(section));if(!id)return null;const r=JSON.parse(localStorage.getItem(key(section,id))||"null");return r?.schema===1&&r.section===section&&r.id===id&&r.organizationId===org&&r.memberId===member&&["待审核","已通过","未通过"].includes(r.status)?r:null}catch{return null}
}
export function useDemoReview(section:ReviewSection,org:string,member:string,expectedId?:string){
 const [row,setRow]=useState(()=>readDemoReview(section,org,member,expectedId));
 useEffect(()=>{const refresh=()=>setRow(readDemoReview(section,org,member,expectedId));const change=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith(prefix))refresh()};refresh();window.addEventListener("storage",change);window.addEventListener(event,refresh);window.addEventListener("focus",refresh);return()=>{window.removeEventListener("storage",change);window.removeEventListener(event,refresh);window.removeEventListener("focus",refresh)}},[section,org,member,expectedId]);
 return row;
}
/** Keep the existing explicitly labeled client simulation and the admin queue consistent. */
export function simulateDemoReviewDecision(section:ReviewSection,org:string,member:string,id:string,status:Exclude<ReviewStatus,"待审核">,reviewNote:string){
 const row=readDemoReview(section,org,member,id);
 if(!row||row.status!=="待审核"||status==="未通过"&&!reviewNote.trim())return false;
 try{localStorage.setItem(key(section,id),JSON.stringify({...row,status,reviewNote:reviewNote.slice(0,500),updatedAt:new Date().toISOString()}));window.dispatchEvent(new Event(event));return true}catch{return false}
}
export function reviewStage(row:DemoReview|null){return !row?"本地演示：待正式提交":row.status==="已通过"?"后台初审通过 · 待方案与报价确认":row.status==="未通过"?"后台初审未通过 · 可补充后重新提交":"已提交后台演示审核 · 等待处理"}
