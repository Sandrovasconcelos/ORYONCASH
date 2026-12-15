import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardShell } from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const {data:operador}=await supabase.rpc('portal_eh_operador');
  if(!operador)redirect('/portal');
  return <DashboardShell usuario={user.user_metadata?.full_name || user.email || "Minha conta"}>{children}</DashboardShell>;
}
