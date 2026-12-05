import {submitAdminReview} from "@/lib/server/admin-review-decision";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const POST=(request:Request)=>submitAdminReview(request,"supply-publication");
