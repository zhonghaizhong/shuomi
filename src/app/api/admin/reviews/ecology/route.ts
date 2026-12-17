import {readAdminReviewQueue} from "@/lib/server/admin-review-queue";
import {submitAdminReview} from "@/lib/server/admin-review-decision";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const GET=(request:Request)=>readAdminReviewQueue(request,"ecology");
export const POST=(request:Request)=>submitAdminReview(request,"ecology");
