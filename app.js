(function () {
  "use strict";

  const L = window.FlashcardsLogic;
  const TODAY = L.dayFromDate(new Date());

  const els = {
    deckList: document.getElementById("deck-list"),
    newDeckForm: document.getElementById("new-deck-form"),
    newDeckName: document.getElementById("new-deck-name"),
    deckError: document.getElementById("deck-error"),
    deckTitle: document.getElementById("deck-title"),
    tabReview: document.getElementById("tab-review"),
    tabManage: document.getElementById("tab-manage"),
    viewReview: document.getElementById("view-review"),
    viewManage: document.getElementById("view-manage"),
    statDue: document.getElementById("stat-due"),
    statFresh: document.getElementById("stat-fresh"),
    statMature: document.getElementById("stat-mature"),
    statTotal: document.getElementById("stat-total"),
    statEase: document.getElementById("stat-ease"),
    notice: document.getElementById("review-notice"),
    empty: document.getElementById("review-empty"),
    emptyTitle: document.getElementById("review-empty-title"),
    emptyText: document.getElementById("review-empty-text"),
    emptyManageBtn: document.getElementById("empty-manage-btn"),
    session: document.getElementById("review-session"),
    progress: document.getElementById("review-progress"),
    flashcard: document.getElementById("flashcard"),
    cardFront: document.getElementById("card-front"),
    cardAnswer: document.getElementById("card-answer"),
    cardBack: document.getElementById("card-back"),
    revealRow: document.getElementById("reveal-row"),
    showAnswerBtn: document.getElementById("show-answer-btn"),
    gradeRow: document.getElementById("grade-row"),
    gradeButtons: document.getElementById("grade-buttons"),
    cardForm: document.getElementById("card-form"),
    cardFrontInput: document.getElementById("card-front-input"),
    cardBackInput: document.getElementById("card-back-input"),
    cardError: document.getElementById("card-error"),
    manageCount: document.getElementById("manage-count"),
    manageList: document.getElementById("manage-list"),
    deleteDeckBtn: document.getElementById("delete-deck-btn")
  };

  let state = loadState();
  let view = "review";
  let stage = "front";
  let shownCardId = null;
  let noticeText = "";

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      /* storage unavailable: session-only */
    }
  }

  function starterState() {
    let deck = L.createDeck("Starter deck", "d1");
    const samples = [
      ["What does SM-2 stand for?", "SuperMemo 2, the spaced-repetition algorithm behind most flashcard apps."],
      ["In SM-2, which quality means a perfect answer?", "5. 4 is good, 3 is hard, and anything below 3 counts as a lapse."],
      ["After two successful reviews, what is the next interval?", "6 days. The first successful review schedules 1 day."],
      ["What happens after a lapse?", "Repetitions reset to 0 and the card is scheduled again tomorrow."]
    ];
    samples.forEach(function (pair, index) {
      deck = L.addCard(deck, L.createCard(pair[0], pair[1], "c" + (index + 1), TODAY));
    });
    return { activeDeckId: "d1", decks: [deck] };
  }

  function loadState() {
    const raw = storageGet(L.STORAGE_KEY);
    if (raw === null) {
      return starterState();
    }
    return L.parseState(raw) || starterState();
  }

  function save() {
    storageSet(L.STORAGE_KEY, L.serializeState(state));
  }

  function activeDeck() {
    if (!state.decks.length) {
      return null;
    }
    return state.decks.find(function (deck) { return deck.id === state.activeDeckId; }) || state.decks[0];
  }

  function replaceDeck(updated) {
    state = {
      activeDeckId: state.activeDeckId,
      decks: state.decks.map(function (deck) {
        return deck.id === updated.id ? updated : deck;
      })
    };
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function renderDecks() {
    els.deckList.textContent = "";
    if (!state.decks.length) {
      els.deckList.appendChild(make("p", "placeholder", "No decks yet. Add one below."));
      return;
    }
    state.decks.forEach(function (deck) {
      const due = L.dueCards(deck, TODAY).length;
      const button = make("button", "deck-item" + (deck.id === state.activeDeckId ? " active" : ""));
      button.type = "button";
      button.dataset.deckId = deck.id;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(deck.id === state.activeDeckId));
      button.appendChild(make("span", "deck-name", deck.name));
      const badge = make("span", "deck-badge" + (due === 0 ? " zero" : ""), due === 0 ? String(deck.cards.length) + " cards" : due + " due");
      button.appendChild(badge);
      els.deckList.appendChild(button);
    });
  }

  function renderStats(deck) {
    const stats = L.deckStats(deck, TODAY);
    els.statDue.textContent = String(stats.due);
    els.statFresh.textContent = String(stats.fresh);
    els.statMature.textContent = String(stats.mature);
    els.statTotal.textContent = String(stats.total);
    els.statEase.textContent = stats.total ? stats.avgEase.toFixed(2) : "—";
  }

  function renderReview() {
    const deck = activeDeck();
    if (!deck) {
      els.empty.hidden = false;
      els.session.hidden = true;
      els.emptyTitle.textContent = "No decks yet";
      els.emptyText.textContent = "Create a deck in the sidebar to start studying.";
      els.emptyManageBtn.hidden = true;
      return;
    }
    els.emptyManageBtn.hidden = false;
    renderStats(deck);
    const queue = L.dueCards(deck, TODAY);

    if (!deck.cards.length) {
      stage = "front";
      shownCardId = null;
      els.empty.hidden = false;
      els.session.hidden = true;
      els.emptyTitle.textContent = "This deck is empty";
      els.emptyText.textContent = "Add a few cards in Manage cards and they will be due today.";
      return;
    }

    if (!queue.length) {
      stage = "front";
      shownCardId = null;
      els.empty.hidden = false;
      els.session.hidden = true;
      els.emptyTitle.textContent = "All caught up";
      const next = L.nextDueDay(deck, TODAY);
      els.emptyText.textContent = next === null
        ? "Nothing is scheduled. Add cards or check back later."
        : "Next card due " + L.dueLabel(next, TODAY) + ".";
      return;
    }

    const card = queue[0];
    if (shownCardId !== card.id) {
      shownCardId = card.id;
      stage = "front";
    }

    els.empty.hidden = true;
    els.session.hidden = false;
    els.notice.textContent = noticeText;
    els.progress.textContent = queue.length + " card" + (queue.length === 1 ? "" : "s") + " due now";

    els.cardFront.textContent = card.front;
    els.cardBack.textContent = card.back;

    const revealed = stage === "back";
    els.cardAnswer.hidden = !revealed;
    els.revealRow.hidden = revealed;
    els.gradeRow.hidden = !revealed;

    if (revealed) {
      els.gradeButtons.textContent = "";
      L.GRADES.forEach(function (grade) {
        const updated = L.reviewWithGrade(card, grade.key, TODAY);
        const button = make("button", "grade-btn grade-" + grade.key);
        button.type = "button";
        button.dataset.grade = grade.key;
        button.appendChild(make("span", "grade-label", grade.label + " (" + grade.shortcut + ")"));
        const when = grade.key === "again" ? "tomorrow" : L.intervalLabel(updated.interval);
        button.appendChild(make("span", "grade-when", when));
        els.gradeButtons.appendChild(button);
      });
    }
  }

  function renderManage() {
    const deck = activeDeck();
    if (!deck) {
      els.manageCount.textContent = "";
      els.manageList.textContent = "";
      els.deleteDeckBtn.hidden = true;
      els.manageList.appendChild(make("li", "placeholder", "Create a deck first."));
      return;
    }
    els.deleteDeckBtn.hidden = false;
    els.manageCount.textContent = "(" + deck.cards.length + ")";
    els.manageList.textContent = "";
    if (!deck.cards.length) {
      els.manageList.appendChild(make("li", "placeholder", "No cards yet. Add one above."));
      return;
    }
    deck.cards.forEach(function (card) {
      const li = document.createElement("li");
      li.className = "manage-card";
      const body = make("div", "manage-body");
      body.appendChild(make("div", "manage-front", card.front));
      body.appendChild(make("div", "manage-back", card.back));
      const meta = make("div", "manage-meta");
      let dueText;
      if (card.repetitions === 0 && card.interval === 0) {
        dueText = card.dueDay <= TODAY ? "New \u00b7 due today" : "New \u00b7 due " + L.dueLabel(card.dueDay, TODAY);
      } else {
        dueText = "Every " + L.intervalLabel(card.interval) + " \u00b7 next " + L.dueLabel(card.dueDay, TODAY);
      }
      meta.textContent = dueText + " \u00b7 ease " + card.ease.toFixed(2);
      body.appendChild(meta);
      li.appendChild(body);
      const remove = make("button", "icon-btn", "\u00d7");
      remove.type = "button";
      remove.dataset.removeCard = card.id;
      remove.setAttribute("aria-label", "Delete card: " + card.front);
      li.appendChild(remove);
      els.manageList.appendChild(li);
    });
  }

  function renderAll() {
    if (state.decks.length && !state.decks.some(function (deck) { return deck.id === state.activeDeckId; })) {
      state.activeDeckId = state.decks[0].id;
    }
    const deck = activeDeck();
    els.deckTitle.textContent = deck ? deck.name : "No deck selected";
    els.tabReview.setAttribute("aria-selected", String(view === "review"));
    els.tabManage.setAttribute("aria-selected", String(view === "manage"));
    els.tabReview.classList.toggle("active", view === "review");
    els.tabManage.classList.toggle("active", view === "manage");
    els.viewReview.hidden = view !== "review";
    els.viewManage.hidden = view !== "manage";
    renderDecks();
    if (view === "review") {
      renderReview();
    } else {
      renderManage();
    }
  }

  function reveal() {
    if (stage !== "front") {
      return;
    }
    stage = "back";
    noticeText = "";
    renderReview();
    els.flashcard.focus({ preventScroll: true });
  }

  function gradeCard(key) {
    const deck = activeDeck();
    if (!deck) {
      return;
    }
    const queue = L.dueCards(deck, TODAY);
    const card = queue[0];
    if (!card) {
      return;
    }
    const updated = L.reviewWithGrade(card, key, TODAY);
    const nextDeck = Object.assign({}, deck, {
      cards: deck.cards.map(function (item) { return item.id === updated.id ? updated : item; })
    });
    replaceDeck(nextDeck);
    save();
    stage = "front";
    shownCardId = null;
    noticeText = "Next review " + L.dueLabel(updated.dueDay, TODAY) + ".";
    renderAll();
    if (!els.session.hidden) {
      els.flashcard.focus({ preventScroll: true });
    }
  }

  function setView(nextView) {
    view = nextView;
    noticeText = "";
    renderAll();
  }

  els.tabReview.addEventListener("click", function () { setView("review"); });
  els.tabManage.addEventListener("click", function () { setView("manage"); });
  els.emptyManageBtn.addEventListener("click", function () { setView("manage"); });

  els.deckList.addEventListener("click", function (event) {
    const button = event.target.closest(".deck-item");
    if (!button) {
      return;
    }
    state.activeDeckId = button.dataset.deckId;
    shownCardId = null;
    stage = "front";
    noticeText = "";
    save();
    renderAll();
  });

  els.newDeckForm.addEventListener("submit", function (event) {
    event.preventDefault();
    try {
      const id = L.nextId(state.decks.map(function (deck) { return deck.id; }), "d");
      const deck = L.createDeck(els.newDeckName.value, id);
      state = { activeDeckId: id, decks: state.decks.concat([deck]) };
      save();
      els.newDeckName.value = "";
      els.deckError.textContent = "";
      els.deckError.hidden = true;
      shownCardId = null;
      stage = "front";
      renderAll();
    } catch (error) {
      els.deckError.textContent = error.message;
      els.deckError.hidden = false;
    }
  });

  els.showAnswerBtn.addEventListener("click", reveal);
  els.flashcard.addEventListener("click", function () {
    if (stage === "front") {
      reveal();
    }
  });

  els.gradeButtons.addEventListener("click", function (event) {
    const button = event.target.closest(".grade-btn");
    if (!button) {
      return;
    }
    gradeCard(button.dataset.grade);
  });

  els.cardForm.addEventListener("submit", function (event) {
    event.preventDefault();
    const deck = activeDeck();
    if (!deck) {
      return;
    }
    try {
      const id = L.nextId(deck.cards.map(function (card) { return card.id; }), "c");
      const card = L.createCard(els.cardFrontInput.value, els.cardBackInput.value, id, TODAY);
      replaceDeck(L.addCard(deck, card));
      save();
      els.cardFrontInput.value = "";
      els.cardBackInput.value = "";
      els.cardError.textContent = "";
      els.cardError.hidden = true;
      renderAll();
      els.cardFrontInput.focus();
    } catch (error) {
      els.cardError.textContent = error.message;
      els.cardError.hidden = false;
    }
  });

  els.manageList.addEventListener("click", function (event) {
    const button = event.target.closest("[data-remove-card]");
    if (!button) {
      return;
    }
    const deck = activeDeck();
    if (!deck) {
      return;
    }
    try {
      replaceDeck(L.removeCard(deck, button.dataset.removeCard));
      save();
      renderAll();
    } catch (error) {
      /* card already gone; re-render keeps UI truthful */
      renderAll();
    }
  });

  els.deleteDeckBtn.addEventListener("click", function () {
    const deck = activeDeck();
    if (!deck) {
      return;
    }
    if (!window.confirm("Delete deck \u201c" + deck.name + "\u201d and all of its cards?")) {
      return;
    }
    const remaining = state.decks.filter(function (item) { return item.id !== deck.id; });
    state = {
      activeDeckId: remaining.length ? remaining[0].id : "",
      decks: remaining
    };
    save();
    shownCardId = null;
    stage = "front";
    renderAll();
  });

  document.addEventListener("keydown", function (event) {
    if (view !== "review" || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return;
    }
    const deck = activeDeck();
    if (!deck) {
      return;
    }
    const queue = L.dueCards(deck, TODAY);
    if (!queue.length) {
      return;
    }
    if (stage === "front" && (event.key === " " || event.key === "Enter")) {
      if (target && target.closest && target.closest("button")) {
        return;
      }
      event.preventDefault();
      reveal();
      return;
    }
    if (stage === "back") {
      const index = ["1", "2", "3", "4"].indexOf(event.key);
      if (index !== -1) {
        event.preventDefault();
        gradeCard(L.GRADES[index].key);
      }
    }
  });

  renderAll();
})();
