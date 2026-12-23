'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { CATEGORIES } from '@/lib/types'

export default function NewDisputePage() {
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [closesAt, setClosesAt] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/auth')
      setLoading(false)
      return
    }

    if (question.trim().length < 10 || question.trim().length > 160 || !CATEGORIES.includes(category) || !(new Date(closesAt).getTime() > Date.now())) {
      setError('Проверьте вопрос, категорию и будущую дату.')
      setLoading(false)
      return
    }
    const { error: claimError } = await supabase.rpc('claim_weekly_coins')
    if (claimError) { setError('Не удалось подготовить профиль. Попробуйте снова.'); setLoading(false); return }
    const { data, error: insertError } = await supabase
      .from('disputes')
      .insert({
        question: question.trim(),
        category,
        closes_at: new Date(closesAt).toISOString(),
      })
      .select()
      .single()

    if (insertError) {
      setError('Не удалось создать спор. Проверьте подключение и повторите.')
      setLoading(false)
      return
    }

    router.push(`/disputes/${data.id}`)
  }

  // Min date: tomorrow
  const minDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + 60000).toISOString().slice(0, 16)

  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-bold mb-6">Новый спор</h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Вопрос</label>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
            minLength={10} maxLength={160}
            rows={3}
            placeholder="Биткоин достигнет $200k до конца 2025 года?"
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-green-500 resize-none"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Категория</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-green-500"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Дата закрытия</label>
          <input
            type="datetime-local"
            value={closesAt}
            onChange={(e) => setClosesAt(e.target.value)}
            min={minDate}
            required
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-green-500"
          />
        </div>

        {error && (
          <p className="text-sm text-red-400 bg-red-400/10 rounded-lg px-3 py-2">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-semibold py-2.5 rounded-lg transition-colors"
        >
          {loading ? 'Создание...' : 'Создать спор'}
        </button>
      </form>
    </div>
  )
}
