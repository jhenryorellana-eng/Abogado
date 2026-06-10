import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Sesión + gating por rol:
 *   /            → login (si ya hay sesión, redirige según rol)
 *   /abogado/*   → role='abogado'
 *   /admin/*     → role='admin'
 *   /api/*       → la salta (cada endpoint autoriza por su cuenta)
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const { data: { user } } = await supabase.auth.getUser()
  const pathname = request.nextUrl.pathname

  if (pathname.startsWith('/api/')) return response

  async function roleOf(): Promise<string | null> {
    if (!user) return null
    const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    return data?.role ?? null
  }

  // Página de login (raíz)
  if (pathname === '/') {
    if (user) {
      const role = await roleOf()
      const dest = role === 'admin' ? '/admin' : '/abogado'
      return NextResponse.redirect(new URL(dest, request.url))
    }
    return response
  }

  // Rutas protegidas
  if (!user) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  if (pathname.startsWith('/abogado')) {
    const role = await roleOf()
    if (role !== 'abogado') {
      return NextResponse.redirect(new URL(role === 'admin' ? '/admin' : '/', request.url))
    }
  }

  if (pathname.startsWith('/admin')) {
    const role = await roleOf()
    if (role !== 'admin') {
      return NextResponse.redirect(new URL(role === 'abogado' ? '/abogado' : '/', request.url))
    }
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)'],
}
