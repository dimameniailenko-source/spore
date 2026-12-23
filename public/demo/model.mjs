// Browser-local demo domain. Seeded totals are independent of this device's ballot.
export const key = "spore.demo.v1";
export const categories = [
  "Технологии",
  "Спорт",
  "Развлечения",
  "Другое",
  "Политика",
  "Финансы",
];
const seeds = [
  [
    "city",
    "Технологии",
    "Появится ли беспилотное такси в центре города этим летом?",
    "Город собирается открыть первую пилотную зону. Что победит: готовая технология или сложность запуска?",
    "Редакция Spore",
    34,
    21,
    6,
  ],
  [
    "match",
    "Спорт",
    "Забьёт ли академия больше мячей, чем основа, в товарищеском матче?",
    "В субботу состоится открытая игра клуба. Считаем только голы в основное время.",
    "Маша",
    18,
    24,
    3,
  ],
  [
    "indie",
    "Развлечения",
    "Выберет ли киноклуб независимый фильм на следующий показ?",
    "В финальном голосовании остались студийная комедия и фестивальная драма.",
    "Тимур",
    26,
    12,
    9,
  ],
  [
    "library",
    "Другое",
    "Продлит ли библиотека вечерние часы до десяти?",
    "Пилотный месяц завершён. Опрос читателей уже закрыт.",
    "Редакция Spore",
    30,
    9,
    -2,
  ],
];
export function fresh(now = Date.now()) {
  return {
    version: 1,
    profile: null,
    active: false,
    votes: {},
    items: seeds.map(
      ([id, category, question, detail, author, yes, no, days]) => ({
        id,
        category,
        question,
        detail,
        author,
        yes,
        no,
        close: now + days * 86400000,
        comments:
          id === "city"
            ? [
                {
                  author: "Аня",
                  body: "Я бы следила за разрешением на запуск, а не только за тестами.",
                  at: now - 86400000,
                },
              ]
            : [],
      }),
    ),
  };
}
export function valid(s) {
  return (
    s?.version === 1 &&
    Array.isArray(s.items) &&
    s.items.length > 0 &&
    s.items.every(
      (d) =>
        d &&
        typeof d.id === "string" &&
        typeof d.question === "string" &&
        typeof d.author === "string" &&
        categories.includes(d.category) &&
        typeof d.detail === "string" &&
        Number.isFinite(d.close) &&
        Number.isSafeInteger(d.yes) &&
        d.yes >= 0 &&
        Number.isSafeInteger(d.no) &&
        d.no >= 0 &&
        Array.isArray(d.comments) &&
        d.comments.every(
          (c) =>
            c &&
            typeof c.author === "string" &&
            typeof c.body === "string" &&
            Number.isFinite(c.at),
        ),
    ) &&
    (s.profile === null || typeof s.profile === "string") &&
    typeof s.active === "boolean" &&
    (!s.active || !!s.profile) &&
    !!s.votes &&
    typeof s.votes === "object" &&
    !Array.isArray(s.votes) &&
    Object.values(s.votes).every((v) => v === "yes" || v === "no")
  );
}
function field(value, min, max, message) {
  const s = String(value ?? "").trim();
  if (s.length < min || s.length > max) throw Error(message);
  return s;
}
export function apply(old, action, now = Date.now()) {
  const s = structuredClone(old);
  if (action.type === "enter") {
    s.profile =
      s.profile ||
      field(action.name, 2, 24, "Введите имя: от 2 до 24 символов.");
    s.active = true;
    return s;
  }
  if (action.type === "leave") {
    s.active = false;
    return s;
  }
  if (!s.active) throw Error("Сначала войдите в демопрофиль.");
  if (action.type === "create") {
    const question = field(
      action.question,
      10,
      160,
      "Вопрос должен содержать от 10 до 160 символов.",
    );
    const detail = field(
      action.detail,
      0,
      500,
      "Уточнение не должно превышать 500 символов.",
    );
    if (!categories.includes(action.category))
      throw Error("Выберите категорию.");
    if (!Number.isFinite(action.close) || action.close <= now)
      throw Error("Выберите будущую дату закрытия.");
    if (
      !/^[a-zA-Z0-9-]+$/.test(action.id) ||
      s.items.some((d) => d.id === action.id)
    )
      throw Error("Некорректный идентификатор.");
    s.items.unshift({
      id: action.id,
      question,
      detail,
      category: action.category,
      close: action.close,
      author: s.profile,
      yes: 0,
      no: 0,
      comments: [],
    });
    return s;
  }
  const d = s.items.find((x) => x.id === action.id);
  if (!d) throw Error("Спор не найден.");
  if (action.type === "vote") {
    if (d.close <= now) throw Error("Голосование уже закрыто.");
    if (s.votes[d.id]) throw Error("Ваш голос уже учтён.");
    if (!["yes", "no"].includes(action.side))
      throw Error("Выберите «Да» или «Нет».");
    s.votes[d.id] = action.side;
    d[action.side]++;
    return s;
  }
  if (action.type === "comment") {
    const body = field(
      action.body,
      1,
      400,
      "Комментарий должен содержать от 1 до 400 символов.",
    );
    d.comments.unshift({ author: s.profile, body, at: now });
    return s;
  }
  throw Error("Неизвестное действие.");
}
export function percent(d) {
  const t = d.yes + d.no;
  return t ? Math.round((d.yes / t) * 100) : null;
}
export function read(storage) {
  const raw = storage.getItem(key);
  if (!raw) return fresh();
  const s = JSON.parse(raw);
  if (!valid(s)) throw Error("Повреждены локальные демоданные.");
  return s;
}
