import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { SignOutButton } from './SignOutButton'

export async function Header() {
  if (process.env.SPORE_TEST_BACKEND !== 'true' || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: balance, error } = user ? await supabase.rpc('claim_weekly_coins') : { data: null, error: null }
  return (
    <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-xl font-bold text-green-400">Spore <span className="text-gray-400 text-xs">TEST</span></Link>
        <nav className="flex flex-wrap items-center gap-3">
          {user ? <>
            <Link href="/disputes/new" className="text-sm bg-green-500 text-black font-semibold px-3 py-1.5 rounded-lg">+ Спор</Link>
            {error ? <span role="alert" className="text-sm text-yellow-400">Баланс недоступен</span> :
              <span className="text-sm text-gray-300"><b className="text-yellow-400">{balance}</b> виртуальных монет</span>}
            <SignOutButton />
          </> : <Link href="/auth" className="bg-green-500 text-black rounded-lg px-3 py-1.5 font-semibold">Войти</Link>}
        </nav>
      </div>
      <p className="text-center text-xs text-gray-400 pb-2 px-4">+100 бесплатных монет при первом входе / использовании за неделю (UTC). Без денежной ценности.</p>
    </header>
  )
}
