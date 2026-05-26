'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { User as AppUser } from '@/lib/types'

export function Header() {
  const [user, setUser] = useState<AppUser | null>(null)
  const supabase = createClient()

  useEffect(() => {
    const loadUser = async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) return
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('id', authUser.id)
        .single()
      setUser(data)
    }
    loadUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      loadUser()
    })
    return () => subscription.unsubscribe()
  }, [])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    window.location.href = '/'
  }

  return (
    <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold text-green-400 tracking-tight">
          Spore
        </Link>
        <nav className="flex items-center gap-4">
          {user ? (
            <>
              <Link
                href="/disputes/new"
                className="text-sm bg-green-500 hover:bg-green-400 text-black font-semibold px-3 py-1.5 rounded-lg transition-colors"
              >
                + Спор
              </Link>
              <span className="text-sm text-gray-400">
                <span className="text-yellow-400 font-semibold">{user.balance}</span> монет
              </span>
              <span className="text-sm text-gray-300">{user.username}</span>
              <button
                onClick={handleSignOut}
                className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
              >
                Выйти
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="text-sm bg-green-500 hover:bg-green-400 text-black font-semibold px-3 py-1.5 rounded-lg transition-colors"
            >
              Войти
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}
