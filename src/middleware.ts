import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (path === '/demo' || path === '/demo/') {
    return NextResponse.redirect(new URL('/demo/index.html', request.url))
  }
  if (path.startsWith('/demo/')) return NextResponse.next()

  if (process.env.SPORE_TEST_BACKEND !== 'true' || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    // The sample application is a genuine offline experience, not a fake auth endpoint.
    const demo = new URL('/demo/index.html', request.url)
    if (path === '/auth') demo.hash = '/enter?next=%2F'
    else if (path === '/disputes/new') demo.hash = '/new'
    else if (/^\/disputes\/[^/]+$/.test(path)) demo.hash = '/d/' + path.split('/').pop()
    else if (path !== '/') return NextResponse.next()
    return NextResponse.redirect(demo)
  }
  return updateSession(request)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
