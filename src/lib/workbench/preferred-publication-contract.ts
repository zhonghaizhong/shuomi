import {requireSelectedCategoryForPublish,type SelectedCategoryState} from "./selected-category-contract";

/**
 * Preferred-market publication domain contract.
 * Inputs must be rebuilt from trusted, authorized sources by the caller.
 * Does not read browser state, mutate stock, change prices or authorize users.
 * A production adapter must atomically verify source versions and persist
 * publication state with compare-and-swap under a server transaction.
 */
export type PreferredPublicationSku = Readonly<{
 skuId:string;
 supplierId:string;
 warehouseId:string;
 supplierCents:number;
 customerCents:number;
 pricingVersion:string;
 inventoryVersion:string;
 available:number;
 fulfillmentVersion:string;
 fulfillmentApproved:boolean;
 deliveryCountries:readonly string[];
}>;
export type PreferredPublicationCandidate = Readonly<{
 productId:string;
 supplierId:string;
 applicationId:string;
 applicationVersion:string;
 approved:boolean;
 supplierEligible:boolean;
 optimizationComplete:boolean;
 productVersion:string;
 name:string;
 description:string;
 images:readonly string[];
 approvedSkuIds:readonly string[];
 skus:readonly PreferredPublicationSku[];
}>;
export type PreferredPublication = Readonly<{
 productId:string;
 revision:number;
 status:"published"|"withdrawn";
 sourceFingerprint:string;
 categoryId:string;
 productVersion:string;
}>;
const text=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const positiveCents=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const nonnegativeInt=(n:number)=>Number.isSafeInteger(n)&&n>=0;

export function preferredPublicationIssues(c:PreferredPublicationCandidate,categories:SelectedCategoryState):string[]{
 const issues:string[]=[];
 if(![c.productId,c.supplierId,c.applicationId,c.applicationVersion,c.productVersion].every(text)||!c.approved)issues.push("申请来源未审核或版本缺失");
 if(!c.supplierEligible)issues.push("供应商资格不可用");
 if(!c.optimizationComplete)issues.push("二次优化未完成");
 if(!text(c.name)||!text(c.description)||!c.images.length||!c.images.every(text))issues.push("商品资料或图片不完整");
 try{requireSelectedCategoryForPublish(categories,c.productId)}catch{issues.push("请先配置启用的商品品类")}
 const expected=new Set(c.approvedSkuIds),actual=new Set(c.skus.map(s=>s.skuId));
 if(!expected.size||!c.approvedSkuIds.every(text)||expected.size!==c.approvedSkuIds.length||actual.size!==c.skus.length||actual.size!==expected.size||[...actual].some(id=>!expected.has(id)))issues.push("SKU与审核版本不一致");
 for(const sku of c.skus){
  if(!text(sku.skuId)||sku.supplierId!==c.supplierId||!positiveCents(sku.supplierCents)||!positiveCents(sku.customerCents)||sku.customerCents<sku.supplierCents||!text(sku.pricingVersion))issues.push("SKU价格未核验："+sku.skuId);
  if(!text(sku.warehouseId)||!text(sku.inventoryVersion)||!nonnegativeInt(sku.available))issues.push("SKU库存来源未核验："+sku.skuId);
  if(!sku.fulfillmentApproved||!text(sku.fulfillmentVersion)||!sku.deliveryCountries.length||!sku.deliveryCountries.every(text))issues.push("SKU履约未核验："+sku.skuId);
 }
 // Zero inventory is a valid known state: a catalog item may be out of stock.
 // Publication is not a stock reservation or a promise of immediate fulfillment.
 return issues;
}

/** Canonical equality token, not a secret or cryptographic authorization proof. */
export function preferredPublicationFingerprint(c:PreferredPublicationCandidate,categories:SelectedCategoryState){
 const category=requireSelectedCategoryForPublish(categories,c.productId);
 return JSON.stringify([c.productId,c.supplierId,c.applicationId,c.applicationVersion,c.approved,c.supplierEligible,c.optimizationComplete,c.productVersion,c.name,c.description,c.images,category.id,[...c.approvedSkuIds].sort(),[...c.skus].sort((a,b)=>a.skuId.localeCompare(b.skuId)).map(s=>[s.skuId,s.supplierId,s.warehouseId,s.supplierCents,s.customerCents,s.pricingVersion,s.inventoryVersion,s.available,s.fulfillmentVersion,s.fulfillmentApproved,[...s.deliveryCountries].sort()])]);
}

/** A review/price update must never invoke this implicitly. */
export function publishPreferredProduct(
 prior:PreferredPublication|undefined, candidate:PreferredPublicationCandidate,
 categories:SelectedCategoryState, expectedRevision:number, confirmedFingerprint:string
):PreferredPublication{
 if((prior?.revision??0)!==expectedRevision||prior&&prior.productId!==candidate.productId)throw Error("商品发布状态已变化");
 const issues=preferredPublicationIssues(candidate,categories);
 if(issues.length)throw Error(issues.join("；"));
 const sourceFingerprint=preferredPublicationFingerprint(candidate,categories);
 if(sourceFingerprint!==confirmedFingerprint)throw Error("商品、价格、库存或履约资料已变化，请重新确认");
 if(prior?.status==="published"&&prior.sourceFingerprint===sourceFingerprint)return prior;
 return {productId:candidate.productId,revision:expectedRevision+1,status:"published",sourceFingerprint,categoryId:requireSelectedCategoryForPublish(categories,candidate.productId).id,productVersion:candidate.productVersion};
}

export function withdrawPreferredProduct(prior:PreferredPublication,expectedRevision:number):PreferredPublication{
 if(prior.revision!==expectedRevision)throw Error("商品发布状态已变化");
 if(prior.status==="withdrawn")return prior;
 return {...prior,status:"withdrawn",revision:prior.revision+1};
}

/** Only current explicit publication grants new storefront exposure.
 * Already-created orders must instead use their own immutable order snapshot.
 */
export function isPreferredProductPublished(prior:PreferredPublication|undefined,productId:string,productVersion:string){
 return prior?.status==="published"&&prior.productId===productId&&prior.productVersion===productVersion;
}
