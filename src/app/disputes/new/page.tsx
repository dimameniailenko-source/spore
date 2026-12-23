'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { methods, sources, safeLink, type ResolutionMethod } from '@/lib/criterion'
import { CATEGORIES } from '@/lib/types'

export default function NewDisputePage() {
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [closesAt, setClosesAt] = useState('')
  const [criterion, setCriterion] = useState('')
  const [method, setMethod] = useState<ResolutionMethod | ''>('')
  const [source, setSource] = useState('')
  const [link, setLink] = useState('')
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
    const sourceValue = method === 'source' ? source.trim() : null
    const linkValue = method === 'link' ? safeLink(link.trim()) : null
    if (criterion.trim().length < 10 || criterion.trim().length > 800 || !method || !Object.hasOwn(methods,method) || (method === 'source' && (!sourceValue || sourceValue.length < 2 || sourceValue.length > 120)) || (method === 'link' && !linkValue)) {
      setError('Укажите критерий победы и корректный способ проверки.')
      setLoading(false)
      return
    }
    const { error: claimError } = await supabase.rpc('claim_weekly_coins')
    if (claimError) { setError('Не удалось подготовить профиль. Попробуйте снова.'); setLoading(false); return }
    const { data, error: insertError } = await supabase
      .from('disputes')
      .insert({
        question: question.trim(),
        victory_criterion: criterion.trim(),
        resolution_method: method,
        resolution_source: sourceValue,
        resolution_url: linkValue,
        category,
        closes_at: new Date(closesAt).toISOString(),
      })
      .select()
      .single()

    if (insertError) {
      setError(insertError.message==='CRITERION_REQUIRED' ? 'Обновите страницу и укажите критерий победы.' : 'Не удалось создать спор. Проверьте подключение и повторите.')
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

        <fieldset className="border border-gray-700 rounded-lg p-4 space-y-3">
          <legend className="font-semibold">Критерий победы</legend>
          <label className="block text-sm text-gray-300">Что означает «Да», а что — «Нет»?
            <textarea required minLength={10} maxLength={800} value={criterion} onChange={e => setCriterion(e.target.value)} className="block w-full bg-gray-900 border border-gray-700 rounded-lg p-2 mt-1" placeholder="Например: Да, если на официальном сайте турнира клуб указан победителем финала до даты закрытия. Иначе — Нет." />
          </label>
          <label className="block text-sm text-gray-300">Как проверяем результат
            <select required value={method} onChange={e => setMethod(e.target.value as ResolutionMethod | '')} className="block w-full bg-gray-900 border border-gray-700 rounded-lg p-2 mt-1"><option value="">Выберите способ</option>{Object.entries(methods).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>
          </label>
          {method==='source' && <label className="block text-sm">Выберите или укажите источник<input required minLength={2} maxLength={120} list="sources" value={source} onChange={e=>setSource(e.target.value)} className="block w-full bg-gray-900 border border-gray-700 rounded-lg p-2 mt-1" /><datalist id="sources">{sources.map(s=><option key={s} value={s}/>)}</datalist></label>}
          {method==='link' && <label className="block text-sm">Ссылка на источник<input required type="url" maxLength={1000} value={link} onChange={e=>setLink(e.target.value)} className="block w-full bg-gray-900 border border-gray-700 rounded-lg p-2 mt-1" /></label>}
          {method==='mutual' && <p className="text-sm text-gray-400">Участники договариваются по этому критерию. Автоматического судьи сейчас нет.</p>}
          <p className="text-sm text-gray-400">После создания изменить правило нельзя.</p>
        </fieldset>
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
