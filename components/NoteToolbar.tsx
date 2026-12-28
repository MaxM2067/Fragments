import React from 'react';
import { createPortal } from 'react-dom';
import { Bold, Highlighter, Italic, List as ListIcon, ListOrdered, ListChecks, Undo2, ListCollapse } from 'lucide-react';
import type { RichTextCommand } from '../utils/richTextCommands';

interface Props {
    rootRef: React.RefObject<HTMLDivElement | null>;
    toolbarRef: React.RefObject<HTMLDivElement | null>;
    visible: boolean;
    canUndo: boolean;
    onUndo: () => void;
    onCommand: (command: RichTextCommand) => void;
}

const commands: { command: RichTextCommand; label: string; icon: React.ReactNode }[] = [
    { command: 'bold', label: 'Bold', icon: <Bold size={22} strokeWidth={3} /> },
    { command: 'highlight', label: 'Highlight', icon: <Highlighter size={22} /> },
    { command: 'italic', label: 'Italic', icon: <Italic size={22} strokeWidth={3} /> },
    { command: 'insertUnorderedList', label: 'Bulleted list', icon: <ListIcon size={22} strokeWidth={3} /> },
    { command: 'insertOrderedList', label: 'Numbered list', icon: <ListOrdered size={22} strokeWidth={3} /> },
    { command: 'insertChecklist', label: 'Checklist', icon: <ListChecks size={22} strokeWidth={3} /> },
    { command: 'insertToggle', label: 'Toggle section', icon: <ListCollapse size={22} strokeWidth={2.5} /> },
];

const buttonClass = 'flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform';

/** Identical formatting controls for journal entries and their templates. */
export default function NoteToolbar({ rootRef, toolbarRef, visible, canUndo, onUndo, onCommand }: Props) {
    const shell = visible && rootRef.current?.closest('.app-shell');
    if (!shell) return null;

    return createPortal(
        <div ref={toolbarRef} className="note-format-toolbar fixed left-0 right-0 z-[100] px-0.5 sm:px-3 pt-2 pointer-events-none">
            <div className="max-w-md mx-auto pointer-events-auto">
                <div role="toolbar" aria-label="Note formatting" className="flex items-center gap-0 py-0.5 bg-card rounded-block border border-[var(--color-border)] overflow-x-auto">
                    <button type="button" aria-label="Undo last edit" title="Undo last edit" disabled={!canUndo}
                        onMouseDown={event => event.preventDefault()} onClick={onUndo} className={buttonClass}>
                        <Undo2 size={22} strokeWidth={2.5} />
                    </button>
                    {commands.map(({ command, label, icon }) => (
                        <button key={command} type="button" aria-label={label} title={label}
                            onMouseDown={event => { event.preventDefault(); onCommand(command); }}
                            className={buttonClass}>
                            {icon}
                        </button>
                    ))}
                </div>
            </div>
        </div>,
        shell
    );
}
