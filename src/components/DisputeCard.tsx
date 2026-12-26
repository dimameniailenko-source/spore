import { DisputeAgreement } from './DisputeAgreement'
import Link from 'next/link'
import type { Dispute } from '@/lib/types'

function VoteBar({ yes, no }: { yes: number; no: number }) {
  const total = yes + no
  if (total === 0) return <p className="mt-3 text-xs text-gray-400">Пока нет голосов</p>
  const yesPct = total === 0 ? 50 : Math.round((yes / total) * 100)
  const noPct = 100 - yesPct

  return (
    <div className="mt-3">
      <div className="flex h-2 rounded-full overflow-hidden bg-gray-800">
        <div
          className="bg-green-500 transition-all"
          style={{ width: `${yesPct}%` }}
        />
        <div
          className="bg-red-500 transition-all"
          style={{ width: `${noPct}%` }}
        />
      </div>
      <div className="flex justify-between mt-1 text-xs text-gray-400">
        <span className="text-green-400 font-medium">Да {yesPct}%</span>
        <span className="text-red-400 font-medium">Нет {noPct}%</span>
      </div>
    </div>
  )
}

export function DisputeCard({ dispute }: { dispute: Dispute }) {
  const total = dispute.yes_count + dispute.no_count
  const closesAt = new Date(dispute.closes_at)
  const isExpired = closesAt < new Date()
  const daysLeft = Math.max(0, Math.ceil((closesAt.getTime() - Date.now()) / 86400000))

  return (
    <Link href={`/disputes/${dispute.id}`}>
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 hover:border-gray-600 transition-colors cursor-pointer">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">
            {dispute.category}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${
            isExpired
              ? 'bg-gray-800 text-gray-500'
              : 'bg-green-950 text-green-400'
          }`}>
            {dispute.outcome === 'cancelled' ? 'Отменён' : dispute.outcome ? 'Итог подтверждён' : isExpired ? 'Ждём итог' : `${daysLeft}д.`}
          </span>
        </div>
        <p className="mt-2 font-medium text-gray-100 leading-snug line-clamp-2">
          {dispute.question}
        </p>
        <DisputeAgreement dispute={dispute} compact />
        <VoteBar yes={dispute.yes_count} no={dispute.no_count} />
        <div className="mt-2 flex items-center gap-1 text-xs text-gray-500">
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9 12H1l8-8 8 8h-8v8H9v-8z" />
          </svg>
          {total} участник{total === 1 ? '' : total < 5 ? 'а' : 'ов'}
        </div>
      </div>
    </Link>
  )
}
