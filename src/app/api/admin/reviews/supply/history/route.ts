import {readAdminReviewQueue} from "@/lib/server/admin-review-queue";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const GET=(request:Request)=>readAdminReviewQueue(request,"history");
