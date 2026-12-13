/**
 * 硕米优选 platform-owned category rules. No marketplace taxonomy or seeded names.
 * Call from a trusted admin service after authorization; persist the returned
 * state atomically with a revision compare-and-swap. This module is not an auth
 * boundary or a database adapter.
 */
export type SelectedCategory = Readonly<{id:string;name:string;sort:number;enabled:boolean}>;
export type SelectedCategoryAssignment = Readonly<{productId:string;categoryId:string}>;
export type SelectedCategoryState = Readonly<{
 revision:number;
 categories:readonly SelectedCategory[];
 assignments:readonly SelectedCategoryAssignment[];
}>;
export const emptySelectedCategoryState:SelectedCategoryState = {revision:0,categories:[],assignments:[]};
export type SelectedCategoryCommand =
 | {kind:"create";category:SelectedCategory}
 | {kind:"edit";id:string;name:string;sort:number}
 | {kind:"set-enabled";id:string;enabled:boolean}
 | {kind:"assign";categoryId:string;productIds:readonly string[]}
 | {kind:"delete";id:string};

const cleanName=(name:string)=>name.normalize("NFKC").trim().replace(/\s+/gu," ");
const normalized=(name:string)=>cleanName(name).toLowerCase();
function requireId(id:string){if(!id||id.trim()!==id||id.length>128)throw new Error("无效编号");}
function validateCategory(category:SelectedCategory, existing:readonly SelectedCategory[]){
 requireId(category.id);
 const name=cleanName(category.name);
 if(!name||name.length>80||normalized(name)===normalized("全部类目"))throw new Error("无效或保留品类名称");
 if(!Number.isSafeInteger(category.sort)||category.sort<0)throw new Error("无效排序");
 if(typeof category.enabled!=="boolean")throw new Error("无效启用状态");
 if(existing.some(c=>c.id!==category.id&&normalized(c.name)===normalized(name)))throw new Error("品类名称重复");
 return {...category,name};
}

export function applySelectedCategoryCommand(
 state:SelectedCategoryState, command:SelectedCategoryCommand,
 expectedRevision:number, trustedSelectedProductIds:ReadonlySet<string>
):SelectedCategoryState{
 if(expectedRevision!==state.revision)throw new Error("品类配置已变更，请刷新");
 let categories=[...state.categories],assignments=[...state.assignments];
 const find=(id:string)=>{
  const category=categories.find(c=>c.id===id);
  if(!category)throw new Error("品类不存在");
  return category;
 };
 switch(command.kind){
  case "create": {
   if(categories.some(c=>c.id===command.category.id))throw new Error("品类编号重复");
   categories.push(validateCategory(command.category,categories));break;
  }
  case "edit": {
   const current=find(command.id);
   const replacement=validateCategory({...current,name:command.name,sort:command.sort},categories);
   categories=categories.map(c=>c.id===current.id?replacement:c);break;
  }
  case "set-enabled": {
   const current=find(command.id);
   if(typeof command.enabled!=="boolean")throw new Error("无效启用状态");
   // Require migration first, rather than silently hiding linked live products.
   if(!command.enabled&&assignments.some(a=>a.categoryId===current.id))throw new Error("请先迁移关联商品");
   categories=categories.map(c=>c.id===current.id?{...c,enabled:command.enabled}:c);break;
  }
  case "assign": {
   const target=find(command.categoryId);
   if(!target.enabled)throw new Error("品类已停用");
   const ids=new Set(command.productIds);
   if(!ids.size||ids.size!==command.productIds.length)throw new Error("商品列表为空或重复");
   for(const id of ids){requireId(id);if(!trustedSelectedProductIds.has(id))throw new Error("商品不属于可管理优选目录");}
   // Validate every input before any assignment. One category per product.
   assignments=assignments.filter(a=>!ids.has(a.productId)).concat([...ids].map(productId=>({productId,categoryId:target.id})));
   break;
  }
  case "delete": {
   const current=find(command.id);
   if(assignments.some(a=>a.categoryId===current.id))throw new Error("请先迁移关联商品");
   categories=categories.filter(c=>c.id!==current.id);break;
  }
  default: throw new Error("未知品类操作");
 }
 return {revision:state.revision+1,categories,assignments};
}

/** Filter values are IDs, not editable display labels. The trusted public
 * product ID set must come from the already-published, eligible catalog.
 */
export function selectedCategoryOptions(state:SelectedCategoryState,publishedProductIds:ReadonlySet<string>){
 const activeIds=new Set(state.assignments.filter(a=>publishedProductIds.has(a.productId)).map(a=>a.categoryId));
 return state.categories.filter(c=>c.enabled&&activeIds.has(c.id)).sort((a,b)=>a.sort-b.sort||a.id.localeCompare(b.id));
}
export function selectedCategoryForProduct(state:SelectedCategoryState,productId:string){
 const assignment=state.assignments.find(a=>a.productId===productId);
 return assignment?state.categories.find(c=>c.id===assignment.categoryId&&c.enabled):undefined;
}
/** Enforce at publish time; unclassified products must not be newly published. */
export function requireSelectedCategoryForPublish(state:SelectedCategoryState,productId:string){
 const category=selectedCategoryForProduct(state,productId);
 if(!category)throw new Error("请先配置启用的商品品类");
 return category;
}
