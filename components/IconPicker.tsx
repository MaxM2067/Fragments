import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ICONS, THREE_D_ICONS, FLAG_ICONS, getIconById, getIconCollection, isImageIcon } from '../constants';
import type { IconCollection } from '../constants';
import { THREE_D_ICON_CATEGORIES } from '../iconAssets';

const renderIcon = (iconId: string, size: number) => React.cloneElement(getIconById(iconId) as React.ReactElement, { size });

interface PickerProps {
  value: string;
  onChange: (value: string) => void;
}

export function IconChoices({ value, onChange }: PickerProps) {
  const [collection, setCollection] = useState<IconCollection>(() => getIconCollection(value));
  const [theme, setTheme] = useState<string>(() => THREE_D_ICONS.find(icon => icon.id === value)?.category || 'all');
  const icons = collection === 'flags' ? FLAG_ICONS : collection === '3d' ? THREE_D_ICONS : ICONS.map(icon => ({ ...icon, name: icon.id.replace(/-/g, ' ') }));
  const collectionLabel = collection === 'flags' ? 'Flags' : collection === '3d' ? '3D' : 'Outline';
  const sections = collection === '3d'
    ? THREE_D_ICON_CATEGORIES.filter(category => theme === 'all' || theme === category)
      .map(category => ({ id: category, label: category, icons: THREE_D_ICONS.filter(icon => icon.category === category) }))
    : [{ id: collection, label: '', icons }];
  return <div className="space-y-2 pt-1">
    <div className="segmented-control" role="group" aria-label="Icon collection">
      <button type="button" aria-pressed={collection === 'outline'} onClick={() => setCollection('outline')} className="min-h-11 flex-1 active:scale-95">Outline</button>
      <button type="button" aria-pressed={collection === '3d'} onClick={() => setCollection('3d')} className="min-h-11 flex-1 active:scale-95">3D</button>
      <button type="button" aria-pressed={collection === 'flags'} onClick={() => setCollection('flags')} className="min-h-11 flex-1 active:scale-95">Flags</button>
    </div>
    {collection === '3d' && <div className="habit-filters flex items-center gap-0.5 overflow-x-auto scrollbar-hide" role="group" aria-label="3D icon themes">
      {['all', ...THREE_D_ICON_CATEGORIES].map(category => <button key={category} type="button" aria-pressed={theme === category} onClick={() => setTheme(category)} className="habit-filter-button active:scale-95">{category === 'all' ? 'All' : category}</button>)}
    </div>}
    <div className="max-h-[240px] space-y-3 overflow-y-auto p-1" role="group" aria-label={`${collectionLabel} icons`}>
      {sections.map(section => <div key={section.id}>
        {section.label && <h4 className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{section.label}</h4>}
        <div className="grid grid-cols-6 gap-1">
          {section.icons.map(icon => <button key={icon.id} type="button" aria-label={`Choose ${icon.name} icon`} title={icon.name}
            aria-pressed={value === icon.id} onClick={() => onChange(icon.id)}
            className={`flex min-h-11 min-w-0 items-center justify-center rounded-block border p-1 transition-colors active:scale-95 ${value === icon.id ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-transparent bg-slate-50 text-slate-500 hover:bg-emerald-50'}`}>
            {renderIcon(icon.id, collection === 'outline' ? 20 : 32)}
          </button>)}
        </div>
      </div>)}
    </div>
  </div>;
}

const IconPicker = ({ value, onChange }: PickerProps) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div>
    <button type="button" aria-label="Choose icon" aria-expanded={open} aria-controls={`${id}-picker`}
      onClick={() => setOpen(!open)}
      className="flex min-h-11 w-full items-center justify-between py-2 active:scale-95">
      <span className="flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Icon</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-block text-emerald-700 ${isImageIcon(value) ? 'bg-transparent' : 'bg-emerald-50'}`}>{renderIcon(value, 18)}</span>
      </span>
      <ChevronDown size={16} className="text-slate-400" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
    </button>
    {open && <div id={`${id}-picker`}>
      <IconChoices value={value} onChange={icon => { onChange(icon); setOpen(false); }} />
    </div>}
  </div>;
};

export default IconPicker;
