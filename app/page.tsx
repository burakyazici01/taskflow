'use client';
import React, { useEffect, useState } from 'react';
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { supabase } from '@/lib/supabase';
import { TaskCard } from '@/components/TaskCard';

export default function Home() {
  const [columns, setColumns] = useState<any[]>([]);
  const [cards, setCards] = useState<any[]>([]);
  const [isClient, setIsClient] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [newCardTitles, setNewCardTitles] = useState<{ [key: string]: string }>({});

  const sensors = useSensors(useSensor(PointerSensor));

  useEffect(() => {
    setIsClient(true);
    fetchData();
  }, []);

  async function fetchData() {
    const { data: cols } = await supabase.from('columns').select('*').order('position');
    const { data: crds } = await supabase.from('cards').select('*').order('position');
    setColumns(cols || []);
    setCards(crds || []);
  }

  const addNewCard = async (columnId: string) => {
    const title = newCardTitles[columnId];
    if (!title?.trim()) return;
    const { data } = await supabase
      .from('cards')
      .insert([{ title, column_id: columnId, position: cards.length + 1 }])
      .select();
    if (data) {
      setCards([...cards, data[0]]);
      setNewCardTitles({ ...newCardTitles, [columnId]: '' });
    }
  };

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    // Sürüklenen kartın veritabanındaki ID'sini ve mevcut sütununu bul
    const activeCard = cards.find((c) => c.id === activeId);
    if (!activeCard) return;

    // Üzerine gelinen şey bir sütun mu yoksa başka bir kart mı?
    const overColumnId = columns.find((c) => c.id === overId)
      ? overId
      : cards.find((c) => c.id === overId)?.column_id;

    if (overColumnId) {
      if (activeCard.column_id !== overColumnId) {
        // SÜTUN DEĞİŞTİRME
        setCards((prev) =>
          prev.map((c) => (c.id === activeId ? { ...c, column_id: overColumnId } : c))
        );
        supabase.from('cards').update({ column_id: overColumnId }).eq('id', activeId).then();
      } else {
        // AYNI SÜTUN İÇİNDE SIRALAMA
        const oldIndex = cards.findIndex((c) => c.id === activeId);
        const newIndex = cards.findIndex((c) => c.id === overId);
        if (oldIndex !== newIndex) {
          setCards((prev) => arrayMove(prev, oldIndex, newIndex));
        }
      }
    }
  }

  if (!isClient) return null;

  return (
    <div className={darkMode ? 'dark' : ''}>
      <main className="min-h-screen p-8 transition-colors bg-gray-100 dark:bg-slate-950 text-slate-900 dark:text-white">
        
        <div className="max-w-6xl mx-auto flex justify-between items-center mb-10">
          <h1 className="text-3xl font-bold text-blue-600">TaskFlow</h1>
          <button onClick={() => setDarkMode(!darkMode)} className="p-2 bg-white dark:bg-slate-800 rounded-lg shadow">
            {darkMode ? '☀️ Gündüz' : '🌙 Gece'}
          </button>
        </div>
        
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="flex gap-6 justify-center">
            {columns.map((col) => (
              <div key={col.id} className="bg-gray-200 dark:bg-slate-900 p-4 rounded-xl w-72 min-h-[400px]">
                <h2 className="font-bold mb-4 text-gray-600 dark:text-gray-400 uppercase text-xs tracking-widest">{col.title}</h2>
                
                <SortableContext items={cards.filter(c => c.column_id === col.id).map(c => c.id)} strategy={verticalListSortingStrategy}>
                  <div className="flex flex-col gap-3">
                    {cards
                      .filter((card) => card.column_id === col.id)
                      .map((card) => (
                        <TaskCard key={card.id} id={card.id} content={card.title} />
                      ))}
                  </div>
                </SortableContext>

                <input 
                  type="text"
                  placeholder="+ Yeni görev"
                  value={newCardTitles[col.id] || ''}
                  onChange={(e) => setNewCardTitles({...newCardTitles, [col.id]: e.target.value})}
                  onKeyDown={(e) => e.key === 'Enter' && addNewCard(col.id)}
                  className="w-full mt-4 p-2 rounded bg-white dark:bg-slate-800 border-none outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
        </DndContext>
      </main>
    </div>
  );
}