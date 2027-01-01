import React, { useEffect, useRef, useState } from 'react';
import { Category } from '../types';
import { Globe, ChevronDown, Download, Upload } from 'lucide-react';
import CategoryManager from './CategoryManager';
import IntervalVoiceSettings from './IntervalVoiceSettings';
import type { IntervalSpeechSettings } from '../utils/intervalVoices';
import { getTimezoneLabel, getTimezoneOffset, getTimeInTimezone } from '../utils/dateUtils';
import { applyBackup, buildBackup, parseBackup } from '../utils/backup';

const themes = ['light', 'dark', 'graphite'] as const;
export type Theme = typeof themes[number];

interface Props {
  taskCategories: Category[];
  setTaskCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  userTimezone: string;
  setUserTimezone: (tz: string) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  showFrequentHabits: boolean;
  setShowFrequentHabits: (show: boolean) => void;
  userWeekStart: 'monday' | 'sunday';
  setUserWeekStart: (start: 'monday' | 'sunday') => void;
  intervalSpeech: IntervalSpeechSettings;
  setIntervalSpeech: (settings: IntervalSpeechSettings) => void;
  intervalTimerRunning: boolean;
  onIntervalVoicePreview: () => void;
}

const Settings: React.FC<Props> = ({ theme, setTheme, showFrequentHabits, setShowFrequentHabits, taskCategories, setTaskCategories, categories, setCategories, userTimezone, setUserTimezone, userWeekStart, setUserWeekStart, intervalSpeech, setIntervalSpeech, intervalTimerRunning, onIntervalVoicePreview }) => {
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

  return (
    <div className="settings-screen space-y-4 pb-6 text-cozy-text">
      <h2 className="text-xl font-semibold tracking-tight">Settings</h2>

      <div className="surface-panel grid grid-cols-3 gap-1" role="group" aria-label="Theme">
        {themes.map(option => (
          <button key={option} type="button" aria-pressed={theme === option}
            className="theme-option" onClick={() => setTheme(option)}>
            <span aria-hidden="true" data-theme={option} className="theme-swatch" />
            {option}
          </button>
        ))}
      </div>
      <label className="surface-panel flex items-center justify-between gap-3 cursor-pointer">
        <span>
          <span className="block text-sm font-semibold">Show Frequently used tab in Habits</span>
          <span className="text-xs text-slate-500">Rank habits by active days in the last 7 days.</span>
        </span>
        <input type="checkbox" className="h-5 w-5 accent-emerald-700" checked={showFrequentHabits}
          onChange={event => setShowFrequentHabits(event.target.checked)} />
      </label>
      <CategoryManager title="Habit categories" categories={categories} setCategories={setCategories} />
      <CategoryManager title="Task categories" categories={taskCategories} setCategories={setTaskCategories} />
      <IntervalVoiceSettings value={intervalSpeech} onSave={setIntervalSpeech} timerRunning={intervalTimerRunning} onPreview={onIntervalVoicePreview} />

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
                className="text-[10px] font-semibold bg-card px-3 py-1.5 rounded-block border border-emerald-100 hover:bg-emerald-50 transition-colors shrink-0"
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
                className="w-full bg-card px-4 py-3 rounded-block text-sm outline-none border border-[var(--color-border)] focus:border-emerald-600 font-semibold appearance-none cursor-pointer pr-10"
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
              className="bg-card border border-emerald-100 text-emerald-700 px-4 py-3 rounded-block font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={16} strokeWidth={3} />
              {isExporting ? 'Exporting...' : 'Export JSON'}
            </button>
            <button
              onClick={handleImportClick}
              disabled={isImporting || isExporting}
              className="bg-card border border-emerald-100 text-emerald-700 px-4 py-3 rounded-block font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
