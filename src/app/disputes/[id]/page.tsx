import { DisputeAgreement } from '@/components/DisputeAgreement'
import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { ResolutionSection } from './ResolutionSection'
import { VoteSection } from './VoteSection'
import { CommentSection } from './CommentSection'
import { ShareButton } from './ShareButton'
import type { Dispute, Vote, Comment } from '@/lib/types'

export const revalidate = 0

export default async function DisputePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: dispute }, { data: { user: authUser } }] = await Promise.all([
    supabase
      .from('disputes')
      .select('*, author:users(username)')
      .eq('id', id)
      .single(),
    supabase.auth.getUser(),
  ])

  if (!authUser) redirect('/auth')
  if (!dispute) notFound()

  const [{ data: existingVote }, { data: comments, error: commentsError }] = await Promise.all([
    authUser
      ? supabase
          .from('votes')
          .select('*')
          .eq('user_id', authUser.id)
          .eq('dispute_id', id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('comments')
      .select('*, author:users(username)')
      .eq('dispute_id', id)
      .order('created_at', { ascending: false }),
  ])

  const { data: moderator } = await supabase.rpc('is_moderator')
  const { data: credit, error: creditError } = dispute.outcome ? await supabase.from('settlement_credits').select('stake,credited').eq('dispute_id',id).eq('user_id',authUser.id).maybeSingle() : {data:null,error:null}
  const closesAt = new Date(dispute.closes_at)
  const isExpired = closesAt < new Date()

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">
            {dispute.category}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${
            isExpired ? 'bg-gray-800 text-gray-500' : 'bg-green-950 text-green-400'
          }`}>
            {dispute.outcome === 'cancelled' ? 'Отменён' : dispute.outcome ? 'Итог подтверждён' : isExpired
              ? 'Голосование закрыто · ждём итог'
              : `до ${closesAt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}`}
          </span>
        </div>
        <h1 className="text-xl font-bold leading-snug mb-2">{dispute.question}</h1>
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Автор: <span className="text-gray-400">{(dispute as unknown as Dispute & { author: { username: string } }).author?.username}</span>
          </p>
          <ShareButton disputeId={id} />
        </div>
      </div>

      <DisputeAgreement dispute={dispute as unknown as Dispute} />
      <VoteSection
        dispute={dispute as unknown as Dispute}
        existingVote={existingVote as Vote | null}
        userId={authUser?.id ?? null}
      />

      <ResolutionSection dispute={dispute as unknown as Dispute} credit={credit} creditError={!!creditError} moderator={moderator===true} userId={authUser.id} voted={!!existingVote} />
      {commentsError && <p role="alert">Не удалось загрузить комментарии.</p>}
      <CommentSection
        comments={(comments ?? []) as unknown as Comment[]}
        disputeId={id}
        userId={authUser?.id ?? null}
      />
    </div>
  )
}
