export function actionError(message: string) {
  const errors: Record<string, string> = {
    AUTH_REQUIRED: 'Войдите в аккаунт.',
    DISPUTE_NOT_FOUND: 'Спор не найден.',
    DISPUTE_CLOSED: 'Голосование закрыто.',
    ALREADY_VOTED: 'Вы уже проголосовали.',
    INSUFFICIENT_COINS: 'Недостаточно виртуальных монет.',
    INVALID_SIDE: 'Выберите «Да» или «Нет».',
  }
  return errors[message] ?? 'Не удалось выполнить действие. Проверьте подключение и повторите.'
}
