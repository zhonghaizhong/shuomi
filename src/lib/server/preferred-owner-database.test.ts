// @vitest-environment node
import {afterEach,describe,it,expect} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {initializePreferredOwnerDatabase,PreferredOwnerDatabase,type PreferredOwnerTransaction} from "./preferred-owner-database";
import {applySelectedCategoryCommand} from "../workbench/selected-category-contract";
const dirs:string[]=[];
const database=()=>{const dir=mkdtempSync(join(tmpdir(),"shuomi-preferred-"));dirs.push(dir);return join(dir,"owner.sqlite")};
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true})});
const plan={operation:"publish" as const,bookRevision:0,lines:[{productId:"P1",expectedRevision:0,issues:["缺少来源"]}]};
const blocked=[{productId:"P1",status:"blocked" as const,reason:"缺少来源"}];
describe("preferred owner persistent database",()=>{
 it("requires explicit initialization, preserves categories across restart and rejects stale revision",()=>{
  const path=database();expect(()=>new PreferredOwnerDatabase(path)).toThrow();
  initializePreferredOwnerDatabase(path);
  let db=new PreferredOwnerDatabase(path);
  try{
   db.transaction("admin","category-create",0,(_tx,state)=>({state:{...state,categories:applySelectedCategoryCommand(state.categories,{kind:"create",category:{id:"C1",name:"自主品类",sort:1,enabled:true}},0,new Set())},value:null,details:{categoryId:"C1"}}));
  }finally{db.close()}
  initializePreferredOwnerDatabase(path);
  db=new PreferredOwnerDatabase(path);
  try{
   expect(db.read()).toMatchObject({revision:1,state:{categories:{revision:1,categories:[{id:"C1",name:"自主品类"}]}}});
   expect(()=>db.transaction("admin","stale",0,(_tx,state)=>({state,value:null,details:null}))).toThrow("revision conflict");
  }finally{db.close()}
 });
 it("stores preview and receipt atomically and prevents cross-actor or expired execution",()=>{
  const path=database();initializePreferredOwnerDatabase(path);const db=new PreferredOwnerDatabase(path);
  try{
   const id=db.transaction("admin","preview",0,(tx,state)=>({state,value:tx.savePreview(plan,1000,100),details:null}));
   expect(()=>db.transaction("other","execute",1,(tx,state)=>({state,value:tx.readPreview(id),details:null}))).toThrow("Preview unavailable");
   expect(()=>db.transaction("admin","execute",1,(tx,state)=>{tx.saveResults(id,blocked,1100);return {state,value:null,details:null}})).toThrow("expired");
   db.transaction("admin","execute",1,(tx,state)=>{tx.saveResults(id,blocked,1050);return {state,value:null,details:null}});
   expect(db.transaction("admin","receipt",2,(tx,state)=>({state,value:tx.readPreview(id).results,details:null}))).toEqual(blocked);
   expect(()=>db.transaction("admin","execute",3,(tx,state)=>{tx.saveResults(id,blocked,1051);return {state,value:null,details:null}})).toThrow("already executed");
  }finally{db.close()}
 });
 it("rolls back preview and owner revision on error; closes transaction handles",()=>{
  const path=database();initializePreferredOwnerDatabase(path);const db=new PreferredOwnerDatabase(path);
  let id="",held:PreferredOwnerTransaction|undefined;
  try{
   expect(()=>db.transaction("admin","preview",0,(tx)=>{held=tx;id=tx.savePreview(plan,1000);throw Error("abort")})).toThrow("abort");
   expect(db.read().revision).toBe(0);
   expect(()=>held!.readPreview(id)).toThrow("Transaction closed");
   expect(()=>db.transaction("admin","read",0,(tx,state)=>({state,value:tx.readPreview(id),details:null}))).toThrow("Preview unavailable");
  }finally{db.close()}
 });
});
