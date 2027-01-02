import { useEffect, useRef, useState } from "react";
import { BookOpen, Eye, Github, Layers, Plus, Trash2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const L = window.FlashcardsLogic;
const TODAY = L.dayFromDate(new Date());

const GRADE_TONES = {
  again: "hover:border-destructive/60 hover:bg-destructive/10 focus-visible:ring-destructive/30",
  hard: "hover:border-warning/60 hover:bg-warning/10 focus-visible:ring-warning/30",
  good: "hover:border-success/60 hover:bg-success/10 focus-visible:ring-success/30",
  easy: "hover:border-info/60 hover:bg-info/10 focus-visible:ring-info/30",
};

const GRADE_LABEL_TONES = {
  again: "text-destructive",
  hard: "text-warning",
  good: "text-success",
  easy: "text-info",
};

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
    // storage unavailable: session-only
  }
}

function starterState() {
  let deck = L.createDeck("Starter deck", "d1");
  const samples = [
    [
      "What does SM-2 stand for?",
      "SuperMemo 2, the spaced-repetition algorithm behind most flashcard apps.",
    ],
    [
      "In SM-2, which quality means a perfect answer?",
      "5. 4 is good, 3 is hard, and anything below 3 counts as a lapse.",
    ],
    [
      "After two successful reviews, what is the next interval?",
      "6 days. The first successful review schedules 1 day.",
    ],
    [
      "What happens after a lapse?",
      "Repetitions reset to 0 and the card is scheduled again tomorrow.",
    ],
  ];
  samples.forEach((pair, index) => {
    deck = L.addCard(deck, L.createCard(pair[0], pair[1], `c${index + 1}`, TODAY));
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

function Kbd({ children }) {
  return (
    <kbd className="inline-block rounded border border-current px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none opacity-75">
      {children}
    </kbd>
  );
}

function EmptyPanel({ title, text, onManage }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed bg-card/60 px-6 py-12 text-center">
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <BookOpen className="size-5" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{text}</p>
      {onManage ? (
        <Button type="button" variant="outline" className="mt-5" onClick={onManage}>
          Manage cards
        </Button>
      ) : null}
    </div>
  );
}

function StatsBar({ stats }) {
  const items = [
    { label: "Due", value: String(stats.due) },
    { label: "New", value: String(stats.fresh) },
    { label: "Mature", value: String(stats.mature) },
    { label: "Total", value: String(stats.total) },
    { label: "Avg ease", value: stats.total ? stats.avgEase.toFixed(2) : "—" },
  ];
  const maturePct = stats.total ? Math.round((stats.mature / stats.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Deck statistics">
        {items.map((item) => (
          <li
            key={item.label}
            className="flex items-baseline justify-between gap-2 rounded-lg border bg-card px-3 py-2 sm:flex-col sm:items-start sm:gap-0.5"
          >
            <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
            <span className="text-base font-semibold tabular-nums">{item.value}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <Progress value={maturePct} className="h-1.5 flex-1" aria-label="Mature cards" />
        <span className="shrink-0 text-xs text-muted-foreground">
          {stats.mature} of {stats.total} mature
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState(loadState);
  const [view, setView] = useState("review");
  const [stage, setStage] = useState("front");
  const [shownCardId, setShownCardId] = useState(null);
  const [noticeText, setNoticeText] = useState("");
  const [newDeckName, setNewDeckName] = useState("");
  const [deckError, setDeckError] = useState("");
  const [cardFront, setCardFront] = useState("");
  const [cardBack, setCardBack] = useState("");
  const [cardError, setCardError] = useState("");

  const flashcardRef = useRef(null);
  const frontInputRef = useRef(null);
  const focusCardRef = useRef(false);

  const deck = state.decks.length
    ? state.decks.find((item) => item.id === state.activeDeckId) || state.decks[0]
    : null;
  const activeDeckId = deck ? deck.id : "";
  const queue = deck ? L.dueCards(deck, TODAY) : [];
  const stats = deck
    ? L.deckStats(deck, TODAY)
    : { total: 0, due: 0, fresh: 0, mature: 0, avgEase: 0 };
  const currentCard = queue[0] || null;
  const displayStage = currentCard && shownCardId === currentCard.id ? stage : "front";

  let nextDueText = "";
  if (deck && deck.cards.length && !currentCard) {
    const next = L.nextDueDay(deck, TODAY);
    nextDueText =
      next === null
        ? "Nothing is scheduled. Add cards or check back later."
        : "Next card due " + L.dueLabel(next, TODAY) + ".";
  }

  useEffect(() => {
    if (view !== "review") {
      return;
    }
    if (!deck || !deck.cards.length || !queue.length) {
      setStage("front");
      setShownCardId(null);
      return;
    }
    if (shownCardId !== queue[0].id) {
      setShownCardId(queue[0].id);
      setStage("front");
    }
  }, [view, deck, queue, shownCardId]);

  useEffect(() => {
    if (!focusCardRef.current) {
      return;
    }
    focusCardRef.current = false;
    if (flashcardRef.current) {
      flashcardRef.current.focus({ preventScroll: true });
    }
  });

  function saveState(nextState) {
    setState(nextState);
    storageSet(L.STORAGE_KEY, L.serializeState(nextState));
  }

  function replaceDeck(updated) {
    return {
      activeDeckId: state.activeDeckId,
      decks: state.decks.map((item) => (item.id === updated.id ? updated : item)),
    };
  }

  function selectDeck(deckId) {
    saveState({ activeDeckId: deckId, decks: state.decks });
    setShownCardId(null);
    setStage("front");
    setNoticeText("");
  }

  function changeView(nextView) {
    setView(nextView);
    setNoticeText("");
  }

  function handleAddDeck(event) {
    event.preventDefault();
    try {
      const id = L.nextId(
        state.decks.map((item) => item.id),
        "d"
      );
      const newDeck = L.createDeck(newDeckName, id);
      saveState({ activeDeckId: id, decks: state.decks.concat([newDeck]) });
      setNewDeckName("");
      setDeckError("");
      setShownCardId(null);
      setStage("front");
      setNoticeText("");
    } catch (error) {
      setDeckError(error.message);
    }
  }

  function reveal() {
    if (displayStage !== "front" || !currentCard) {
      return;
    }
    setShownCardId(currentCard.id);
    setStage("back");
    setNoticeText("");
    focusCardRef.current = true;
  }

  function gradeCard(key) {
    if (!deck || !currentCard) {
      return;
    }
    const updated = L.reviewWithGrade(currentCard, key, TODAY);
    const nextDeck = Object.assign({}, deck, {
      cards: deck.cards.map((item) => (item.id === updated.id ? updated : item)),
    });
    saveState(replaceDeck(nextDeck));
    setStage("front");
    setShownCardId(null);
    setNoticeText("Next review " + L.dueLabel(updated.dueDay, TODAY) + ".");
    focusCardRef.current = true;
  }

  function handleAddCard(event) {
    event.preventDefault();
    if (!deck) {
      return;
    }
    try {
      const id = L.nextId(
        deck.cards.map((card) => card.id),
        "c"
      );
      const card = L.createCard(cardFront, cardBack, id, TODAY);
      saveState(replaceDeck(L.addCard(deck, card)));
      setCardFront("");
      setCardBack("");
      setCardError("");
      if (frontInputRef.current) {
        frontInputRef.current.focus();
      }
    } catch (error) {
      setCardError(error.message);
    }
  }

  function handleRemoveCard(cardId) {
    if (!deck) {
      return;
    }
    try {
      saveState(replaceDeck(L.removeCard(deck, cardId)));
    } catch (error) {
      // card already gone; the rendered state already reflects it
    }
  }

  function handleDeleteDeck() {
    if (!deck) {
      return;
    }
    if (!window.confirm("Delete deck \u201c" + deck.name + "\u201d and all of its cards?")) {
      return;
    }
    const remaining = state.decks.filter((item) => item.id !== deck.id);
    saveState({
      activeDeckId: remaining.length ? remaining[0].id : "",
      decks: remaining,
    });
    setShownCardId(null);
    setStage("front");
    setNoticeText("");
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (view !== "review" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select") {
        return;
      }
      if (!deck) {
        return;
      }
      if (!queue.length) {
        return;
      }
      if (displayStage === "front" && (event.key === " " || event.key === "Enter")) {
        if (target && target.closest && target.closest("button")) {
          return;
        }
        event.preventDefault();
        reveal();
        return;
      }
      if (displayStage === "back") {
        const index = ["1", "2", "3", "4"].indexOf(event.key);
        if (index !== -1) {
          event.preventDefault();
          gradeCard(L.GRADES[index].key);
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [view, state, stage, shownCardId, deck, queue, currentCard, displayStage]);

  return (
    <div id="top" className="bg-ambient flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a
            href="#top"
            className="flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Layers className="size-5" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-base font-semibold leading-tight tracking-tight">
                Flashcards
              </span>
              <span className="truncate text-xs text-muted-foreground">
                Study a little every day. SM-2 scheduling keeps your data in this browser.
              </span>
            </span>
          </a>
          <nav className="flex shrink-0 items-center gap-1" aria-label="Site">
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
              <a
                href="https://github.com/parth-3010/flashcards"
                target="_blank"
                rel="noreferrer"
                aria-label="Flashcards source on GitHub"
              >
                <Github aria-hidden="true" />
                <span className="hidden sm:inline">GitHub</span>
              </a>
            </Button>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main className="relative flex-1">
        <div
          className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-64 opacity-60 [mask-image:radial-gradient(ellipse_60%_80%_at_50%_0%,black,transparent)]"
          aria-hidden="true"
        />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
            <aside aria-label="Decks" className="lg:sticky lg:top-20">
              <Card className="gap-4 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    Decks
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 px-4">
                  <div className="flex flex-col gap-1" role="tablist" aria-label="Your decks">
                    {state.decks.length === 0 ? (
                      <p className="px-1 py-1 text-sm text-muted-foreground">
                        No decks yet. Add one below.
                      </p>
                    ) : (
                      state.decks.map((item) => {
                        const due = L.dueCards(item, TODAY).length;
                        const active = item.id === activeDeckId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            data-deck-id={item.id}
                            onClick={() => selectDeck(item.id)}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                              active
                                ? "border-primary/70 bg-accent text-foreground shadow-xs"
                                : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                            )}
                          >
                            <span className="truncate">{item.name}</span>
                            <Badge
                              variant={due > 0 ? "outline" : "secondary"}
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                                due > 0
                                  ? "border-primary/25 bg-primary/15 text-amber-800 dark:text-primary"
                                  : "text-muted-foreground"
                              )}
                            >
                              {due === 0
                                ? `${item.cards.length} card${item.cards.length === 1 ? "" : "s"}`
                                : `${due} due`}
                            </Badge>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <Separator />

                  <form onSubmit={handleAddDeck} className="flex flex-col gap-2" noValidate>
                    <label htmlFor="new-deck-name" className="sr-only">
                      New deck name
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="new-deck-name"
                        type="text"
                        placeholder="New deck name"
                        maxLength={40}
                        autoComplete="off"
                        value={newDeckName}
                        onChange={(event) => setNewDeckName(event.target.value)}
                        aria-invalid={deckError ? "true" : undefined}
                        aria-describedby={deckError ? "deck-error" : undefined}
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        className="h-9 shrink-0 gap-1 px-2.5"
                      >
                        <Plus aria-hidden="true" />
                        Add
                      </Button>
                    </div>
                    {deckError ? (
                      <p id="deck-error" role="alert" className="text-xs font-medium text-destructive">
                        {deckError}
                      </p>
                    ) : null}
                  </form>
                </CardContent>
              </Card>
            </aside>

            <section className="min-w-0" aria-label="Workspace">
              <Tabs value={view} onValueChange={changeView} className="gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {deck ? deck.name : "No deck selected"}
                  </h1>
                  <TabsList aria-label="Deck view">
                    <TabsTrigger value="review">Review</TabsTrigger>
                    <TabsTrigger value="manage">Manage cards</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="review" className="mt-0 flex flex-col gap-4">
                  <StatsBar stats={stats} />

                  <p
                    role="status"
                    aria-live="polite"
                    className="min-h-5 text-sm font-medium text-success"
                  >
                    {noticeText}
                  </p>

                  {!deck ? (
                    <EmptyPanel
                      title="No decks yet"
                      text="Create a deck in the sidebar to start studying."
                    />
                  ) : !deck.cards.length ? (
                    <EmptyPanel
                      title="This deck is empty"
                      text="Add a few cards in Manage cards and they will be due today."
                      onManage={() => changeView("manage")}
                    />
                  ) : !currentCard ? (
                    <EmptyPanel
                      title="All caught up"
                      text={nextDueText}
                      onManage={() => changeView("manage")}
                    />
                  ) : (
                    <div className="flex flex-col gap-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        {queue.length} card{queue.length === 1 ? "" : "s"} due now
                      </p>

                      <article
                        ref={flashcardRef}
                        tabIndex={-1}
                        aria-live="polite"
                        onClick={() => {
                          if (displayStage === "front") {
                            reveal();
                          }
                        }}
                        className={cn(
                          "flex min-h-[220px] flex-col justify-center gap-4 rounded-2xl border bg-card p-6 text-card-foreground shadow-lg shadow-black/5 transition-shadow outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:p-8 dark:shadow-black/30",
                          displayStage === "front" && "cursor-pointer hover:border-primary/40"
                        )}
                      >
                        <div>
                          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                            Question
                          </span>
                          <p className="whitespace-pre-wrap break-words font-serif text-2xl leading-snug sm:text-[27px]">
                            {currentCard.front}
                          </p>
                        </div>
                        {displayStage === "back" ? (
                          <div className="border-t border-dashed pt-4">
                            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                              Answer
                            </span>
                            <p className="whitespace-pre-wrap break-words font-serif text-xl leading-snug text-card-foreground/90 sm:text-[22px]">
                              {currentCard.back}
                            </p>
                          </div>
                        ) : null}
                      </article>

                      {displayStage === "front" ? (
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            size="lg"
                            onClick={reveal}
                            className="w-full sm:w-auto sm:min-w-64"
                          >
                            <Eye aria-hidden="true" />
                            Show answer
                            <Kbd>Space</Kbd>
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          <p className="text-center text-sm text-muted-foreground">
                            How did you do? Press <Kbd>1</Kbd>–<Kbd>4</Kbd> or click a button.
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {L.GRADES.map((grade) => {
                              const updated = L.reviewWithGrade(currentCard, grade.key, TODAY);
                              const when =
                                grade.key === "again"
                                  ? "tomorrow"
                                  : L.intervalLabel(updated.interval);
                              return (
                                <button
                                  key={grade.key}
                                  type="button"
                                  data-grade={grade.key}
                                  onClick={() => gradeCard(grade.key)}
                                  className={cn(
                                    "flex flex-col items-center gap-0.5 rounded-xl border border-border bg-card px-2 py-3 text-center text-card-foreground shadow-xs transition-colors outline-none focus-visible:ring-[3px] active:translate-y-px",
                                    GRADE_TONES[grade.key]
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "text-sm font-semibold",
                                      GRADE_LABEL_TONES[grade.key]
                                    )}
                                  >
                                    {grade.label} ({grade.shortcut})
                                  </span>
                                  <span className="text-xs text-muted-foreground">{when}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="manage" className="mt-0 flex flex-col gap-4">
                  <Card className="gap-4 py-5">
                    <CardContent className="px-5">
                      <form onSubmit={handleAddCard} className="flex flex-col gap-4" noValidate>
                        <div className="grid gap-4">
                          <div className="grid gap-1.5">
                            <label
                              htmlFor="card-front-input"
                              className="text-xs font-semibold text-muted-foreground"
                            >
                              Front (question)
                            </label>
                            <Textarea
                              id="card-front-input"
                              ref={frontInputRef}
                              rows={2}
                              placeholder="e.g. What is the capital of Japan?"
                              maxLength={300}
                              value={cardFront}
                              onChange={(event) => setCardFront(event.target.value)}
                              aria-invalid={cardError ? "true" : undefined}
                              aria-describedby={cardError ? "card-error" : undefined}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <label
                              htmlFor="card-back-input"
                              className="text-xs font-semibold text-muted-foreground"
                            >
                              Back (answer)
                            </label>
                            <Textarea
                              id="card-back-input"
                              rows={2}
                              placeholder="e.g. Tokyo"
                              maxLength={500}
                              value={cardBack}
                              onChange={(event) => setCardBack(event.target.value)}
                            />
                          </div>
                        </div>
                        {cardError ? (
                          <p
                            id="card-error"
                            role="alert"
                            className="text-sm font-medium text-destructive"
                          >
                            {cardError}
                          </p>
                        ) : null}
                        <div>
                          <Button type="submit" className="min-w-32">
                            <Plus aria-hidden="true" />
                            Add card
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>

                  <Card className="gap-4 py-5">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-5">
                      <CardTitle className="flex items-baseline gap-1.5 text-lg">
                        Cards
                        {deck ? (
                          <span className="text-sm font-medium text-muted-foreground">
                            ({deck.cards.length})
                          </span>
                        ) : null}
                      </CardTitle>
                      {deck ? (
                        <Button
                          type="button"
                          variant="link"
                          onClick={handleDeleteDeck}
                          className="h-auto p-0 text-xs text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 aria-hidden="true" />
                          Delete deck
                        </Button>
                      ) : null}
                    </CardHeader>
                    <CardContent className="px-5">
                      {!deck ? (
                        <p className="text-sm text-muted-foreground">Create a deck first.</p>
                      ) : deck.cards.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No cards yet. Add one above.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {deck.cards.map((card) => {
                            const fresh = card.repetitions === 0 && card.interval === 0;
                            const dueText = fresh
                              ? card.dueDay <= TODAY
                                ? "New \u00b7 due today"
                                : "New \u00b7 due " + L.dueLabel(card.dueDay, TODAY)
                              : "Every " +
                                L.intervalLabel(card.interval) +
                                " \u00b7 next " +
                                L.dueLabel(card.dueDay, TODAY);
                            return (
                              <li
                                key={card.id}
                                className="flex items-start gap-3 rounded-lg border bg-secondary/60 px-3 py-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-sm font-semibold">{card.front}</p>
                                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                                    {card.back}
                                  </p>
                                  <p className="mt-1.5 text-xs text-muted-foreground">
                                    {dueText} · ease {card.ease.toFixed(2)}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-7 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`Delete card: ${card.front}`}
                                  data-remove-card={card.id}
                                  onClick={() => handleRemoveCard(card.id)}
                                >
                                  <X className="size-4" aria-hidden="true" />
                                </Button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t bg-background/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:px-6 sm:text-left">
          <p>
            Flashcards stores everything in <code className="font-mono">localStorage</code>.
            Clearing site data resets your decks.
          </p>
          <p className="shrink-0">© 2027 Parth · MIT</p>
        </div>
      </footer>
    </div>
  );
}
