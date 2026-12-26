export function actionError(message: string) {
  const errors: Record<string, string> = {
    AUTH_REQUIRED: 'Войдите в аккаунт.',
    DISPUTE_NOT_FOUND: 'Спор не найден.',
    DISPUTE_CLOSED: 'Голосование закрыто.',
    ALREADY_VOTED: 'Вы уже проголосовали.',
    INSUFFICIENT_COINS: 'Недостаточно виртуальных монет.',
    MODERATOR_REQUIRED: 'Только назначенный модератор может подтвердить итог.',
    MODERATOR_CONFLICT: 'Модератор не может разрешить свой спор или спор, в котором голосовал.',
    ALREADY_SETTLED: 'Итог уже зафиксирован.',
    SETTLEMENT_TOO_EARLY: 'Дождитесь окончания голосования.',
    INVALID_OUTCOME: 'Выберите итог.',
    EXPLANATION_REQUIRED: 'Опишите обоснование (10–1000 символов).',
    INVALID_EVIDENCE: 'Укажите ссылку HTTP(S).',
    EVIDENCE_REQUIRED: 'Для подтверждения результата нужна ссылка на доказательство.',
    LEGACY_CANCEL_ONLY: 'Старый спор без критерия можно только отменить.',
    INVALID_SIDE: 'Выберите «Да» или «Нет».',
  }
  return errors[message] ?? 'Не удалось выполнить действие. Проверьте подключение и повторите.'
}
