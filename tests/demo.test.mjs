import test from "node:test";
import assert from "node:assert/strict";
import { fresh, valid, apply, read, percent } from "../public/demo/model.mjs";
const t = 1700000000000;
const anon = () => fresh(t),
  user = () => apply(anon(), { type: "enter", name: "Тест" }, t);
test("synthetic seed: known percentages and closed case", () => {
  assert(valid(anon()));
  assert.equal(percent(anon().items[0]), 62);
  assert(anon().items.find((d) => d.id === "library").close < t);
});
test("guest gates writes; invalid profile rejected", () => {
  for (const type of ["create", "vote", "comment"])
    assert.throws(() => apply(anon(), { type }, t));
  assert.throws(() => apply(anon(), { type: "enter", name: " " }, t));
});
test("vote once; totals and identity persist after sign-out and back in", () => {
  const s = apply(user(), { type: "vote", id: "city", side: "no" }, t);
  assert.equal(s.items[0].no, 22);
  const back = apply(
    apply(s, { type: "leave" }, t),
    { type: "enter", name: "Иное имя" },
    t,
  );
  assert.equal(back.profile, "Тест");
  assert.throws(() =>
    apply(back, { type: "vote", id: "city", side: "yes" }, t),
  );
  assert.equal(user().items[0].no, 21);
});
test("invalid side, closed ballot and blank comments rejected", () => {
  for (const a of [
    { type: "vote", id: "library", side: "yes" },
    { type: "vote", id: "city", side: "other" },
    { type: "comment", id: "city", body: "  " },
  ])
    assert.throws(() => apply(user(), a, t));
});
test("create & discuss without imaginary percentages until first vote", () => {
  const a = {
    type: "create",
    id: "test-id",
    question: "Появится ли новая команда?",
    category: "Спорт",
    detail: "",
    close: t + 100,
  };
  const s = apply(user(), a, t);
  assert.equal(percent(s.items[0]), null);
  assert.throws(() => apply(s, a, t));
  assert.throws(() => apply(user(), { ...a, close: t }, t));
  const c = apply(s, { type: "comment", id: a.id, body: "  Думаю, да! " }, t);
  assert.equal(c.items[0].comments[0].body, "Думаю, да!");
  assert(valid(c));
  assert.equal(
    apply(c, { type: "vote", side: "yes", id: a.id }, t).items[0].yes,
    1,
  );
});
test("storage distinguishes empty, invalid and saved data", () => {
  assert(valid(read({ getItem: () => null })));
  assert.throws(() => read({ getItem: () => "{}" }));
  assert.deepEqual(read({ getItem: () => JSON.stringify(user()) }), user());
});
