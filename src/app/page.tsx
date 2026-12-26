import { createClient } from '@/lib/supabase/server'
import { DisputeCard } from '@/components/DisputeCard'
import type { Dispute } from '@/lib/types'

export const revalidate = 0

const CATEGORIES = ['Все', 'Политика', 'Спорт', 'Технологии', 'Финансы', 'Развлечения', 'Другое']

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category } = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return <section className="space-y-4"><h1 className="text-3xl font-bold">Spore — тестовая лента</h1><p>Войдите в тестовый аккаунт, чтобы открыть общие споры.</p><a href="/auth" className="block text-green-400 underline">Войти</a><a href="/demo/index.html" className="block text-green-400 underline">Попробовать автономное демо</a></section>
  let query = supabase
    .from('disputes')
    .select('*, author:users(username)')
    .order('created_at', { ascending: false })

  if (category && category !== 'Все') {
    query = query.eq('category', category)
  }

  const { data: disputes, error } = await query

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Споры</h1>
        <a href="/demo/index.html" className="text-sm text-green-400 underline">Попробовать демо</a>
      </div>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <a
            key={cat}
            href={cat === 'Все' ? '/' : `/?category=${encodeURIComponent(cat)}`}
            className={`text-sm px-3 py-1.5 rounded-full whitespace-nowrap transition-colors ${
              (cat === 'Все' && !category) || category === cat
                ? 'bg-green-500 text-black font-semibold'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            {cat}
          </a>
        ))}
      </div>

      {error ? (
        <p role="alert" className="p-6 rounded-xl bg-gray-900">Не удалось загрузить ленту. <a className="text-green-400 underline" href={category ? `/?category=${encodeURIComponent(category)}` : "/"}>Повторить</a></p>
      ) : !disputes || disputes.length === 0 ? (
        <div className="text-center text-gray-500 py-20">
          Споров пока нет.{' '}
          <a href="/disputes/new" className="text-green-400 hover:underline">
            Создайте первый!
          </a>
        </div>
      ) : (
        <div className="grid gap-3">
          {disputes.map((d) => (
            <DisputeCard key={d.id} dispute={d as unknown as Dispute} />
          ))}
        </div>
      )}
    </div>
  )
}
