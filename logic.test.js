const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("./logic.js");

function freshCard(overrides) {
  return Object.assign({
    id: "c1",
    front: "Front",
    back: "Back",
    ease: 2.5,
    interval: 0,
    repetitions: 0,
    dueDay: 0
  }, overrides || {});
}

test("updateEase follows the SM-2 formula and clamps at 1.3", () => {
  assert.equal(L.updateEase(2.5, 5), 2.6);
  assert.equal(L.updateEase(2.5, 4), 2.5);
  assert.equal(L.updateEase(2.5, 3), 2.36);
  assert.equal(L.updateEase(2.5, 2), 2.18);
  assert.equal(L.updateEase(2.5, 0), 1.7);
  assert.equal(L.updateEase(1.3, 0), 1.3);
  assert.equal(L.updateEase(2.0, 1), 1.46);
});

test("updateEase and reviewCard validate their arguments", () => {
  for (const bad of [-1, 6, 1.5, "4", null, NaN]) {
    assert.throws(() => L.updateEase(2.5, bad), /Quality/, `quality ${String(bad)}`);
  }
  assert.throws(() => L.updateEase(NaN, 4), /Ease/);
  assert.throws(() => L.reviewCard(freshCard(), 4, 1.5), /today/);
  assert.throws(() => L.reviewCard(freshCard(), 4, "10"), /today/);
});

test("successful reviews follow the 1, 6, then ease-scaled interval ladder", () => {
  const first = L.reviewCard(freshCard(), 4, 100);
  assert.deepEqual(
    { ease: first.ease, interval: first.interval, repetitions: first.repetitions, dueDay: first.dueDay },
    { ease: 2.5, interval: 1, repetitions: 1, dueDay: 101 }
  );

  const second = L.reviewCard(first, 4, 101);
  assert.equal(second.interval, 6);
  assert.equal(second.repetitions, 2);
  assert.equal(second.dueDay, 107);

  const third = L.reviewCard(second, 4, 107);
  assert.equal(third.interval, 15); // round(6 * 2.5)
  assert.equal(third.repetitions, 3);
  assert.equal(third.dueDay, 122);

  const fourth = L.reviewCard(third, 4, 122);
  assert.equal(fourth.interval, 38); // round(15 * 2.5) = 37.5 -> 38
  assert.equal(fourth.dueDay, 160);
});

test("easy answers grow ease, hard answers shrink it", () => {
  const easy = L.reviewCard(freshCard(), 5, 10);
  assert.equal(easy.ease, 2.6);
  assert.equal(easy.interval, 1);

  const mature = freshCard({ ease: 2.5, interval: 6, repetitions: 2, dueDay: 10 });
  const hard = L.reviewCard(mature, 3, 10);
  assert.equal(hard.ease, 2.36);
  assert.equal(hard.repetitions, 3);
  assert.equal(hard.interval, 14); // round(6 * 2.36) = 14.16
  assert.equal(hard.dueDay, 24);
});

test("lapses reset repetitions and schedule the card for tomorrow", () => {
  const mature = freshCard({ ease: 2.6, interval: 40, repetitions: 5, dueDay: 10 });
  const lapsed = L.reviewCard(mature, 1, 10);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.interval, 1);
  assert.equal(lapsed.dueDay, 11);
  assert.equal(lapsed.ease, 2.06);
});

test("ease never drops below 1.3 on repeated failures", () => {
  const card = freshCard({ ease: 1.3, interval: 25, repetitions: 3, dueDay: 0 });
  const lapsed = L.reviewCard(card, 0, 5);
  assert.equal(lapsed.ease, 1.3);
  assert.equal(lapsed.dueDay, 6);
});

test("reviewCard is pure and keeps card identity fields", () => {
  const card = freshCard();
  const snapshot = JSON.stringify(card);
  const reviewed = L.reviewCard(card, 4, 50);
  assert.equal(JSON.stringify(card), snapshot);
  assert.notEqual(reviewed, card);
  assert.equal(reviewed.id, "c1");
  assert.equal(reviewed.front, "Front");
  assert.equal(reviewed.back, "Back");
});

test("grade helpers map buttons to SM-2 qualities", () => {
  assert.deepEqual(L.GRADES.map((g) => g.key), ["again", "hard", "good", "easy"]);
  assert.equal(L.gradeInfo("again").quality, 0);
  assert.equal(L.gradeInfo("hard").quality, 3);
  assert.equal(L.gradeInfo("good").quality, 4);
  assert.equal(L.gradeInfo("easy").quality, 5);
  assert.throws(() => L.gradeInfo("perfect"), /Unknown grade/);
  assert.deepEqual(L.reviewWithGrade(freshCard(), "good", 20), L.reviewCard(freshCard(), 4, 20));
});

test("createCard validates and trims input", () => {
  const card = L.createCard("  Capital of France? ", " Paris ", "c1", 7);
  assert.deepEqual(card, {
    id: "c1",
    front: "Capital of France?",
    back: "Paris",
    ease: 2.5,
    interval: 0,
    repetitions: 0,
    dueDay: 7
  });
  assert.throws(() => L.createCard(" ", "Paris", "c1", 0), /front/);
  assert.throws(() => L.createCard("Question", "", "c1", 0), /back/);
});

