(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlashcardsLogic = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STORAGE_KEY = "flashcards:v1";
  const MIN_EASE = 1.3;
  const DEFAULT_EASE = 2.5;
  const GRADES = [
    { key: "again", label: "Again", quality: 0, shortcut: "1" },
    { key: "hard", label: "Hard", quality: 3, shortcut: "2" },
    { key: "good", label: "Good", quality: 4, shortcut: "3" },
    { key: "easy", label: "Easy", quality: 5, shortcut: "4" }
  ];

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function gradeInfo(grade) {
    const found = GRADES.find(function (item) { return item.key === grade; });
    if (!found) {
      throw new Error("Unknown grade: " + grade);
    }
    return found;
  }

  function updateEase(ease, quality) {
    if (!Number.isInteger(quality) || quality < 0 || quality > 5) {
      throw new Error("Quality must be an integer from 0 to 5");
    }
    if (typeof ease !== "number" || !Number.isFinite(ease)) {
      throw new Error("Ease must be a finite number");
    }
    const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    return Math.max(MIN_EASE, round2(ease + delta));
  }

  function reviewCard(card, quality, today) {
    if (!Number.isInteger(today)) {
      throw new Error("today must be an integer day number");
    }
    const ease = updateEase(card.ease, quality);
    if (quality < 3) {
      return Object.assign({}, card, {
        ease: ease,
        repetitions: 0,
        interval: 1,
        dueDay: today + 1
      });
    }
    const repetitions = card.repetitions + 1;
    let interval;
    if (repetitions === 1) {
      interval = 1;
    } else if (repetitions === 2) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(card.interval * ease));
    }
    return Object.assign({}, card, {
      ease: ease,
      repetitions: repetitions,
      interval: interval,
      dueDay: today + interval
    });
  }

  function reviewWithGrade(card, grade, today) {
    return reviewCard(card, gradeInfo(grade).quality, today);
  }

  function createCard(front, back, id, today) {
    const cleanFront = String(front == null ? "" : front).trim();
    const cleanBack = String(back == null ? "" : back).trim();
    if (!cleanFront) {
      throw new Error("Enter the front of the card");
    }
    if (!cleanBack) {
      throw new Error("Enter the back of the card");
    }
    return {
      id: String(id),
      front: cleanFront,
      back: cleanBack,
      ease: DEFAULT_EASE,
      interval: 0,
      repetitions: 0,
      dueDay: Number.isInteger(today) ? today : 0
    };
  }

  function createDeck(name, id) {
    const clean = String(name == null ? "" : name).trim().replace(/\s+/g, " ");
    if (!clean) {
      throw new Error("Enter a deck name");
    }
    return { id: String(id), name: clean, cards: [] };
  }

  function addCard(deck, card) {
    if (deck.cards.some(function (item) { return item.id === card.id; })) {
      throw new Error("A card with that id already exists");
    }
    return Object.assign({}, deck, { cards: deck.cards.concat([card]) });
  }

  function removeCard(deck, cardId) {
    if (!deck.cards.some(function (item) { return item.id === cardId; })) {
      throw new Error("Card not found");
    }
    return Object.assign({}, deck, {
      cards: deck.cards.filter(function (item) { return item.id !== cardId; })
    });
  }

  function dueCards(deck, today) {
    return deck.cards
      .map(function (card, index) { return { card: card, index: index }; })
      .filter(function (entry) { return entry.card.dueDay <= today; })
      .sort(function (a, b) { return a.card.dueDay - b.card.dueDay || a.index - b.index; })
      .map(function (entry) { return entry.card; });
  }

  function nextDueDay(deck, today) {
    let next = null;
    for (const card of deck.cards) {
      if (card.dueDay > today && (next === null || card.dueDay < next)) {
        next = card.dueDay;
      }
    }
    return next;
  }

  function deckStats(deck, today) {
    let due = 0;
    let fresh = 0;
    let mature = 0;
    let easeSum = 0;
    for (const card of deck.cards) {
      if (card.dueDay <= today) {
        due += 1;
      }
      if (card.repetitions === 0 && card.interval === 0) {
        fresh += 1;
      }
      if (card.interval >= 21) {
        mature += 1;
      }
      easeSum += card.ease;
    }
    const total = deck.cards.length;
    return {
      total: total,
      due: due,
      fresh: fresh,
      mature: mature,
      avgEase: total ? round2(easeSum / total) : 0
    };
  }

  function dayFromDate(date) {
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }

  function dueLabel(dueDay, today) {
    const diff = dueDay - today;
    if (diff <= 0) {
      return diff === 0 ? "today" : "overdue";
    }
    if (diff === 1) {
      return "tomorrow";
    }
    return "in " + diff + " days";
  }

  function intervalLabel(days) {
    if (days === 1) {
      return "1 day";
    }
    if (days < 30) {
      return days + " days";
    }
    if (days < 365) {
      return round2(days / 30) + " mo";
    }
    return round2(days / 365) + " yr";
  }

  function nextId(existingIds, prefix) {
    const pattern = new RegExp("^" + prefix + "(\\d+)$");
    let max = 0;
    for (const id of existingIds || []) {
      const match = pattern.exec(String(id));
      if (match) {
        max = Math.max(max, Number(match[1]));
      }
    }
    return prefix + (max + 1);
  }

  function sanitizeCard(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    if (typeof raw.id !== "string" || !raw.id) {
      return null;
    }
    if (typeof raw.front !== "string" || !raw.front.trim() || typeof raw.back !== "string" || !raw.back.trim()) {
      return null;
    }
    if (typeof raw.ease !== "number" || !Number.isFinite(raw.ease) || raw.ease < MIN_EASE) {
      return null;
    }
    if (!Number.isInteger(raw.repetitions) || raw.repetitions < 0) {
      return null;
    }
    if (!Number.isInteger(raw.interval) || raw.interval < 0) {
      return null;
    }
    if (!Number.isInteger(raw.dueDay)) {
      return null;
    }
    return {
      id: raw.id,
      front: raw.front,
      back: raw.back,
      ease: raw.ease,
      interval: raw.interval,
      repetitions: raw.repetitions,
      dueDay: raw.dueDay
    };
  }

  function sanitizeDeck(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    if (typeof raw.id !== "string" || !raw.id || typeof raw.name !== "string" || !raw.name.trim()) {
      return null;
    }
    if (!Array.isArray(raw.cards)) {
      return null;
    }
    const cards = [];
    const seen = new Set();
    for (const item of raw.cards) {
      const card = sanitizeCard(item);
      if (!card || seen.has(card.id)) {
        return null;
      }
      seen.add(card.id);
      cards.push(card);
    }
    return { id: raw.id, name: raw.name.trim(), cards: cards };
  }

  function parseState(raw) {
    if (!raw) {
      return null;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      return null;
    }
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.decks)) {
      return null;
    }
    const decks = [];
    const seen = new Set();
    for (const item of parsed.decks) {
      const deck = sanitizeDeck(item);
      if (!deck || seen.has(deck.id)) {
        return null;
      }
      seen.add(deck.id);
      decks.push(deck);
    }
    let activeDeckId = typeof parsed.activeDeckId === "string" ? parsed.activeDeckId : "";
    if (!decks.some(function (deck) { return deck.id === activeDeckId; })) {
      activeDeckId = decks.length ? decks[0].id : "";
    }
    return { activeDeckId: activeDeckId, decks: decks };
  }

  function serializeState(state) {
    return JSON.stringify({
      activeDeckId: state.activeDeckId || "",
      decks: state.decks || []
    });
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MIN_EASE: MIN_EASE,
    DEFAULT_EASE: DEFAULT_EASE,
    GRADES: GRADES,
    gradeInfo: gradeInfo,
    updateEase: updateEase,
    reviewCard: reviewCard,
    reviewWithGrade: reviewWithGrade,
    createCard: createCard,
    createDeck: createDeck,
    addCard: addCard,
    removeCard: removeCard,
    dueCards: dueCards,
    nextDueDay: nextDueDay,
    deckStats: deckStats,
    dayFromDate: dayFromDate,
    dueLabel: dueLabel,
    intervalLabel: intervalLabel,
    nextId: nextId,
    parseState: parseState,
    serializeState: serializeState
  };
});
