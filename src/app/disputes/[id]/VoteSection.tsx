'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import type { Dispute, Vote } from '@/lib/types'

const VOTE_AMOUNT = 50

export function VoteSection({
  dispute,
  existingVote,
  userBalance,
  userId,
}: {
  dispute: Dispute
  existingVote: Vote | null
  userBalance: number | null
  userId: string | null
}) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const router = useRouter()
  const supabase = createClient()

  const total = dispute.yes_count + dispute.no_count
  const yesPct = total === 0 ? 50 : Math.round((dispute.yes_count / total) * 100)
  const noPct = 100 - yesPct

  const isExpired = new Date(dispute.closes_at) < new Date()

  const handleVote = async (side: 'yes' | 'no') => {
    if (!userId) {
      router.push('/auth')
      return
    }
    if (existingVote) {
      setMessage('Вы уже проголосовали в этом споре.')
      return
    }
    if (userBalance !== null && userBalance < VOTE_AMOUNT) {
      setMessage('Недостаточно монет.')
      return
    }
    setLoading(true)
    setMessage('')

    // Insert vote
    const { error: voteError } = await supabase.from('votes').insert({
      user_id: userId,
      dispute_id: dispute.id,
      side,
      amount: VOTE_AMOUNT,
    })
    if (voteError) { setMessage(voteError.message); setLoading(false); return }

    // Decrement balance
    const { error: balanceError } = await supabase
      .from('users')
      .update({ balance: (userBalance ?? 0) - VOTE_AMOUNT })
      .eq('id', userId)
    if (balanceError) { setMessage(balanceError.message); setLoading(false); return }

    // Update dispute counts
    const field = side === 'yes' ? 'yes_count' : 'no_count'
    const newVal = side === 'yes' ? dispute.yes_count + 1 : dispute.no_count + 1
    await supabase.from('disputes').update({ [field]: newVal }).eq('id', dispute.id)

    router.refresh()
    setLoading(false)
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 mb-6">
      {/* Bar */}
      <div className="flex h-3 rounded-full overflow-hidden bg-gray-800 mb-2">
        <div className="bg-green-500 transition-all" style={{ width: `${yesPct}%` }} />
        <div className="bg-red-500 transition-all" style={{ width: `${noPct}%` }} />
      </div>
      <div className="flex justify-between text-sm mb-5">
        <span className="text-green-400 font-semibold">Да {yesPct}% · {dispute.yes_count} чел.</span>
        <span className="text-red-400 font-semibold">{dispute.no_count} чел. · {noPct}% Нет</span>
      </div>

      {isExpired ? (
        <p className="text-center text-gray-500 text-sm">Спор закрыт</p>
      ) : existingVote ? (
        <p className="text-center text-gray-400 text-sm">
          Вы проголосовали{' '}
          <span className={existingVote.side === 'yes' ? 'text-green-400 font-semibold' : 'text-red-400 font-semibold'}>
            {existingVote.side === 'yes' ? 'Да' : 'Нет'}
          </span>
          {' '}(-{VOTE_AMOUNT} монет)
        </p>
      ) : (
        <div className="flex gap-3">
          <button
            onClick={() => handleVote('yes')}
            disabled={loading}
            className="flex-1 bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-400 font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50"
          >
            Да — {VOTE_AMOUNT} монет
          </button>
          <button
            onClick={() => handleVote('no')}
            disabled={loading}
            className="flex-1 bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-400 font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50"
          >
            Нет — {VOTE_AMOUNT} монет
          </button>
        </div>
      )}
      {message && (
        <p className="text-center text-sm text-yellow-400 mt-3">{message}</p>
      )}
    </div>
  )
}
