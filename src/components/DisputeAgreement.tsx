import { methods, safeLink } from '@/lib/criterion'
import type { Dispute } from '@/lib/types'
export function DisputeAgreement({ dispute, compact = false }: { dispute: Dispute; compact?: boolean }) {
  const {victory_criterion, resolution_method, resolution_source, resolution_url} = dispute
  if (!victory_criterion || !resolution_method || !Object.hasOwn(methods, resolution_method))
    return <p className="text-sm text-gray-400 border-l-2 border-gray-500 px-3 py-2 my-3">Критерий не задан · старый спор</p>
  const link = safeLink(resolution_url)
  return <section className="border border-gray-700 border-l-4 border-l-green-400 rounded-lg px-3 py-3 my-4 bg-gray-900">
    {!compact && <h2 className="font-semibold mb-2">Критерий победы</h2>}
    <p className="text-sm text-gray-400">{methods[resolution_method]}
      {!compact && <> · {resolution_method === 'source' ? resolution_source : resolution_method === 'link' ? (link ? <a href={link} target="_blank" rel="noopener noreferrer" className="text-green-400 underline break-all">{link}</a> : 'Некорректная ссылка') : 'Участники сами договариваются по этому критерию'}</>}
    </p>
    <p className={'text-sm whitespace-pre-wrap break-words mt-1 ' + (compact ? 'line-clamp-2' : '')}>{victory_criterion}</p>
    {!compact && <p className="text-xs text-gray-400 mt-2">Правило зафиксировано при создании спора и не меняется.</p>}
  </section>
}
