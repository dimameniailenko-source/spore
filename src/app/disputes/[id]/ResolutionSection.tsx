'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
import {safeLink} from '@/lib/criterion'
import type {Dispute} from '@/lib/types'
import {createClient} from '@/lib/supabase/client'
import {actionError} from '@/lib/supabase/errors'
const reasons:Record<string,string>={manual_cancel:'Спор отменён модератором',no_votes:'Нет голосов',no_winners:'Нет голосов на победившей стороне',legacy:'Старый спор без согласованного критерия'}
export function ResolutionSection({dispute:d,credit,creditError,moderator,userId,voted}:{dispute:Dispute,credit:{stake:number,credited:number}|null,creditError:boolean,moderator:boolean,userId:string,voted:boolean}){
 const router=useRouter()
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const isOpen=!d.outcome&&new Date(d.closes_at)>new Date()
 const field='block w-full bg-gray-900 rounded-lg border border-gray-700 p-2 mt-1'
 const pool=(Number(d.yes_count)+Number(d.no_count))*50
 const payout=(n:number)=>{if(!n)return 'Возврат участникам';const lo=Math.floor(pool/n),hi=Math.ceil(pool/n);return (lo===hi?String(lo):lo+'–'+hi)+' за голос'}
 const projected=<div className="text-sm bg-gray-900 border border-gray-700 rounded-xl p-4 mb-4"><b>Общий банк: {pool} виртуальных монет</b><p>Если победит «Да»: {payout(Number(d.yes_count))} · «Нет»: {payout(Number(d.no_count))}</p><p className="text-gray-400">Предварительный расчёт. Итог определяет независимый модератор, а не количество голосов.</p></div>
 if(d.outcome){
  const ev=safeLink(d.settlement_evidence_url),net=credit?Number(credit.credited)-Number(credit.stake):null
  return <section className="bg-gray-900 border border-gray-700 rounded-xl p-4 mb-6 space-y-3"><h2 className="font-bold text-lg">{d.outcome==='cancelled'?'Спор отменён':'Итог подтверждён: '+(d.outcome==='yes'?'Да':'Нет')}</h2><p className="text-gray-400">{reasons[d.settlement_reason??'']}</p><p className="whitespace-pre-wrap break-words">{d.settlement_explanation}</p>{ev&&<a href={ev} target="_blank" rel="noopener noreferrer" className="text-green-400 underline break-all">Доказательство: {ev}</a>}<p>Распределено: {d.settlement_pool} виртуальных монет</p>{creditError?<p role="alert">Не удалось загрузить личный результат.</p>:credit?<p className="font-semibold">Начислено вам: {credit.credited} · Чистый результат: {net!==null&&net>=0?'+':''}{net} монет</p>:<p>Вы не участвовали в голосовании.</p>}</section>
 }
 if(isOpen)return projected
 if(!moderator||d.author_id===userId||voted)return <>{projected}<section className="rounded-xl bg-gray-900 p-4 mb-6"><h2 className="font-bold">Голосование закрыто · ждём итог</h2><p className="text-gray-400">{moderator?'Вы участвовали в этом споре; его разрешит другой модератор.':'Независимый модератор проверит зафиксированный критерий.'}</p></section></>
 const settle=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(busy)return;setBusy(true);setError('')
  const form=new FormData(e.currentTarget),result=String(form.get('result')),explanation=String(form.get('explanation')).trim(),raw=String(form.get('evidence')).trim(),evidence=raw?safeLink(raw):null
  if(raw&&!evidence){setError('Укажите корректную ссылку HTTP(S).');setBusy(false);return}
  try {const {error}=await createClient().rpc('settle_dispute',{p_dispute_id:d.id,p_result:result,p_explanation:explanation,p_evidence_url:evidence});if(error){setError(actionError(error.message));if(error.message==='ALREADY_SETTLED')router.refresh();return}router.refresh()}
  catch{setError('Не удалось проверить результат. Обновите спор.')}finally{setBusy(false)}
 }
 return <>{projected}<section className="rounded-xl bg-gray-900 border border-gray-700 p-4 mb-6"><h2 className="font-bold text-lg">Решение модератора</h2><p className="text-gray-400 text-sm my-2">Проверьте критерий. Итог окончателен; монеты распределятся автоматически. Голоса не определяют победителя.</p>{!d.victory_criterion&&<p className="text-yellow-400">Старый спор: только отмена с возвратом.</p>}<form onSubmit={settle} className="space-y-4"><label className="block">Итог<select name="result" className={field} required defaultValue=""><option value="">Выберите итог</option>{d.victory_criterion&&<><option value="yes">Да</option><option value="no">Нет</option></>}<option value="cancelled">Отменить и вернуть монеты</option></select></label><label className="block">Обоснование решения<textarea name="explanation" required minLength={10} maxLength={1000} className={field}/></label><label className="block">Ссылка на доказательство<input name="evidence" type="url" maxLength={1000} className={field}/></label><p className="text-sm text-gray-400">Для победителя по источнику или ссылке приложите доказательство. Если победителей нет, все участники получат свои монеты обратно.</p><label className="block"><input type="checkbox" required className="mr-2"/>Подтверждаю окончательное решение и распределение виртуальных монет</label>{error&&<p role="alert" className="text-red-400">{error}</p>}<button disabled={busy} className="bg-green-500 disabled:opacity-50 rounded-lg py-2 px-4 font-bold text-black">Зафиксировать итог</button></form></section></>
}
