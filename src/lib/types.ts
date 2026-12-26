import type { ResolutionMethod } from './criterion'

export type User = {
  id: string
  username: string
  balance: number
}

export type Dispute = {
  id: string
  question: string
  victory_criterion?: string | null
  resolution_method?: ResolutionMethod | null
  resolution_source?: string | null
  resolution_url?: string | null
  outcome?: "yes" | "no" | "cancelled" | null
  settled_at?: string | null
  settlement_explanation?: string | null
  settlement_evidence_url?: string | null
  settlement_reason?: string | null
  settlement_pool?: number | null
  settlement_winners?: number | null
  category: string
  closes_at: string
  author_id: string
  yes_count: number
  no_count: number
  created_at: string
  author?: User
}

export type Vote = {
  id: string
  user_id: string
  dispute_id: string
  side: 'yes' | 'no'
  amount: number
  created_at: string
}

export type Comment = {
  id: string
  user_id: string
  dispute_id: string
  text: string
  created_at: string
  author?: User
}

export const CATEGORIES = [
  'Политика',
  'Спорт',
  'Технологии',
  'Финансы',
  'Развлечения',
  'Другое',
]
