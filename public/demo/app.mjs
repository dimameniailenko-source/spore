import { apply, categories, fresh, key, percent, read } from "./model.mjs";
const main = document.querySelector("#app"),
  nav = document.querySelector("#nav"),
  toast = document.querySelector("#toast");
let s,
  storage,
  storageNotice = "",
  filter = "Все",
  timer;
try {
  storage = window.localStorage;
  s = read(storage);
} catch {
  storage = null;
  s = fresh();
  storageNotice =
    "Хранилище недоступно или повреждено. Старые данные не изменены; эта сессия хранится только до закрытия страницы.";
}
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeId = (x) => encodeURIComponent(x);
const fmt = (x) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(x);
const active = (d) => d.close > Date.now();
const nextRoute = () => {
  const p = location.hash.slice(1);
  return /^\/(?:new|d\/[a-zA-Z0-9-]+)?$/.test(p) ? p : "/";
};
function say(msg) {
  clearTimeout(timer);
  toast.textContent = msg;
  timer = setTimeout(() => (toast.textContent = ""), 3500);
}
function go(p) {
  if (location.hash === "#" + p) {
    render();
    return;
  }
  location.hash = p;
}
function commit(a) {
  // Re-read before every write so sequential actions from multiple tabs see the latest saved data.
  if (storage) {
    try {
      if (storage.getItem(key)) s = read(storage);
    } catch {
      throw Error("Не удалось прочитать локальные данные. Обновите страницу.");
    }
  }
  const result = apply(s, a);
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(result));
    } catch {
      throw Error(
        "Не удалось сохранить изменение в браузере. Освободите место и попробуйте снова.",
      );
    }
  }
  s = result;
}
function bar(d) {
  const n = percent(d);
  return (
    '<div class="meter-area"><div class="count"><span>' +
    (n === null ? "Пока нет голосов" : "Да · " + n + "%") +
    "</span><span>" +
    (n === null ? "" : "Нет · " + (100 - n) + "%") +
    '</span></div><div class="meter ' +
    (n === null ? "empty" : "") +
    '" aria-hidden="true"><i style="width:' +
    (n ?? 0) +
    '%"></i></div></div>'
  );
}
function meta(d) {
  return (
    '<div class="split meta"><span class="chip">' +
    esc(d.category) +
    '</span><small class="' +
    (active(d) ? "muted" : "closed") +
    '">' +
    (active(d) ? "До " + fmt(d.close) : "Завершён") +
    "</small></div>"
  );
}
function card(d) {
  return (
    '<a class="card" href="#/d/' +
    safeId(d.id) +
    '">' +
    meta(d) +
    "<h2>" +
    esc(d.question) +
    "</h2>" +
    bar(d) +
    '<div class="foot"><span>Голосов: ' +
    (d.yes + d.no) +
    "</span><span>Комментарии: " +
    d.comments.length +
    "</span></div></a>"
  );
}
const back = '<a class="back" href="#/">‹ Все споры</a>';
const errorBox = '<p id="error" role="alert"></p>';
function feed() {
  let list = s.items.filter((d) => filter === "Все" || d.category === filter);
  return (
    '<section class="hero"><span class="kicker">Spore / клуб прогнозов</span><h1>Есть два мнения.</h1><p class="desc">Выберите сторону, объясните свой прогноз или задайте вопрос, который разделит мнения.</p><div class="hero-actions"><a class="button primary" href="#/new">Создать спор</a><span class="tag">Локальное демо</span></div></section><section aria-label="Лента споров"><div class="filters" aria-label="Категории">' +
    ["Все", ...categories]
      .map(
        (c) =>
          '<button data-filter="' +
          esc(c) +
          '" aria-pressed="' +
          (c === filter) +
          '">' +
          esc(c) +
          "</button>",
      )
      .join("") +
    '</div><div class="grid">' +
    (list.length
      ? list.map(card).join("")
      : '<div class="box">В этой категории пока нет споров. <a class="status" href="#/new">Задать вопрос</a></div>') +
    "</div></section>"
  );
}
function enter(returnTo) {
  return (
    '<section class="page">' +
    back +
    '<div class="box"><span class="kicker">Демопрофиль</span><h1>' +
    (s.profile ? "С возвращением!" : "Как вас представить?") +
    '</h1><p class="desc">Это гостевой профиль только для этого браузера. Почта и пароль не нужны. В демо нет денег, платежей и вывода средств.</p><form id="enter" data-next="' +
    esc(returnTo) +
    '">' +
    (s.profile
      ? "<p>Ваше имя: <b>" + esc(s.profile) + "</b></p>"
      : '<label>Имя в обсуждениях<input name="name" autocomplete="off" minlength="2" maxlength="24" required placeholder="Например, Саша"></label>') +
    errorBox +
    '<button class="primary">Войти в демо</button></form></div></section>'
  );
}
function create() {
  const date = new Date(Date.now() + 7 * 86400000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  return (
    '<section class="page">' +
    back +
    '<span class="kicker">Новая дискуссия</span><h1>О чём поспорим?</h1><form id="create" class="box"><label>Вопрос с ответом «да» или «нет»<textarea name="question" minlength="10" maxlength="160" required placeholder="Например, появится ли в нашем клубе вторая команда?"></textarea></label><label>Уточнение (необязательно)<textarea name="detail" maxlength="500" placeholder="По чему поймём, какой прогноз сбылся?"></textarea></label><label>Категория<select name="category">' +
    categories.map((c) => "<option>" + esc(c) + "</option>").join("") +
    '</select></label><label>Закрытие голосования<input name="close" type="datetime-local" value="' +
    local +
    '" required></label><p class="note">Спор сохранится на этом устройстве. Другие люди его не увидят.</p>' +
    errorBox +
    '<button class="primary">Создать спор</button></form></section>'
  );
}
function details(d) {
  if (!d)
    return (
      '<section class="page">' +
      back +
      "<h1>Спор не найден</h1><p>Созданные вручную демоспоры доступны только в том браузере, где их создали.</p></section>"
    );
  let vote = s.votes[d.id],
    route = "/d/" + safeId(d.id);
  let section = !active(d)
    ? '<p class="closed">Голосование закрыто.</p>'
    : vote
      ? '<p class="status">Ваш голос: ' +
        (vote === "yes" ? "Да" : "Нет") +
        "</p>"
      : s.active
        ? '<div class="vote"><button data-vote="yes">Да</button><button data-vote="no">Нет</button></div>'
        : '<button data-enter="' +
          route +
          '">Войти, чтобы проголосовать</button>';
  return (
    '<section class="page">' +
    back +
    meta(d) +
    "<h1>" +
    esc(d.question) +
    '</h1><p class="desc">' +
    esc(d.detail) +
    '</p><p class="note">Автор: ' +
    esc(d.author) +
    '</p><section class="box"><h2>Как думают участники</h2>' +
    bar(d) +
    '<p class="note">Голосов: ' +
    (d.yes + d.no) +
    " · Один голос на демопрофиль</p>" +
    section +
    '</section><section class="box"><h2>Обсуждение · ' +
    d.comments.length +
    "</h2>" +
    (s.active
      ? '<form id="comment"><label>Ваш аргумент<textarea name="body" maxlength="400" required placeholder="Почему вы так считаете?"></textarea></label><button>Добавить комментарий</button></form>'
      : '<button data-enter="' + route + '">Войти, чтобы обсудить</button>') +
    errorBox +
    (d.comments.length
      ? d.comments
          .map(
            (c) =>
              '<div class="comment"><b>' +
              esc(c.author) +
              "</b> <small>" +
              fmt(c.at) +
              "</small><p>" +
              esc(c.body) +
              "</p></div>",
          )
          .join("")
      : '<p class="note">Аргументов пока нет. Можно начать обсуждение.</p>') +
    "</section></section>"
  );
}
function render() {
  nav.innerHTML = s.active
    ? '<span class="profile">' +
      esc(s.profile) +
      '</span><button id="leave">Выйти</button>'
    : '<button data-enter="' + esc(nextRoute()) + '">Демовход</button>';
  const p = location.hash.slice(1) || "/";
  let html;
  if (p === "/") html = feed();
  else if (p.startsWith("/enter?")) {
    let next = new URLSearchParams(p.split("?")[1]).get("next") || "/";
    if (!/^\/(?:new|d\/[a-zA-Z0-9-]+)?$/.test(next)) next = "/";
    html = enter(next);
  } else if (p === "/new") html = s.active ? create() : enter("/new");
  else if (p.startsWith("/d/"))
    html = details(s.items.find((d) => "/d/" + safeId(d.id) === p));
  else
    html =
      '<section class="page">' +
      back +
      "<h1>Страница не найдена</h1></section>";
  main.innerHTML =
    (storageNotice ? '<p class="warn">' + esc(storageNotice) + "</p>" : "") +
    html;
}
function report(err) {
  const el = document.querySelector("#error");
  if (el) el.textContent = err.message;
  else say(err.message);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  try {
    if (b.dataset.filter) {
      filter = b.dataset.filter;
      render();
      [...document.querySelectorAll("[data-filter]")]
        .find((x) => x.dataset.filter === filter)
        ?.focus();
    }
    if (b.dataset.enter)
      go("/enter?next=" + encodeURIComponent(b.dataset.enter));
    if (b.id === "leave") {
      commit({ type: "leave" });
      go("/");
      say("Вы вышли из демопрофиля.");
    }
    if (b.dataset.vote) {
      commit({ type: "vote", id: nextRoute().slice(3), side: b.dataset.vote });
      render();
      say("Ваш голос учтён.");
    }
  } catch (err) {
    report(err);
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target,
    v = Object.fromEntries(new FormData(f));
  try {
    if (f.id === "enter") {
      commit({ type: "enter", name: v.name });
      go(f.dataset.next || "/");
      say("Демопрофиль открыт.");
    }
    if (f.id === "create") {
      const id = crypto.randomUUID();
      commit({ type: "create", ...v, close: new Date(v.close).getTime(), id });
      go("/d/" + id);
      say("Спор создан.");
    }
    if (f.id === "comment") {
      commit({ type: "comment", id: nextRoute().slice(3), body: v.body });
      render();
      say("Комментарий добавлен.");
    }
  } catch (err) {
    report(err);
  }
});
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
window.addEventListener("storage", (e) => {
  if (e.key === key && storage) {
    try {
      s = read(storage);
      render();
    } catch {
      say("Не удалось обновить демоданные.");
    }
  }
});
render();
