'use client'
import { createClient } from '@/lib/supabase/client'
import { useState } from 'react'
export function SignOutButton() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  return <>
    <button disabled={busy} className="text-sm text-gray-400" onClick={async () => {
      setBusy(true); setError(false)
      try {
        const {error} = await createClient().auth.signOut()
        if (error) throw error
        window.location.assign('/')
      } catch {
        setError(true); setBusy(false)
      }
    }}>Выйти</button>
    {error && <span role="alert">Не удалось выйти. Повторите.</span>}
  </>
}
