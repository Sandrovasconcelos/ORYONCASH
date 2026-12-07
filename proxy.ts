import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path=request.nextUrl.pathname;
  const {data:operador}=user?await supabase.rpc('portal_eh_operador'):{data:false};
  function ir(destino:string){const url=request.nextUrl.clone();url.pathname=destino;url.search='';const r=NextResponse.redirect(url);response.cookies.getAll().forEach(c=>r.cookies.set(c));return r;}
  if(path==='/login' && user)return ir(operador?'/dashboard':'/portal');
  if(path.startsWith('/dashboard')||path.startsWith('/api/google')||path.startsWith('/api/despesas')){
    if(!user)return ir('/login');
    if(!operador){if(request.method!=='GET')return NextResponse.json({error:'Acesso restrito.'},{status:403});return ir('/portal');}
  }
  if(path.startsWith('/portal')&&!user)return ir('/login');
  return response;
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/portal/:path*", "/api/google/:path*", "/api/despesas/:path*"],
};
