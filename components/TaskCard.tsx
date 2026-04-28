'use client';
import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface TaskCardProps {
  id: string;
  content: string;
  description: string;
  onUpdate: (id: string, title: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function TaskCard({ id, content, description, onUpdate, onDelete }: TaskCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(content);
  const [editDescription, setEditDescription] = useState(description);
  const [isSaving, setIsSaving] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Translate.toString(transform), // Scale/skew etkilememesi için Translate (Transform değil)
    transition,
    zIndex: isDragging ? 100 : 1,
    opacity: isDragging ? 0.35 : 1,
    touchAction: 'none',
  };

  async function handleSave() {
    if (!editTitle.trim()) return;
    setIsSaving(true);
    await onUpdate(id, editTitle.trim(), editDescription);
    setIsSaving(false);
    setIsEditing(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      // Değişiklikleri geri al
      setEditTitle(content);
      setEditDescription(description);
      setIsEditing(false);
    }
  }

  return (
    <>
      {/* ─── Kart ─────────────────────────────────────────────────────────── */}
      <div
        ref={setNodeRef}
        style={style}
        className={`
          group relative p-4 rounded-xl shadow-sm border font-medium text-sm transition-all duration-150
          ${isDragging
            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 ring-2 ring-blue-500/20'
            : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 dark:text-slate-100 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md'
          }
        `}
      >
        {/* Sürükleme tutacağı (tüm kart) */}
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
          <p className="leading-snug pr-8">{content}</p>
          {description && (
            <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500 font-normal line-clamp-2">
              {description}
            </p>
          )}
        </div>

        {/* Düzenleme butonu — hover'da görünür */}
        <button
          onClick={() => setIsEditing(true)}
          className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30"
          title="Düzenle"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
      </div>

      {/* ─── Düzenleme Modalı ──────────────────────────────────────────────── */}
      {isEditing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setIsEditing(false)}
          onKeyDown={handleKeyDown}
        >
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 border border-slate-200 dark:border-slate-700">
            <h3 className="text-base font-semibold text-slate-800 dark:text-white mb-4">
              Kartı Düzenle
            </h3>

            {/* Başlık */}
            <div className="mb-4">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wide">
                Başlık
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
                autoFocus
              />
            </div>

            {/* Açıklama */}
            <div className="mb-6">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wide">
                Açıklama
              </label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition resize-none"
                placeholder="Açıklama ekle..."
              />
            </div>

            {/* Aksiyonlar */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  if (confirm('Bu kartı silmek istediğine emin misin?')) {
                    onDelete(id);
                    setIsEditing(false);
                  }
                }}
                className="text-xs text-red-400 hover:text-red-600 transition px-2 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                Sil
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setEditTitle(content);
                    setEditDescription(description);
                    setIsEditing(false);
                  }}
                  className="px-4 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  İptal
                </button>
                <button
                  onClick={handleSave}
                  disabled={isSaving || !editTitle.trim()}
                  className="px-4 py-2 text-sm rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold transition"
                >
                  {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}