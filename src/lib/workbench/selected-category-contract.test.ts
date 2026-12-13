import {describe,it,expect} from "vitest";
import {applySelectedCategoryCommand as apply,emptySelectedCategoryState as empty,selectedCategoryOptions,selectedCategoryForProduct,requireSelectedCategoryForPublish,type SelectedCategoryState,type SelectedCategoryCommand} from "./selected-category-contract";
const trusted=new Set(["P1","P2","P3"]);
const run=(state:SelectedCategoryState,command:SelectedCategoryCommand)=>apply(state,command,state.revision,trusted);
const initial=()=>run(run(empty,{kind:"create",category:{id:"C1",name:"自主品类甲",sort:2,enabled:true}}),{kind:"create",category:{id:"C2",name:"自主品类乙",sort:1,enabled:true}});
describe("platform-owned selected categories",()=>{
 it("starts empty and allows custom category names",()=>{
  expect(empty.categories).toEqual([]);
  expect(initial().categories.map(c=>c.name)).toEqual(["自主品类甲","自主品类乙"]);
 });
 it("rejects duplicate normalized names, duplicate ids, reserved labels and invalid sort",()=>{
  const s=run(empty,{kind:"create",category:{id:"C1",name:"ABC",sort:0,enabled:true}});
  for(const category of [{id:"C2",name:" Ａｂｃ ",sort:0,enabled:true},{id:"C1",name:"不同",sort:0,enabled:true},{id:"C3",name:"全部类目",sort:0,enabled:true},{id:"C4",name:"新",sort:-1,enabled:true}]){
   expect(()=>run(s,{kind:"create",category})).toThrow();
  }
 });
 it("atomically assigns several products and blocks unknown or repeated products",()=>{
  const s=initial(),next=run(s,{kind:"assign",categoryId:"C1",productIds:["P1","P2"]});
  expect(next.assignments).toEqual([{productId:"P1",categoryId:"C1"},{productId:"P2",categoryId:"C1"}]);
  for(const productIds of [["P1","外部商品"],["P1","P1"],[]])expect(()=>run(next,{kind:"assign",categoryId:"C2",productIds})).toThrow();
  expect(next.assignments).toHaveLength(2);expect(s.assignments).toHaveLength(0);
 });
 it("preserves category identity when renaming and sorting",()=>{
  const s=run(initial(),{kind:"assign",categoryId:"C1",productIds:["P1"]});
  const next=run(s,{kind:"edit",id:"C1",name:"更名品类",sort:0});
  expect(selectedCategoryForProduct(next,"P1")?.name).toBe("更名品类");
  expect(next.assignments).toEqual(s.assignments);
 });
 it("requires migration before deleting or disabling a referenced category",()=>{
  const s=run(initial(),{kind:"assign",categoryId:"C1",productIds:["P1"]});
  expect(()=>run(s,{kind:"delete",id:"C1"})).toThrow();
  expect(()=>run(s,{kind:"set-enabled",id:"C1",enabled:false})).toThrow();
  const migrated=run(s,{kind:"assign",categoryId:"C2",productIds:["P1"]});
  expect(run(migrated,{kind:"delete",id:"C1"}).categories.map(c=>c.id)).toEqual(["C2"]);
 });
 it("blocks assignments into a disabled or missing category",()=>{
  const s=run(initial(),{kind:"set-enabled",id:"C1",enabled:false});
  expect(()=>run(s,{kind:"assign",categoryId:"C1",productIds:["P1"]})).toThrow();
  expect(()=>run(s,{kind:"assign",categoryId:"missing",productIds:["P1"]})).toThrow();
 });
 it("returns only ordered categories associated with eligible published products",()=>{
  const s=run(run(initial(),{kind:"assign",categoryId:"C1",productIds:["P1"]}),{kind:"assign",categoryId:"C2",productIds:["P2"]});
  expect(selectedCategoryOptions(s,new Set(["P1","P2"])).map(c=>c.id)).toEqual(["C2","C1"]);
  expect(selectedCategoryOptions(s,new Set(["P1"])).map(c=>c.id)).toEqual(["C1"]);
  expect(selectedCategoryOptions(s,new Set()).length).toBe(0);
 });
 it("rejects stale updates and unclassified publication",()=>{
  const s=initial();
  expect(()=>apply(s,{kind:"delete",id:"C1"},0,trusted)).toThrow();
  expect(()=>requireSelectedCategoryForPublish(s,"P1")).toThrow();
  const next=run(s,{kind:"assign",categoryId:"C1",productIds:["P1"]});
  expect(requireSelectedCategoryForPublish(next,"P1").id).toBe("C1");
 });
});
