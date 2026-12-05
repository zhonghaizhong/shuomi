import {readAdminReviewDetail} from "@/lib/server/admin-review-detail";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const GET=(request:Request)=>readAdminReviewDetail(request,"publication","releases");
