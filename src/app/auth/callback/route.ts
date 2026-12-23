import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  if (process.env.SPORE_TEST_BACKEND !== 'true' || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.redirect(new URL('/demo/index.html', origin))
  const code = searchParams.get('code')
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      await supabase.rpc('claim_weekly_coins')
      return NextResponse.redirect(new URL('/', origin))
    }
  }
  return NextResponse.redirect(new URL('/auth?confirmation=failed', origin))
}
