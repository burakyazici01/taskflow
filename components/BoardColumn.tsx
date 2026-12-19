'use client';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { TaskCard } from '@/components/TaskCard';

export interface Column {
  id: string;
  title: string;
  position: number;
}

export interface Card {
  id: string;
  title: string;
  description: string | null;
  column_id: string;
  position: number;
}

interface BoardColumnProps {
  column: Column;
  cards: Card[];
  newTitle: string;
  onNewTitleChange: (value: string) => void;
  onAdd: () => void;
  onUpdate: (id: string, title: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function BoardColumn({
  column,
  cards,
  newTitle,
  onNewTitleChange,
  onAdd,
  onUpdate,
  onDelete,
}: BoardColumnProps) {
  // Registering the column as a droppable makes it possible to drop a card
  // into an empty column (the column id is then the `over` id).
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className={`bg-slate-200/50 dark:bg-slate-900/50 p-5 rounded-3xl w-72 shrink-0 border transition-colors ${
        isOver
          ? 'border-blue-400 dark:border-blue-500'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-bold text-slate-500 uppercase text-[10px] tracking-widest">
          {column.title}
        </h2>
        <span className="text-xs font-semibold text-slate-400 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full">
          {cards.length}
        </span>
      </div>

      <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-3 min-h-[200px]">
          {cards.map((card) => (
            <TaskCard
              key={card.id}
              id={card.id}
              content={card.title}
              description={card.description ?? ''}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))}
        </div>
      </SortableContext>

      <input
        type="text"
        placeholder="+ Add a card..."
        value={newTitle}
        onChange={(e) => onNewTitleChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onAdd()}
        className="w-full mt-6 p-3 rounded-xl dark:bg-slate-800 outline-none border border-transparent focus:border-blue-500 text-sm"
      />
    </div>
  );
}
