// Browser-local demonstration contract. No attachment bytes or real identity documents.
export const materialTypes = ["text","textarea","number","radio","multiple","select","date","address","image","file","group","email","phone","registration"] as const;
export type MaterialType = typeof materialTypes[number];
export type MaterialField = {id:string; label:string; type:MaterialType; required:boolean; help:string; section?:string; placeholder?:string; options?:string[]; maxFiles?:number; maxFileMB?:number; fileFormats?:string[]; children?:MaterialField[]};
export type MaterialForm = {version:number; fields:MaterialField[]};
export type MaterialValue = string|string[]|Record<string,string|string[]>[];
export type MaterialAnswers = Record<string,MaterialValue>;
export type CustomerMaterials = {form:MaterialForm; answers:MaterialAnswers; status:"待填写"|"待审核"|"待补充"|"已审核"; submittedAt?:string; reviewedAt?:string; note?:string; correctionFieldIds?:string[]; correctionFields?:string[]; history?:{at:string;status:"待审核"|"待补充"|"已审核";note?:string;answers:MaterialAnswers}[]};
const validText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=max;
export function validMaterialForm(value:unknown):value is MaterialForm {
 if(!value||typeof value!=="object")return false;
 const v=value as MaterialForm;
 const ids=new Set<string>();
 const fields=(list:unknown,nested:boolean):boolean=>Array.isArray(list)&&list.length>=1&&list.length<=(nested?10:30)&&list.every((f:MaterialField)=>{
  if(!f||typeof f.id!=="string"||!/^mf-[a-z0-9-]{1,80}$/.test(f.id)||ids.has(f.id)||!validText(f.label,60)||!materialTypes.includes(f.type)||typeof f.required!=="boolean"||typeof f.help!=="string"||f.help.length>200)return false;
  ids.add(f.id);
  if(nested&&(f.type==="group"||f.type==="registration"))return false;
  if(f.section!==undefined&&(nested||!validText(f.section,40))||f.placeholder!==undefined&&!validText(f.placeholder,100)||f.maxFileMB!==undefined&&(!Number.isInteger(f.maxFileMB)||f.maxFileMB<1||f.maxFileMB>50)||f.fileFormats!==undefined&&(!Array.isArray(f.fileFormats)||!f.fileFormats.length||f.fileFormats.length>12||new Set(f.fileFormats).size!==f.fileFormats.length||!f.fileFormats.every(x=>typeof x==="string"&&/^[a-z0-9]{1,8}$/.test(x))))return false;
  if(["radio","multiple","select"].includes(f.type)&&(!Array.isArray(f.options)||f.options.length<2||f.options.length>20||!f.options.every(o=>validText(o,80))||new Set(f.options).size!==f.options.length))return false;
  if(["image","file"].includes(f.type)&&(!Number.isInteger(f.maxFiles)||f.maxFiles!<1||f.maxFiles!>5))return false;
  return f.type!=="group"||fields(f.children,true);
 });
 return Number.isSafeInteger(v.version)&&v.version>=1&&fields(v.fields,false)&&v.fields.filter(f=>f.type==="registration").length<=1;
}
function validSingle(f:MaterialField,v:unknown,complete:boolean):boolean{
 if(v===undefined||v===""||Array.isArray(v)&&v.length===0)return !complete||!f.required;
 if(f.type==="multiple")return Array.isArray(v)&&v.length<=20&&new Set(v).size===v.length&&v.every(x=>typeof x==="string"&&f.options?.includes(x));
 if(f.type==="file"||f.type==="image")return Array.isArray(v)&&v.length<=(f.maxFiles??1)&&new Set(v).size===v.length&&v.every(x=>typeof x==="string"&&/^DEMO-附件-[1-5]$/.test(x));
 if(typeof v!=="string"||v.length>1000)return false;
 if(!v.trim())return !complete||!f.required;
 if(!complete)return true;
 if(f.type==="radio"||f.type==="select")return !!f.options?.includes(v);
 if(f.type==="number")return /^-?\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v));
 if(f.type==="email")return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
 if(f.type==="phone")return /^[+\d][\d ()-]{5,24}$/.test(v);
 if(f.type==="date")return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
 if(f.type==="registration")return /^[A-Z]{2}(?:-[A-Z0-9]{1,8}){0,2}$/.test(v);
 return true;
}
export function validMaterialAnswers(form:MaterialForm,answers:unknown,complete=true):answers is MaterialAnswers {
 if(!validMaterialForm(form)||!answers||typeof answers!=="object"||Array.isArray(answers))return false;
 const a=answers as MaterialAnswers;
 if(Object.keys(a).some(k=>!form.fields.some(f=>f.id===k)))return false;
 return form.fields.every(f=>{
  const v=a[f.id];
  if(f.type!=="group")return validSingle(f,v,complete);
  if(v===undefined||Array.isArray(v)&&v.length===0)return !complete||!f.required;
  return Array.isArray(v)&&v.length<=10&&v.every(row=>row&&typeof row==="object"&&!Array.isArray(row)&&Object.keys(row).every(k=>f.children?.some(x=>x.id===k))&&f.children!.every(x=>validSingle(x,(row as Record<string,unknown>)[x.id],complete)));
 });
}
export function materialsApproved(m:CustomerMaterials|undefined):boolean {
 return m===undefined||validMaterialForm(m.form)&&m.status==="已审核"&&validMaterialAnswers(m.form,m.answers)&&typeof m.reviewedAt==="string"&&Number.isFinite(Date.parse(m.reviewedAt));
}
export function registrationFromMaterials(form:MaterialForm,answers:MaterialAnswers):string|undefined{
 const f=form.fields.find(x=>x.type==="registration");const v=f&&answers[f.id];
 return typeof v==="string"&&/^[A-Z]{2}(?:-[A-Z0-9]{1,8}){0,2}$/.test(v)?v:undefined;
}
