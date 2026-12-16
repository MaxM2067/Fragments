import React, { useState } from 'react';
import { Category } from '../types';
import { Trash2, Plus, GripVertical } from 'lucide-react';
import { Reorder, useDragControls } from 'framer-motion';

const COZY_PALETTE = [
  '#94A3B8', // slate
  '#38BDF8', // cerulean
  '#A5B4FC', // dusty purple
  '#6366F1', // indigo
  '#475569', // dark slate
  '#F472B6', // pink
  '#FB923C', // orange
  '#4ADE80', // emerald
  '#2DD4BF', // teal
];

interface CategorySettingsItemProps {
  category: Category;
  children: (controls: ReturnType<typeof useDragControls>) => React.ReactNode;
}

const CategorySettingsItem: React.FC<CategorySettingsItemProps> = ({ category, children }) => {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={category}
      dragListener={false}
      dragControls={controls}
      className="rounded-block bg-slate-50 border border-[var(--color-border)]"
    >
      {children(controls)}
    </Reorder.Item>
  );
};

export default function CategoryManager({ title, categories, setCategories }: {
  title: string;
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
}) {
  const [newCatName, setNewCatName] = useState('');
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const addCategory = () => {
    if (!newCatName.trim()) return;
    const randomColor = COZY_PALETTE[Math.floor(Math.random() * COZY_PALETTE.length)];

    setCategories(prev => [...prev, {
      id: `cat-${crypto.randomUUID()}`,
      name: newCatName.trim(),
      color: randomColor
    }]);
    setNewCatName('');
  };

  const updateColor = (id: string, color: string) => {
    setCategories(prev => prev.map(c => c.id === id ? { ...c, color } : c));
  };

  const updateName = (id: string, name: string) => {
    setCategories(prev => prev.map(c => c.id === id ? { ...c, name } : c));
  };

  const deleteCategory = (id: string) => {
    if (categories.length <= 1) return;
    setCategories(prev => prev.filter(c => c.id !== id));
  };

  return (
      <details className="space-y-3">
        <summary className="min-h-11 cursor-pointer px-2 py-3 text-sm font-semibold active:scale-95">{title} <span className="text-slate-500">({categories.length})</span></summary>
        <div className="surface-panel space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={e => setNewCatName(e.target.value)}
              aria-label="New category name"
              placeholder="New category..."
              className="flex-1 min-w-0 bg-white px-3 py-3 rounded-block text-sm outline-none border border-[var(--color-border)] focus:border-emerald-600 font-semibold"
            />
            <button
              aria-label="Add category"
              onClick={addCategory}
              className="bg-emerald-600 text-white px-3 py-3 rounded-block active:scale-95 transition-transform border border-emerald-700"
            >
              <Plus size={20} strokeWidth={3} />
            </button>
          </div>

          <Reorder.Group axis="y" values={categories} onReorder={setCategories} className="space-y-1">
            {categories.map(cat => (
              <CategorySettingsItem key={cat.id} category={cat}>
                {controls => (
                  <>
                    <div className="category-settings-row">
                      <button
                        type="button"
                        aria-label={`Drag to reorder ${cat.name}`}
                        onPointerDown={event => controls.start(event)}
                        className="category-drag-handle flex items-center justify-center cursor-grab active:cursor-grabbing text-slate-500 shrink-0"
                      >
                        <GripVertical size={16} />
                      </button>

                      <button
                        aria-label={`Choose color for ${cat.name}`}
                        aria-expanded={editingColorId === cat.id}
                        onClick={() => setEditingColorId(editingColorId === cat.id ? null : cat.id)}
                        className="w-11 h-11 flex items-center justify-center rounded-block shrink-0 active:scale-95"
                      >
                        <span className="w-5 h-5 rounded-full" style={{ backgroundColor: cat.color }} />
                      </button>

                      <input
                        type="text"
                        aria-label="Category name"
                        value={cat.name}
                        onChange={e => updateName(cat.id, e.target.value)}
                        className="flex-1 bg-transparent border-none outline-none font-semibold text-sm min-w-0"
                      />

                      <div className="flex items-center">
                        <button
                          aria-label={`Delete ${cat.name} category`}
                          disabled={categories.length <= 1}
                          onClick={() => deleteCategory(cat.id)}
                          className="text-slate-500 hover:text-rose-600 p-2 transition-colors active:scale-95"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>

                  {editingColorId === cat.id && (
                    <div
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 pt-1 border-t border-[var(--color-border)]">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-3">Custom Palette</p>
                        <div className="flex flex-wrap gap-2">
                          {COZY_PALETTE.map(color => (
                            <button
                              key={color}
                              aria-label={`Choose ${color}`}
                              aria-pressed={cat.color === color}
                              onClick={() => updateColor(cat.id, color)}
                              className={`w-11 h-11 rounded-block border transition-colors ${cat.color === color ? 'border-slate-800 ring-2 ring-slate-300' : 'border-transparent'}`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                          <div className="w-11 h-11 rounded-block border border-dashed border-slate-300 flex items-center justify-center text-slate-400 relative hover:border-cozy-indigo hover:text-emerald-700 transition-colors">
                            <Plus size={14} />
                            <input
                              aria-label={`Custom color for ${cat.name}`}
                              type="color"
                              value={cat.color}
                              onChange={e => updateColor(cat.id, e.target.value)}
                              className="absolute inset-0 opacity-0 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  </>
                )}
              </CategorySettingsItem>
            ))}
          </Reorder.Group>
        </div>
      </details>

  );
}
