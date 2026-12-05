import {readAdminEcologyAfterSale} from "@/lib/server/admin-ecology-aftersale";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const GET=(request:Request)=>readAdminEcologyAfterSale(request,"financial");
