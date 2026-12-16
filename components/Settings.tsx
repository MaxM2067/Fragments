import React, { useEffect, useRef, useState } from 'react';
import { Category, Habit } from '../types';
import { Trash2, Plus, Palette, Edit2, Globe, ChevronDown, GripVertical, Download, Upload } from 'lucide-react';
import { Reorder } from 'framer-motion';
import { getTimezoneLabel, getTimezoneOffset, getTimeInTimezone } from '../utils/dateUtils';
import { applyBackup, buildBackup, parseBackup } from '../utils/backup';

interface Props {
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  habits: Habit[];
  onDeleteHabit: (id: string) => void;
  onEditHabit: (id: string) => void;
  userTimezone: string;
  setUserTimezone: (tz: string) => void;
  userWeekStart: 'monday' | 'sunday';
  setUserWeekStart: (start: 'monday' | 'sunday') => void;
}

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

const Settings: React.FC<Props> = ({ categories, setCategories, habits, onDeleteHabit, onEditHabit, userTimezone, setUserTimezone, userWeekStart, setUserWeekStart }) => {
  const [newCatName, setNewCatName] = useState('');
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(() => getTimeInTimezone(userTimezone));
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(getTimeInTimezone(userTimezone));
    }, 10000); // Update every 10s to be reasonably accurate
    return () => clearInterval(timer);
  }, [userTimezone]);

  const handleExportBackup = async () => {
    try {
      setIsExporting(true);
      setBackupStatus('');
      const backup = await buildBackup();
      const timestamp = new Date().toISOString().replace(/[:]/g, '-');
      const fileName = `fragments-backup-${timestamp}.json`;
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupStatus(`Backup exported (${fileName}).`);
    } catch (error) {
      setBackupStatus(error instanceof Error ? `Export failed: ${error.message}` : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportBackup: React.ChangeEventHandler<HTMLInputElement> = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      setBackupStatus('');

      const shouldImport = window.confirm('Importing a backup will overwrite current local data on this device. Continue?');
      if (!shouldImport) return;

      const backupText = await file.text();
      const backup = parseBackup(backupText);
      await applyBackup(backup);
      setBackupStatus('Backup imported. Reloading...');
      window.location.reload();
    } catch (error) {
      setBackupStatus(error instanceof Error ? `Import failed: ${error.message}` : 'Import failed.');
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  const addCategory = () => {
    if (!newCatName) return;
    const randomColor = COZY_PALETTE[Math.floor(Math.random() * COZY_PALETTE.length)];

    setCategories(prev => [...prev, {
      id: `cat-${Date.now()}`,
      name: newCatName,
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
    <div className="settings-screen space-y-4 pb-6 text-cozy-text">
      <h2 className="text-xl font-semibold tracking-tight">Settings</h2>

      <div className="space-y-3">
        <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2">Categories</h3>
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

          <Reorder.Group axis="y" values={categories} onReorder={setCategories} className="space-y-3">
            {categories.map(cat => (
              <Reorder.Item
                key={cat.id}
                value={cat}
                className="rounded-block bg-slate-50 border border-[var(--color-border)] overflow-hidden transition-colors duration-100"
              >
                <div className="p-3 flex items-center gap-2">
                  <div className="cursor-grab active:cursor-grabbing p-1 text-slate-300 hover:text-emerald-700 transition-colors shrink-0">
                    <GripVertical size={20} strokeWidth={3} />
                  </div>

                  <button
                    aria-label={`Choose color for ${cat.name}`}
                    aria-expanded={editingColorId === cat.id}
                    onClick={() => setEditingColorId(editingColorId === cat.id ? null : cat.id)}
                    className="relative w-11 h-11 rounded-block overflow-hidden shrink-0 border border-white transition-transform active:scale-95"
                    style={{ backgroundColor: cat.color }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center bg-black/5 opacity-0 hover:opacity-100 transition-opacity">
                      <Palette size={14} className="text-white" />
                    </div>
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

              </Reorder.Item>
            ))}
          </Reorder.Group>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2">Active Habits ({habits.length})</h3>
        <div className="space-y-2">
          {habits.map(habit => (
            <div key={habit.id} className="surface-panel flex items-center justify-between group">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div
                  className="w-8 h-8 rounded-block flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: categories.find(c => c.id === habit.categoryId)?.color || '#cbd5e1' }}
                >
                  <Palette size={20} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-semibold text-base text-cozy-text leading-tight truncate">{habit.name}</h4>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide font-semibold mt-0.5">{habit.timeOfDay}</p>
                </div>
              </div>
              <div className="flex gap-1 ml-2">
                <button
                  aria-label={`Edit ${habit.name}`}
                  onClick={() => onEditHabit(habit.id)}
                  className="p-2.5 text-emerald-700 hover:bg-emerald-50 rounded-block transition-colors active:scale-95"
                >
                  <Edit2 size={18} strokeWidth={3} />
                </button>
                <button
                  aria-label={`Delete ${habit.name}`}
                  onClick={() => onDeleteHabit(habit.id)}
                  className="p-2.5 text-rose-500 hover:text-rose-600 rounded-block transition-colors active:scale-95"
                >
                  <Trash2 size={18} strokeWidth={3} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2">Timezone</h3>
        <div className="surface-panel space-y-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-block border border-[var(--color-border)]">
              <Globe size={20} className="text-emerald-700" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Active Timezone</p>
                <div className="flex flex-col">
                  <p className="font-semibold text-[11px] text-slate-500 truncate max-w-[150px]">
                    {getTimezoneLabel(userTimezone)}
                  </p>
                  <p className="font-semibold text-lg text-emerald-700 leading-none mt-1">
                    {currentTime}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUserTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone)}
                className="text-[10px] font-semibold bg-white px-3 py-1.5 rounded-block border border-emerald-100 hover:bg-emerald-50 transition-colors shrink-0"
                title="Detect automatically"
              >
                Auto-Detect
              </button>
            </div>

            <div className="relative">
              <select
                aria-label="Timezone"
                value={userTimezone}
                onChange={(e) => setUserTimezone(e.target.value)}
                className="w-full bg-white px-4 py-3 rounded-block text-sm outline-none border border-[var(--color-border)] focus:border-emerald-600 font-semibold appearance-none cursor-pointer pr-10"
              >
                <option value="UTC">(UTC) Coordinated Universal Time</option>
                {Intl.supportedValuesOf('timeZone')
                  .filter(tz => tz !== 'UTC')
                  .map(tz => ({
                    id: tz,
                    label: getTimezoneLabel(tz),
                    offset: getTimezoneOffset(tz)
                  }))
                  .sort((a, b) => a.offset.localeCompare(b.offset) || a.id.localeCompare(b.id))
                  .map(tz => (
                    <option key={tz.id} value={tz.id}>{tz.label}</option>
                  ))}
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
                <ChevronDown size={18} strokeWidth={3} />
              </div>
            </div>

            <div className="border-t border-[var(--color-border)] my-2"></div>

            <div className="flex flex-col">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-3">Start of Week</p>
              <div className="segmented-control" role="group" aria-label="Start of week">
                <button
                  aria-pressed={userWeekStart === 'monday'}
                  onClick={() => setUserWeekStart('monday')}
                  className={`flex-1 ${userWeekStart === 'monday'
                    ? 'segment-active'
                    : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                  Monday
                </button>
                <button
                  aria-pressed={userWeekStart === 'sunday'}
                  onClick={() => setUserWeekStart('sunday')}
                  className={`flex-1 ${userWeekStart === 'sunday'
                    ? 'segment-active'
                    : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                  Sunday
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2">Backup</h3>
        <div className="surface-panel space-y-4">
          <p className="text-xs text-slate-600 font-bold">
            Export and import your local habits, logs, notes, and preferences.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleExportBackup}
              disabled={isExporting || isImporting}
              className="bg-white border border-emerald-100 text-emerald-700 px-4 py-3 rounded-block font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={16} strokeWidth={3} />
              {isExporting ? 'Exporting...' : 'Export JSON'}
            </button>
            <button
              onClick={handleImportClick}
              disabled={isImporting || isExporting}
              className="bg-white border border-emerald-100 text-emerald-700 px-4 py-3 rounded-block font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload size={16} strokeWidth={3} />
              {isImporting ? 'Importing...' : 'Import JSON'}
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />

          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Import replaces current local data on this device.
          </p>

          {backupStatus && (
            <p role="status" className={`text-xs font-bold ${backupStatus.includes('failed') ? 'text-rose-500' : 'text-emerald-600'}`}>
              {backupStatus}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
