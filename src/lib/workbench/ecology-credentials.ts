// Service-specific professional credentials, separate from geographic eligibility.
export type CredentialRequirement={id:string;name:string;description:string;expiryRequired:boolean};
export type CredentialPolicy={requirements:CredentialRequirement[]};
export type CredentialEvidence={requirementId:string;demoAttachment:true;expiresOn?:string};
export type CredentialApproval={policy:CredentialPolicy;evidence:CredentialEvidence[];reviewedAt:string};
export function validCredentialPolicy(v:unknown):v is CredentialPolicy{
 if(!v||typeof v!=="object")return false;const p=v as CredentialPolicy;
 return Array.isArray(p.requirements)&&p.requirements.length<=10&&new Set(p.requirements.map(r=>r?.id)).size===p.requirements.length&&p.requirements.every(r=>r&&typeof r.id==="string"&&/^cred-[a-z0-9-]{1,80}$/.test(r.id)&&typeof r.name==="string"&&r.name.trim()===r.name&&r.name.length>0&&r.name.length<=100&&typeof r.description==="string"&&r.description.length<=500&&typeof r.expiryRequired==="boolean");
}
export function credentialEvidenceValid(policy:CredentialPolicy,evidence:unknown,now=Date.now()):evidence is CredentialEvidence[]{
 if(!validCredentialPolicy(policy)||!Array.isArray(evidence)||evidence.length!==policy.requirements.length)return false;
 return policy.requirements.every(r=>{const e=evidence.find(x=>x?.requirementId===r.id);if(!e||e.demoAttachment!==true)return false;
 if(e.expiresOn!==undefined&&e.expiresOn!==""){if(typeof e.expiresOn!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(e.expiresOn))return false;const d=Date.parse(e.expiresOn+"T23:59:59.999Z");if(!Number.isFinite(d)||new Date(d).toISOString().slice(0,10)!==e.expiresOn||d<now)return false;return true}
 return !r.expiryRequired;});
}
export function credentialsReady(policy:CredentialPolicy|undefined,approval:CredentialApproval|undefined,now=Date.now()){
 if(!policy||policy.requirements.length===0)return true;
 return !!approval&&JSON.stringify(policy)===JSON.stringify(approval.policy)&&Number.isFinite(Date.parse(approval.reviewedAt))&&credentialEvidenceValid(policy,approval.evidence,now);
}
