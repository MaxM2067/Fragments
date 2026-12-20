const checklistClass = 'note-checklist';

function makeItem(content: DocumentFragment | string) {
    const item = document.createElement('li');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.contentEditable = 'false';
    checkbox.setAttribute('aria-label', 'Mark item complete');
    item.append(checkbox);
    if (content) item.append(content);
    if (!item.textContent && !item.querySelector('br')) item.append(document.createElement('br'));
    return item;
}

function placeCaret(node: Node, offset: number) {
    window.getSelection()?.collapse(node, offset);
}

function notifyEditor(editor: HTMLElement) {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
}

export function insertChecklist(range: Range) {
    const anchor = range.commonAncestorContainer;
    const editor = (anchor instanceof Element ? anchor : anchor.parentElement)?.closest<HTMLElement>('[contenteditable="true"]');
    if (!editor) return;

    const list = document.createElement('ul');
    list.className = checklistClass;
    const lines = window.getSelection()?.toString().split(/\r?\n/) ?? [''];
    for (const line of lines) list.append(makeItem(line));
    range.deleteContents();
    range.insertNode(list);
    const last = list.lastElementChild!;
    if (last.lastChild instanceof Text && last.lastChild.length) {
        placeCaret(last.lastChild, last.lastChild.length);
    } else {
        placeCaret(last, 1);
    }
    notifyEditor(editor);
}

function removeEmptyItem(item: HTMLLIElement, list: HTMLElement, editor: HTMLElement) {
    // Walk across the list boundary when deleting its first item. Inserting a
    // list into a text node can leave empty text siblings on either side.
    let previous: Node | null = null;
    for (let node: Node | null = item; node && node !== editor && !previous; node = node.parentNode) {
        previous = node.previousSibling;
        while (previous instanceof Text && !previous.length) previous = previous.previousSibling;
    }

    const fallback = document.createRange();
    fallback.setStartBefore(list);
    fallback.collapse(true);
    item.remove();
    if (!list.children.length) list.remove();

    if (previous) {
        const caret = document.createRange();
        let end = previous;
        while (end.lastChild) end = end.lastChild;
        if (end instanceof HTMLBRElement) caret.setStartBefore(end);
        else if (end instanceof HTMLInputElement) caret.setStartAfter(end);
        else caret.selectNodeContents(end);
        caret.collapse(end instanceof HTMLBRElement || end instanceof HTMLInputElement);
        placeCaret(caret.startContainer, caret.startOffset);
    } else if (list.isConnected) {
        const paragraph = document.createElement('div');
        paragraph.append(document.createElement('br'));
        list.before(paragraph);
        placeCaret(paragraph, 0);
    } else {
        placeCaret(fallback.startContainer, fallback.startOffset);
    }
}

// beforeinput covers physical keyboards and deletion from a software keyboard.
export function bindChecklist(editor: HTMLElement) {
    function onBeforeInput(event: InputEvent) {
        const backward = event.inputType === 'deleteContentBackward';
        if ((!backward && event.inputType !== 'insertParagraph') || !event.cancelable || event.isComposing) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        const node = range.startContainer;
        const item = (node instanceof Element ? node : node.parentElement)?.closest('li');
        const list = item?.parentElement;
        if (!item || !list?.classList.contains(checklistClass) || !item.contains(range.endContainer)) return;

        if (backward) {
            if (!range.collapsed || item.textContent?.replace(/\u200b/g, '').length) return;
            event.preventDefault();
            removeEmptyItem(item, list, editor);
            notifyEditor(editor);
            return;
        }

        event.preventDefault();
        if (range.startContainer === item && range.startOffset === 0 && item.firstChild instanceof HTMLInputElement) {
            range.setStartAfter(item.firstChild);
        }
        range.deleteContents();
        if (!item.textContent?.trim()) {
            const tail = list.cloneNode(false) as HTMLElement;
            while (item.nextSibling) tail.append(item.nextSibling);
            const paragraph = document.createElement('div');
            paragraph.append(document.createElement('br'));
            list.after(paragraph);
            if (tail.hasChildNodes()) paragraph.after(tail);
            item.remove();
            if (!list.children.length) list.remove();
            placeCaret(paragraph, 0);
        } else {
            range.setEnd(item, item.childNodes.length);
            const next = makeItem(range.extractContents());
            item.after(next);
            if (item.childNodes.length === 1) item.append(document.createElement('br'));
            placeCaret(next, 1);
        }
        notifyEditor(editor);
    }

    function onToggle(event: Event) {
        const box = event.target;
        if (box instanceof HTMLInputElement && box.matches('ul.note-checklist > li > input[type="checkbox"]')) {
            box.defaultChecked = box.checked;
            notifyEditor(editor);
        }
    }

    editor.addEventListener('beforeinput', onBeforeInput);
    editor.addEventListener('change', onToggle);
    return () => {
        editor.removeEventListener('beforeinput', onBeforeInput);
        editor.removeEventListener('change', onToggle);
    };
}
