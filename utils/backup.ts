import { readNotes } from './notes';
import { Category, DailyLog, Habit, Task, TaskRecords } from '../types';
import {
    getStorageEntriesByPrefix,
    getStorageValue,
    listStorageKeys,
    NOTES_KEY_PREFIX,
    removeStorageValue,
    setStorageValue,
    setStorageValues,
    STORAGE_KEYS
} from './storage';

export interface FragmentsBackupV1 {
    schemaVersion: 1;
    exportedAt: string;
    data: {
        tasks?: Task[];
        taskCategories?: Category[];
        taskRecords?: TaskRecords;
        habits: Habit[];
        categories: Category[];
        logs: Record<string, DailyLog>;
        settings: {
            timezone: string;
            weekStart: 'monday' | 'sunday';
        };
        notes: Record<string, unknown>;
        preferences: Record<string, unknown>;
    };
}

const PREFERENCE_KEYS = [
    STORAGE_KEYS.taskListPreferences,
    STORAGE_KEYS.sortBy,
    STORAGE_KEYS.filterCategory,
    STORAGE_KEYS.collapsedGroups,
    STORAGE_KEYS.headerCollapsed,
    STORAGE_KEYS.detailTab,
    STORAGE_KEYS.showFullMonth,
    STORAGE_KEYS.intervalSpeech,
    STORAGE_KEYS.showFrequentHabits,
] as const;

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeWeekStart = (value: unknown): 'monday' | 'sunday' =>
    value === 'sunday' ? 'sunday' : 'monday';

export const buildBackup = async (): Promise<FragmentsBackupV1> => {
    const [habits, categories, logs, timezone, weekStart, notes, tasks, taskCategories, taskRecords] = await Promise.all([
        getStorageValue<Habit[]>(STORAGE_KEYS.habits),
        getStorageValue<Category[]>(STORAGE_KEYS.categories),
        getStorageValue<Record<string, DailyLog>>(STORAGE_KEYS.logs),
        getStorageValue<string>(STORAGE_KEYS.timezone),
        getStorageValue<'monday' | 'sunday'>(STORAGE_KEYS.weekStart),
        getStorageEntriesByPrefix(NOTES_KEY_PREFIX),
        getStorageValue<Task[]>(STORAGE_KEYS.tasks),
        getStorageValue<Category[]>(STORAGE_KEYS.taskCategories),
        getStorageValue<TaskRecords>(STORAGE_KEYS.taskRecords),
    ]);

    const preferencesEntries = await Promise.all(
        PREFERENCE_KEYS.map(async key => [key, await getStorageValue(key)] as const)
    );
    const preferences = preferencesEntries.reduce<Record<string, unknown>>((acc, [key, value]) => {
        if (typeof value !== 'undefined') acc[key] = value;
        return acc;
    }, {});

    return {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        data: {
            tasks: Array.isArray(tasks) ? tasks : [],
            taskCategories: Array.isArray(taskCategories) ? taskCategories : [],
            taskRecords: taskRecords || {},
            habits: Array.isArray(habits) ? habits : [],
            categories: Array.isArray(categories) ? categories : [],
            logs: isObject(logs) ? (logs as Record<string, DailyLog>) : {},
            settings: {
                timezone: typeof timezone === 'string' ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone,
                weekStart: normalizeWeekStart(weekStart),
            },
            notes,
            preferences,
        },
    };
};

export const parseBackup = (rawText: string): FragmentsBackupV1 => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(rawText) as unknown;
    } catch {
        throw new Error('Backup file is not valid JSON.');
    }
    if (!isObject(parsed)) throw new Error('Backup file is not a JSON object.');
    if (parsed.schemaVersion !== 1) throw new Error('Unsupported backup schema version.');
    if (!isObject(parsed.data)) throw new Error('Backup data payload is missing.');

    const data = parsed.data as Record<string, unknown>;
    const settings = isObject(data.settings) ? data.settings : {};

    return {
        schemaVersion: 1,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        data: {
            tasks: Array.isArray(data.tasks) ? data.tasks as Task[] : [],
            taskCategories: Array.isArray(data.taskCategories) ? data.taskCategories as Category[] : [],
            taskRecords: isObject(data.taskRecords) ? data.taskRecords as TaskRecords : {},
            habits: Array.isArray(data.habits) ? (data.habits as Habit[]) : [],
            categories: Array.isArray(data.categories) ? (data.categories as Category[]) : [],
            logs: isObject(data.logs) ? (data.logs as Record<string, DailyLog>) : {},
            settings: {
                timezone: typeof settings.timezone === 'string'
                    ? settings.timezone
                    : Intl.DateTimeFormat().resolvedOptions().timeZone,
                weekStart: normalizeWeekStart(settings.weekStart),
            },
            notes: isObject(data.notes) ? data.notes : {},
            preferences: isObject(data.preferences) ? data.preferences : {},
        },
    };
};

export const applyBackup = async (backup: FragmentsBackupV1): Promise<void> => {
    const taskRecords = Object.fromEntries(
        Object.entries(backup.data.taskRecords || {}).map(([id, entries]) => [id,
            Object.fromEntries(Object.entries(entries).map(([date, progress]) => [date,
                { ...progress, timerStartedAt: undefined },
            ])),
        ])
    );
    const mainEntries: Record<string, unknown> = {
        [STORAGE_KEYS.tasks]: backup.data.tasks || [],
        [STORAGE_KEYS.taskCategories]: backup.data.taskCategories || [],
        [STORAGE_KEYS.taskRecords]: taskRecords,
        [STORAGE_KEYS.habits]: backup.data.habits,
        [STORAGE_KEYS.categories]: backup.data.categories,
        [STORAGE_KEYS.logs]: backup.data.logs,
        [STORAGE_KEYS.timezone]: backup.data.settings.timezone,
        [STORAGE_KEYS.weekStart]: backup.data.settings.weekStart,
        [STORAGE_KEYS.activeTimers]: {},
        [STORAGE_KEYS.migratedFlag]: true,
    };

    const keys = await listStorageKeys();
    const noteKeys = keys.filter(key => key.startsWith(NOTES_KEY_PREFIX));
    await Promise.all(noteKeys.map(key => removeStorageValue(key)));

    await setStorageValues(mainEntries);
    const templates = new Map([...backup.data.habits, ...(backup.data.tasks || [])].map(owner =>
        [NOTES_KEY_PREFIX + owner.id, owner.notesTemplate]
    ));
    const importedNotes = Object.entries(backup.data.notes).reduce<Record<string, unknown>>((acc, [key, value]) => {
        if (key.startsWith(NOTES_KEY_PREFIX)) {
            const notes = readNotes(value, templates.get(key));
            if (Object.keys(notes).length) acc[key] = notes;
        }
        return acc;
    }, {});
    await setStorageValues(importedNotes);

    for (const key of PREFERENCE_KEYS) {
        if (Object.prototype.hasOwnProperty.call(backup.data.preferences, key)) {
            await setStorageValue(key, backup.data.preferences[key]);
        } else {
            await removeStorageValue(key);
        }
    }
};
