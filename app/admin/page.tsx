import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminDashboard from "./dashboard";
export const dynamic="force-dynamic";
export default async function AdminPage(){
 const supabase=await createClient();const {data:{user}}=await (supabase.auth as any).getUser();
 const email=(process.env.ADMIN_OWNER_EMAIL||"").trim().toLowerCase();
 if(!user)redirect("/login?next=/admin");
 if(user.app_metadata?.aura_role!=="owner"||(email&&user.email?.toLowerCase()!==email))redirect("/");
 return <AdminDashboard email={user.email??""}/>;
}

