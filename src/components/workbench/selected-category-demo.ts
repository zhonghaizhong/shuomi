import type {SelectedCategoryState} from "@/lib/workbench/selected-category-contract";
import {selectedCategoryForProduct,selectedCategoryOptions} from "@/lib/workbench/selected-category-contract";

/** Read-only showcase bridge, not a production authorization boundary. */
export const selectedCategoryDemoKey="shuomi:selected-category-demo-v1";
export function readSelectedCategoryDemo(storage:Pick<Storage,"getItem">):SelectedCategoryState{
 const raw=storage.getItem(selectedCategoryDemoKey);
 if(raw===null)return {revision:0,categories:[],assignments:[]};
 const s=JSON.parse(raw) as SelectedCategoryState;
 const validId=(id:unknown):id is string=>typeof id==="string"&&id.length>0&&id.length<=128&&id.trim()===id;
 const normalized=(name:string)=>name.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
 if(!s||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.categories)||!Array.isArray(s.assignments)
 ||s.categories.some(c=>!c||!validId(c.id)||typeof c.name!=="string"||!c.name.trim()||c.name.length>80||normalized(c.name)==="全部类目"||!Number.isSafeInteger(c.sort)||c.sort<0||typeof c.enabled!=="boolean")
 ||new Set(s.categories.map(c=>c.id)).size!==s.categories.length
 ||new Set(s.categories.map(c=>normalized(c.name))).size!==s.categories.length
 ||s.assignments.some(a=>!a||!validId(a.productId)||!s.categories.some(c=>c.id===a.categoryId&&c.enabled))
 ||new Set(s.assignments.map(a=>a.productId)).size!==s.assignments.length)throw Error("商品品类配置异常");
 return s;
}
export function selectedCategoryDemoProjection(s:SelectedCategoryState,visibleIds:ReadonlySet<string>){
 return {
  options:selectedCategoryOptions(s,visibleIds),
  categoryId:(id:string)=>selectedCategoryForProduct(s,id)?.id,
  label:(id:string)=>selectedCategoryForProduct(s,id)?.name??"待归类",
 };
}
