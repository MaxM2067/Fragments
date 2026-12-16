import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ICONS, THREE_D_ICONS, getIconById, isThreeDIcon } from '../constants';

const IconPicker: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [collection, setCollection] = useState<'outline' | '3d'>(isThreeDIcon(value) ? '3d' : 'outline');
  const id = useId();
  const icons = collection === '3d' ? THREE_D_ICONS : ICONS.map(icon => ({ ...icon, name: icon.id.replace(/-/g, ' ') }));
  const renderIcon = (iconId: string, size: number) => React.cloneElement(getIconById(iconId) as React.ReactElement, { size });
  return <div>
    <button type="button" aria-label="Choose icon" aria-expanded={open} aria-controls={`${id}-picker`}
      onClick={() => { if (!open) setCollection(isThreeDIcon(value) ? '3d' : 'outline'); setOpen(!open); }}
      className="flex min-h-11 w-full items-center justify-between py-2 active:scale-95">
      <span className="flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Icon</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-block text-emerald-700 ${isThreeDIcon(value) ? 'bg-transparent' : 'bg-emerald-50'}`}>{renderIcon(value, 18)}</span>
      </span>
      <ChevronDown size={16} className="text-slate-400" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
    </button>
    {open && <div id={`${id}-picker`} className="space-y-2 pt-1">
      <div className="segmented-control" role="group" aria-label="Icon collection">
        <button type="button" aria-pressed={collection === 'outline'} onClick={() => setCollection('outline')} className="min-h-11 flex-1 active:scale-95">Outline</button>
        <button type="button" aria-pressed={collection === '3d'} onClick={() => setCollection('3d')} className="min-h-11 flex-1 active:scale-95">3D</button>
      </div>
      <div className="grid max-h-[240px] grid-cols-6 gap-1 overflow-y-auto p-1" role="group" aria-label={`${collection === '3d' ? '3D' : 'Outline'} icons`}>
        {icons.map(icon => <button key={icon.id} type="button" aria-label={`Choose ${icon.name} icon`} title={icon.name}
          aria-pressed={value === icon.id} onClick={() => { onChange(icon.id); setOpen(false); }}
          className={`flex min-h-11 min-w-0 items-center justify-center rounded-block border p-1 transition-colors active:scale-95 ${value === icon.id ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-transparent bg-slate-50 text-slate-500 hover:bg-emerald-50'}`}>
          {renderIcon(icon.id, collection === '3d' ? 32 : 20)}
        </button>)}
      </div>
    </div>}
  </div>;
};

export default IconPicker;
