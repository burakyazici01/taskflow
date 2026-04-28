'use client';
import React, { useEffect, useState, useCallback, useRef } from 'react';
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
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { supabase } from '@/lib/supabase';
import { TaskCard } from '@/components/TaskCard';

// ─── Tipler ──────────────────────────────────────────────────────────────────

interface Column {
  id: string;
  title: string;
  position: number;
}

interface Card {
  id: string;
  title: string;
  description: string | null;
  column_id: string;
  position: number;
}

// ─── Yardımcı ─────────────────────────────────────────────────────────────────

function getColumnCards(cards: Card[], columnId: string): Card[] {
  return cards
    .filter((c) => c.column_id === columnId)
    .sort((a, b) => a.position - b.position);
}

// ─── Ana Bileşen ──────────────────────────────────────────────────────────────

export default function Home() {
  const [columns, setColumns] = useState<Column[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [isClient, setIsClient] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [newCardTitles, setNewCardTitles] = useState<Record<string, string>>({});
  const [activeCard, setActiveCard] = useState<Card | null>(null);

  // KEY FIX: useRef ile her zaman güncel cards'a erişiyoruz.
  // DnD event handler'ları closure içinde eski state'i yakalar —
  // ref bu sorunu tamamen çözer.
  const cardsRef = useRef<Card[]>([]);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  useEffect(() => {
    setIsClient(true);
    fetchData();
  }, []);

  async function fetchData() {
    const { data: cols } = await supabase.from('columns').select('*').order('position');
    const { data: crds } = await supabase.from('cards').select('*').order('position');
    setColumns(cols ?? []);
    setCards(crds ?? []);
  }

  // ─── Kart Ekleme ────────────────────────────────────────────────────────────

  const addNewCard = async (columnId: string) => {
    const title = newCardTitles[columnId]?.trim();
    if (!title) return;

    const colCards = getColumnCards(cardsRef.current, columnId);
    const position = colCards.length > 0 ? colCards[colCards.length - 1].position + 1 : 0;

    const { data, error } = await supabase
      .from('cards')
      .insert([{ title, column_id: columnId, position, description: null }])
      .select()
      .single();

    if (!error && data) {
      setCards((prev) => [...prev, data as Card]);
      setNewCardTitles((prev) => ({ ...prev, [columnId]: '' }));
    }
  };

  // ─── Kart Güncelleme ────────────────────────────────────────────────────────

  const updateCard = useCallback(async (id: string, title: string, description: string) => {
    const { error } = await supabase.from('cards').update({ title, description }).eq('id', id);
    if (!error) {
      setCards((prev) => prev.map((c) => (c.id === id ? { ...c, title, description } : c)));
    }
  }, []);

  // ─── Kart Silme ─────────────────────────────────────────────────────────────

  const deleteCard = useCallback(async (id: string) => {
    const { error } = await supabase.from('cards').delete().eq('id', id);
    if (!error) setCards((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // ─── DnD: Başlangıç ─────────────────────────────────────────────────────────

  function handleDragStart(event: DragStartEvent) {
    const card = cardsRef.current.find((c) => c.id === event.active.id);
    setActiveCard(card ?? null);
  }

  // ─── DnD: Üzerine Gelme ──────────────────────────────────────────────────────
  //
  // Sadece farklı sütuna geçişte column_id'yi günceller.
  // Aynı sütun içi sıralama dragEnd'e bırakılıyor — iki yerde aynı mantık
  // olunca state tutarsızlığı kaçınılmaz olur.

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const currentCards = cardsRef.current;
    const activeCardItem = currentCards.find((c) => c.id === activeId);
    if (!activeCardItem) return;

    const overCard = currentCards.find((c) => c.id === overId);
    const overColumnId = overCard?.column_id ?? overId; // overId sütun ID'si olabilir

    // Aynı sütundaysa dokunma — dragEnd halleder
    if (activeCardItem.column_id === overColumnId) return;

    // Farklı sütun: sadece column_id'yi güncelle
    setCards((prev) =>
      prev.map((c) => (c.id === activeId ? { ...c, column_id: overColumnId } : c))
    );
  }

  // ─── DnD: Bırakma ────────────────────────────────────────────────────────────
  //
  // cardsRef.current kullanıyoruz çünkü:
  // 1. handleDragOver zaten column_id'yi güncelledi (state async)
  // 2. ref her zaman güncel değeri tutar, closure tutmaz

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveCard(null);
    if (!over || active.id === over.id) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const currentCards = cardsRef.current;
    const activeCardItem = currentCards.find((c) => c.id === activeId);
    if (!activeCardItem) return;

    // Over hedefinin hangi sütuna ait olduğunu bul
    const overCard = currentCards.find((c) => c.id === overId);
    const overColumnId = overCard?.column_id ?? overId;

    // O sütundaki kartları sıralı al (dragOver column_id'yi çoktan güncelledi)
    const columnCards = getColumnCards(currentCards, overColumnId);

    const oldIndex = columnCards.findIndex((c) => c.id === activeId);
    const newIndex = overCard
      ? columnCards.findIndex((c) => c.id === overId)
      : columnCards.length - 1;

    const reordered =
      oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex
        ? arrayMove(columnCards, oldIndex, newIndex)
        : columnCards;

    // Position'ları temiz integer'larla yeniden ata
    const withNewPositions = reordered.map((c, i) => ({ ...c, position: i }));

    // State güncelle
    setCards((prev) => {
      const otherCards = prev.filter((c) => c.column_id !== overColumnId);
      return [...otherCards, ...withNewPositions];
    });

    // DB'ye yaz
    await Promise.all(
      withNewPositions.map((c) =>
        supabase
          .from('cards')
          .update({ column_id: c.column_id, position: c.position })
          .eq('id', c.id)
      )
    );
  }

  if (!isClient) return null;

  return (
    <div className={darkMode ? 'dark' : ''}>
      <main className="min-h-screen p-4 md:p-10 transition-colors bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">

        <div className="max-w-6xl mx-auto flex justify-between items-center mb-10">
          <h1 className="text-3xl font-black text-blue-600">TaskFlow</h1>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-3 rounded-xl bg-white dark:bg-slate-800 shadow-md"
          >
            {darkMode ? '☀️' : '🌙'}
          </button>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-6 justify-center overflow-x-auto pb-4">
            {columns.map((col) => {
              const colCards = getColumnCards(cards, col.id);
              return (
                <div
                  key={col.id}
                  id={col.id}
                  className="bg-slate-200/50 dark:bg-slate-900/50 p-5 rounded-3xl w-72 shrink-0 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="font-bold text-slate-500 uppercase text-[10px] tracking-widest">
                      {col.title}
                    </h2>
                    <span className="text-xs font-semibold text-slate-400 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                      {colCards.length}
                    </span>
                  </div>

                  <SortableContext
                    items={colCards.map((c) => c.id)}
                    strategy={verticalListSortingStrategy}
                  >
                   <div className="flex flex-col gap-3 min-h-[200px]">
                    {colCards.map((card: any) => (
                      <TaskCard
                        key={card.id}
                        id={card.id}
                        content={card.title}
                        description={card.description ?? ''}
                        onUpdate={updateCard}
                        onDelete={deleteCard}
                      />
                    ))}
                  </div>
                  </SortableContext>

                  <input
                    type="text"
                    placeholder="+ Kart ekle..."
                    value={newCardTitles[col.id] ?? ''}
                    onChange={(e) =>
                      setNewCardTitles((prev) => ({ ...prev, [col.id]: e.target.value }))
                    }
                    onKeyDown={(e) => e.key === 'Enter' && addNewCard(col.id)}
                    className="w-full mt-6 p-3 rounded-xl dark:bg-slate-800 outline-none border border-transparent focus:border-blue-500 text-sm"
                  />
                </div>
              );
            })}
          </div>

          <DragOverlay>
            {activeCard ? (
              <div className="p-4 rounded-xl shadow-2xl border bg-white dark:bg-slate-700 border-blue-500 ring-2 ring-blue-500/30 font-medium text-sm rotate-1 scale-105 cursor-grabbing">
                {activeCard.title}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>
    </div>
  );
}