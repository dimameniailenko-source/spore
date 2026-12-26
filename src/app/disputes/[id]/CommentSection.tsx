'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import type { Comment } from '@/lib/types'

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'только что'
  if (m < 60) return `${m} мин. назад`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} ч. назад`
  return `${Math.floor(h / 24)} дн. назад`
}

export function CommentSection({
  comments,
  disputeId,
  userId,
}: {
  comments: Comment[]
  disputeId: string
  userId: string | null
}) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) { router.push('/auth'); return }
    if (!text.trim()) return
    setLoading(true)
    setMessage('')
    try {
      const {error: claimError} = await supabase.rpc('claim_weekly_coins')
      if (claimError) {setMessage('Не удалось подготовить профиль.'); return}
      const {error} = await supabase.from('comments').insert({dispute_id: disputeId, text: text.trim()})
      if (error) {setMessage('Не удалось отправить комментарий. Попробуйте снова.'); return}
      setText('')
      router.refresh()
    } catch {setMessage('Не удалось отправить комментарий. Проверьте подключение.')}
    finally {setLoading(false)}
  }

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">
        Комментарии <span className="text-gray-500 text-sm font-normal">({comments.length})</span>
      </h2>

      {userId ? (
        <form onSubmit={handleSubmit} className="mb-5 flex gap-2">
          <input
            maxLength={400} aria-label="Ваш комментарий"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ваш комментарий..."
            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-green-500"
          />
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
          >
            Отправить
          </button>
        </form>
      ) : (
        <p className="text-sm text-gray-500 mb-5">
          <a href="/auth" className="text-green-400 hover:underline">Войдите</a>, чтобы комментировать.
        </p>
      )}

      {message && <p role="alert" className="text-red-400 mb-3">{message}</p>}
      {comments.length === 0 ? (
        <p className="text-gray-500 text-sm text-center py-8">Комментариев нет. Будьте первым!</p>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <div key={c.id} className="bg-gray-900 rounded-lg px-4 py-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-medium text-gray-300">
                  {c.author?.username ?? 'Аноним'}
                </span>
                <span className="text-xs text-gray-600">{timeAgo(c.created_at)}</span>
              </div>
              <p className="text-sm text-gray-300">{c.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
