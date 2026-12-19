'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  closestCorners,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { supabase } from '@/lib/supabase';
import { BoardColumn, Card, Column } from '@/components/BoardColumn';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getColumnCards(cards: Card[], columnId: string): Card[] {
  return cards
    .filter((c) => c.column_id === columnId)
    .sort((a, b) => a.position - b.position);
}

/** Re-number the cards of one column as 0..n-1, keeping their current order. */
function renumber(cards: Card[], columnId: string): Card[] {
  const ordered = getColumnCards(cards, columnId).map((c, i) => ({ ...c, position: i }));
  return [...cards.filter((c) => c.column_id !== columnId), ...ordered];
}

async function loadBoard() {
  const [colRes, cardRes] = await Promise.all([
    supabase.from('columns').select('*').order('position'),
    supabase.from('cards').select('*').order('position'),
  ]);
  return {
    columns: (colRes.data ?? []) as Column[],
    cards: (cardRes.data ?? []) as Card[],
    error: (colRes.error ?? cardRes.error)?.message ?? null,
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Home() {
  const [columns, setColumns] = useState<Column[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [newCardTitles, setNewCardTitles] = useState<Record<string, string>>({});
  const [activeCard, setActiveCard] = useState<Card | null>(null);

  // DnD handlers run inside closures that capture stale state. The ref always
  // holds the latest cards; applyCards() updates the ref and the state together.
  const cardsRef = useRef<Card[]>([]);
  const dragSnapshot = useRef<Card[]>([]);

  const applyCards = useCallback((next: Card[]) => {
    cardsRef.current = next;
    setCards(next);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  const applyBoard = useCallback(
    (board: Awaited<ReturnType<typeof loadBoard>>) => {
      if (board.error) {
        setError(board.error);
      } else {
        setError(null);
        setColumns(board.columns);
        applyCards(board.cards);
      }
      setLoading(false);
    },
    [applyCards]
  );

  // Re-read everything from the database (used to recover from failed writes).
  const fetchData = useCallback(async () => applyBoard(await loadBoard()), [applyBoard]);

  useEffect(() => {
    let cancelled = false;
    loadBoard().then((board) => {
      if (!cancelled) applyBoard(board);
    });
    return () => {
      cancelled = true;
    };
  }, [applyBoard]);

  // ─── Add card ──────────────────────────────────────────────────────────────

  const addNewCard = async (columnId: string) => {
    const title = newCardTitles[columnId]?.trim();
    if (!title) return;

    const colCards = getColumnCards(cardsRef.current, columnId);
    const position = colCards.length > 0 ? colCards[colCards.length - 1].position + 1 : 0;

    const { data, error: insertError } = await supabase
      .from('cards')
      .insert([{ title, column_id: columnId, position, description: null }])
      .select()
      .single();

    if (insertError || !data) {
      setError(insertError?.message ?? 'Could not add the card.');
      return;
    }
    applyCards([...cardsRef.current, data as Card]);
    setNewCardTitles((prev) => ({ ...prev, [columnId]: '' }));
  };

  // ─── Update card ───────────────────────────────────────────────────────────

  const updateCard = useCallback(
    async (id: string, title: string, description: string) => {
      const { error: updateError } = await supabase
        .from('cards')
        .update({ title, description })
        .eq('id', id);
      if (updateError) {
        setError(updateError.message);
        return;
      }
      applyCards(cardsRef.current.map((c) => (c.id === id ? { ...c, title, description } : c)));
    },
    [applyCards]
  );

  // ─── Delete card ───────────────────────────────────────────────────────────

  const deleteCard = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from('cards').delete().eq('id', id);
      if (deleteError) {
        setError(deleteError.message);
        return;
      }
      applyCards(cardsRef.current.filter((c) => c.id !== id));
    },
    [applyCards]
  );

  // ─── Drag and drop ─────────────────────────────────────────────────────────

  /** Resolve which column a drop target belongs to (a card or a column itself). */
  function targetColumnId(overId: string, current: Card[]): string {
    return current.find((c) => c.id === overId)?.column_id ?? overId;
  }

  function handleDragStart(event: DragStartEvent) {
    dragSnapshot.current = cardsRef.current;
    setActiveCard(cardsRef.current.find((c) => c.id === event.active.id) ?? null);
  }

  // While dragging, only move the card to the hovered column. Ordering inside
  // a column is decided once, on drop.
  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const current = cardsRef.current;
    const dragged = current.find((c) => c.id === active.id);
    if (!dragged) return;

    const overColumn = targetColumnId(over.id as string, current);
    if (dragged.column_id === overColumn) return;

    applyCards(current.map((c) => (c.id === dragged.id ? { ...c, column_id: overColumn } : c)));
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveCard(null);

    const before = dragSnapshot.current;
    if (!over) {
      // Dropped outside the board: undo any column change made while dragging.
      applyCards(before);
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;
    const current = cardsRef.current;
    const dragged = current.find((c) => c.id === activeId);
    if (!dragged) return;

    const destination = targetColumnId(overId, current);
    const destCards = getColumnCards(current, destination);
    const oldIndex = destCards.findIndex((c) => c.id === activeId);
    const overIndex = destCards.findIndex((c) => c.id === overId);
    const newIndex = overIndex !== -1 ? overIndex : destCards.length - 1;

    // Note: activeId === overId is normal after a cross-column move
    // (the card is hovering over itself), so it must NOT return early.
    let next = current;
    if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
      const reordered = arrayMove(destCards, oldIndex, newIndex);
      next = [...current.filter((c) => c.column_id !== destination), ...reordered];
    }

    // Clean integer positions for the destination and the column it came from.
    const origin = before.find((c) => c.id === activeId)?.column_id ?? destination;
    next = renumber(next, destination);
    if (origin !== destination) next = renumber(next, origin);
    applyCards(next);

    // Persist only the cards whose column or position actually changed.
    const changed = next.filter((c) => {
      const old = before.find((b) => b.id === c.id);
      return !old || old.column_id !== c.column_id || old.position !== c.position;
    });
    const results = await Promise.all(
      changed.map((c) =>
        supabase.from('cards').update({ column_id: c.column_id, position: c.position }).eq('id', c.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setError(failed.error.message);
      void fetchData(); // resync with the database
    }
  }

  function handleDragCancel() {
    setActiveCard(null);
    applyCards(dragSnapshot.current);
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className={darkMode ? 'dark' : ''}>
      <main className="min-h-screen p-4 md:p-10 transition-colors bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
        <div className="max-w-6xl mx-auto flex justify-between items-center mb-10">
          <h1 className="text-3xl font-black text-blue-600">TaskFlow</h1>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-3 rounded-xl bg-white dark:bg-slate-800 shadow-md"
            aria-label="Toggle dark mode"
          >
            {darkMode ? '☀️' : '🌙'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="max-w-6xl mx-auto mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-semibold">
              ✕
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-center text-slate-400">Loading…</p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <div className="flex gap-6 justify-center overflow-x-auto pb-4">
              {columns.map((col) => (
                <BoardColumn
                  key={col.id}
                  column={col}
                  cards={getColumnCards(cards, col.id)}
                  newTitle={newCardTitles[col.id] ?? ''}
                  onNewTitleChange={(value) =>
                    setNewCardTitles((prev) => ({ ...prev, [col.id]: value }))
                  }
                  onAdd={() => addNewCard(col.id)}
                  onUpdate={updateCard}
                  onDelete={deleteCard}
                />
              ))}
            </div>

            <DragOverlay>
              {activeCard ? (
                <div className="p-4 rounded-xl shadow-2xl border bg-white dark:bg-slate-700 border-blue-500 ring-2 ring-blue-500/30 font-medium text-sm rotate-1 scale-105 cursor-grabbing">
                  {activeCard.title}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </main>
    </div>
  );
}
