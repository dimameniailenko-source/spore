export type User = {
  id: string
  username: string
  balance: number
}

export type Dispute = {
  id: string
  question: string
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
