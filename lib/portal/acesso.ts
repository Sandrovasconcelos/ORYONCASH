import { createClient } from '@/lib/supabase/server';
export async function contextoPortal() {
  const db = await createClient();
  const {data: {user}} = await db.auth.getUser();
  if (!user) return {db, autorizado:false};
  const {data, error} = await db.rpc('portal_eh_operador');
  return {db, autorizado:!error && data === true};
}