test("deck operations are pure and validate ids", () => {
  const deck = L.createDeck("  Spanish  basics ", "d1");
  assert.equal(deck.name, "Spanish basics");
  assert.throws(() => L.createDeck("  ", "d2"), /deck name/);

  const card = L.createCard("hola", "hello", "c1", 0);
  const withCard = L.addCard(deck, card);
  assert.equal(deck.cards.length, 0);
  assert.equal(withCard.cards.length, 1);
  assert.throws(() => L.addCard(withCard, card), /already exists/);

  const removed = L.removeCard(withCard, "c1");
  assert.equal(removed.cards.length, 0);
  assert.equal(withCard.cards.length, 1);
  assert.throws(() => L.removeCard(withCard, "c9"), /not found/);
});

test("dueCards returns cards due today or earlier in stable order", () => {
  const cards = [
    freshCard({ id: "a", dueDay: 12 }),
    freshCard({ id: "b", dueDay: 10 }),
    freshCard({ id: "c", dueDay: 10 }),
    freshCard({ id: "d", dueDay: 13 })
  ];
  const deck = { id: "d1", name: "Deck", cards: cards };
  assert.deepEqual(L.dueCards(deck, 10).map((c) => c.id), ["b", "c"]);
  assert.deepEqual(L.dueCards(deck, 12).map((c) => c.id), ["b", "c", "a"]);
  assert.deepEqual(L.dueCards(deck, 9), []);
  assert.equal(L.nextDueDay(deck, 10), 12);
  assert.equal(L.nextDueDay(deck, 13), null);
});

test("deckStats summarises due, fresh, mature, and ease", () => {
  const deck = {
    id: "d1",
    name: "Deck",
    cards: [
      freshCard({ id: "a", dueDay: 5 }),
      freshCard({ id: "b", dueDay: 9 }),
      freshCard({ id: "c", interval: 21, repetitions: 4, ease: 2.6, dueDay: 30 }),
      freshCard({ id: "d", interval: 6, repetitions: 2, ease: 2.36, dueDay: 5 })
    ]
  };
  const stats = L.deckStats(deck, 5);
  assert.deepEqual(stats, { total: 4, due: 2, fresh: 2, mature: 1, avgEase: 2.49 });
  assert.deepEqual(L.deckStats({ id: "d", name: "Empty", cards: [] }, 5), {
    total: 0, due: 0, fresh: 0, mature: 0, avgEase: 0
  });
});

test("day numbers and due labels are consistent", () => {
  assert.equal(L.dayFromDate(new Date(1970, 0, 1)), 0);
  const newYearsEve = L.dayFromDate(new Date(2026, 11, 31));
  const newYearsDay = L.dayFromDate(new Date(2027, 0, 1));
  assert.equal(newYearsDay - newYearsEve, 1);
  assert.equal(L.dueLabel(10, 10), "today");
  assert.equal(L.dueLabel(9, 10), "overdue");
  assert.equal(L.dueLabel(11, 10), "tomorrow");
  assert.equal(L.dueLabel(15, 10), "in 5 days");
});

test("interval labels switch between days, months, and years", () => {
  assert.equal(L.intervalLabel(1), "1 day");
  assert.equal(L.intervalLabel(14), "14 days");
  assert.equal(L.intervalLabel(60), "2 mo");
  assert.equal(L.intervalLabel(730), "2 yr");
});

test("nextId scans matching prefixes", () => {
  assert.equal(L.nextId([], "d"), "d1");
  assert.equal(L.nextId(["d1", "d4", "c9"], "d"), "d5");
  assert.equal(L.nextId(["c1", "c2"], "c"), "c3");
});

test("state serialization round-trips and rejects corrupt data", () => {
  const deck = L.addCard(L.createDeck("Deck", "d1"), freshCard({ id: "c1", dueDay: 3 }));
  const state = { activeDeckId: "d1", decks: [deck] };
  const raw = L.serializeState(state);
  assert.deepEqual(L.parseState(raw), state);

  assert.equal(L.parseState(null), null);
  assert.equal(L.parseState("{oops"), null);
  assert.equal(L.parseState('{"decks":{}}'), null);

  const badEase = JSON.parse(raw);
  badEase.decks[0].cards[0].ease = 1.1;
  assert.equal(L.parseState(JSON.stringify(badEase)), null);

  const badInterval = JSON.parse(raw);
  badInterval.decks[0].cards[0].interval = -2;
  assert.equal(L.parseState(JSON.stringify(badInterval)), null);

  const badDue = JSON.parse(raw);
  badDue.decks[0].cards[0].dueDay = "today";
  assert.equal(L.parseState(JSON.stringify(badDue)), null);

  const duplicateCard = JSON.parse(raw);
  duplicateCard.decks[0].cards.push(duplicateCard.decks[0].cards[0]);
  assert.equal(L.parseState(JSON.stringify(duplicateCard)), null);

  const duplicateDeck = JSON.parse(raw);
  duplicateDeck.decks.push(duplicateDeck.decks[0]);
  assert.equal(L.parseState(JSON.stringify(duplicateDeck)), null);
});

test("parseState repairs the active deck id and accepts empty state", () => {
  assert.deepEqual(L.parseState('{"decks":[]}'), { activeDeckId: "", decks: [] });
  const deck = L.createDeck("Deck", "d1");
  const parsed = L.parseState(JSON.stringify({ activeDeckId: "ghost", decks: [deck] }));
  assert.equal(parsed.activeDeckId, "d1");
});
