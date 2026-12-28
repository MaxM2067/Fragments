import { insertChecklist } from './noteChecklist';
import { canApplyNoteCommand, insertNoteToggle } from './noteToggle';

export type RichTextCommand = 'bold' | 'italic' | 'highlight' | 'insertUnorderedList' | 'insertOrderedList' | 'insertChecklist' | 'insertToggle';

const getCurrentRange = (): Range | null => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    return selection.getRangeAt(0);
};

const moveCaretToEnd = (node: Node) => {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
};

const wrapSelectionWithTag = (range: Range, tag: 'b' | 'i' | 'mark') => {

    const wrapper = document.createElement(tag);

    if (range.collapsed) {
        const text = document.createTextNode('\u200b');
        wrapper.appendChild(text);
        range.insertNode(wrapper);
        const nextRange = document.createRange();
        nextRange.setStart(text, 1);
        nextRange.collapse(true);
        const selection = window.getSelection();
        if (selection) {
            selection.removeAllRanges();
            selection.addRange(nextRange);
        }
        return;
    }

    try {
        range.surroundContents(wrapper);
    } catch {
        const fragment = range.extractContents();
        wrapper.appendChild(fragment);
        range.insertNode(wrapper);
    }

    moveCaretToEnd(wrapper);
};

// Split an inline wrapper around the selected branch, leaving all other
// content (including other formatting) on either side unchanged.
const isolateChild = (child: Node, parent: Element) => {
    if (child.previousSibling) {
        const before = parent.cloneNode(false);
        while (parent.firstChild !== child) before.appendChild(parent.firstChild!);
        parent.before(before);
    }
    if (child.nextSibling) {
        const after = parent.cloneNode(false);
        while (child.nextSibling) after.appendChild(child.nextSibling);
        parent.after(after);
    }
};

const getHighlight = (node: Node, editor: Element): Element | null => {
    const mark = (node instanceof Element ? node : node.parentElement)?.closest('mark');
    return mark && editor.contains(mark) ? mark : null;
};

const removeHighlight = (text: Text, editor: Element) => {
    let mark = getHighlight(text, editor);
    // Also handle nested marks created by the previous, add-only command.
    while (mark) {
        let branch: Node = text;
        while (branch.parentElement && branch.parentElement !== mark) {
            const parent = branch.parentElement;
            isolateChild(branch, parent);
            branch = parent;
        }
        isolateChild(branch, mark);
        mark.replaceWith(branch);
        mark = getHighlight(text, editor);
    }
};

const toggleHighlight = (range: Range, editor: Element) => {
    if (range.collapsed) {
        if (!getHighlight(range.startContainer, editor)) {
            wrapSelectionWithTag(range, 'mark');
            return;
        }
        // Continue typing without highlight, without changing existing text.
        const text = document.createTextNode('\u200b');
        range.insertNode(text);
        removeHighlight(text, editor);
        window.getSelection()?.collapse(text, text.length);
        return;
    }

    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const segments: { text: Text; start: number; end: number }[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!range.intersectsNode(text)) continue;
        if (text.parentElement?.closest('[contenteditable="false"]')) continue;
        const start = text === range.startContainer ? range.startOffset : 0;
        const end = text === range.endContainer ? range.endOffset : text.length;
        if (end > start) segments.push({ text, start, end });
    }
    if (!segments.length) return;

    // A fully highlighted selection toggles off. A mixed selection toggles on.
    const removing = segments.every(({ text }) => getHighlight(text, editor));
    const selected: Text[] = [];
    for (const segment of segments) {
        let { text, start, end } = segment;
        if (end < text.length) text.splitText(end);
        if (start > 0) text = text.splitText(start);
        if (removing) {
            removeHighlight(text, editor);
        } else if (!getHighlight(text, editor)) {
            const mark = document.createElement('mark');
            text.before(mark);
            mark.append(text);
        }
        selected.push(text);
    }

    // Preserve the selected words so a second toolbar press can toggle them
    // immediately without requiring the user to select them again.
    const selection = window.getSelection();
    const nextRange = document.createRange();
    nextRange.setStart(selected[0], 0);
    const last = selected[selected.length - 1];
    nextRange.setEnd(last, last.length);
    selection?.removeAllRanges();
    selection?.addRange(nextRange);
};

const insertListFromSelection = (range: Range, ordered: boolean) => {

    const list = document.createElement(ordered ? 'ol' : 'ul');
    const selectedText = range.toString().trim();
    const lines = selectedText.length > 0 ? selectedText.split(/\n+/) : [''];

    for (const raw of lines) {
        const li = document.createElement('li');
        const line = raw.trim();
        li.textContent = line.length > 0 ? line : '\u00a0';
        list.appendChild(li);
    }

    range.deleteContents();
    range.insertNode(list);
    moveCaretToEnd(list);
};

export const applyRichTextCommand = (command: RichTextCommand) => {
    const range = getCurrentRange();
    if (!range) return;
    const node = range.commonAncestorContainer;
    const editor = (node instanceof Element ? node : node.parentElement)?.closest('[contenteditable="true"]');
    if (!(editor instanceof HTMLElement)) return;
    if (command === 'insertToggle') {
        if (!insertNoteToggle(range, editor)) return;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }
    if (!canApplyNoteCommand(range, editor, command.startsWith('insert'))) return;

    if (command === 'insertChecklist') {
        insertChecklist(range);
    } else if (command === 'insertOrderedList' || command === 'insertUnorderedList') {
        insertListFromSelection(range, command === 'insertOrderedList');
    } else if (command === 'highlight') {
        toggleHighlight(range, editor);
    } else {
        const tags = { bold: 'b', italic: 'i' } as const;
        wrapSelectionWithTag(range, tags[command]);
    }
    // Range mutations do not fire the input event used by both autosaving editors.
    editor.dispatchEvent(new Event('input', { bubbles: true }));
};
