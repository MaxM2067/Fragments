const toggleSelector = '.note-toggle';
const headingSelector = '.note-toggle-heading';
const titleSelector = '.note-toggle-title';
const bodySelector = '.note-toggle-body';
const triggerSelector = '.note-toggle-trigger';

function elementOf(node: Node) {
    return node instanceof Element ? node : node.parentElement;
}

function fieldOf(node: Node, editor: HTMLElement): HTMLElement {
    const element = elementOf(node);
    const field = element?.closest<HTMLElement>(`${titleSelector}, ${bodySelector}`);
    if (field && editor.contains(field)) return field;
    return editor;
}

function headingOf(node: Node, editor: HTMLElement): HTMLElement | null {
    const heading = elementOf(node)?.closest<HTMLElement>(headingSelector);
    return heading && editor.contains(heading) ? heading : null;
}

function blankLine() {
    const line = document.createElement('div');
    line.append(document.createElement('br'));
    return line;
}

function emptyLine(node: Node) {
    return !node.textContent?.replace(/[\s\u200b-\u200d\ufeff]/gu, '')
        && !(node instanceof Element && node.matches('img, video, audio, svg, canvas, input, ul, ol, .note-toggle'))
        && !((node instanceof Element || node instanceof DocumentFragment)
            && node.querySelector('img, video, audio, svg, canvas, input, ul, ol, .note-toggle'));
}

function directChild(root: Node, node: Node): Node | null {
    if (node === root) return null;
    let child = node;
    while (child.parentNode && child.parentNode !== root) child = child.parentNode;
    return child.parentNode === root ? child : null;
}

function placeCaret(node: Node, atEnd = false) {
    const range = document.createRange();
    range.selectNodeContents(node);
    if (atEnd && node.lastChild instanceof HTMLBRElement) {
        range.setStartBefore(node.lastChild);
        range.collapse(true);
    } else range.collapse(!atEnd);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
}

function placeBodyCaret(body: HTMLElement, atEnd = false) {
    const child = atEnd ? body.lastChild : body.firstChild;
    placeCaret(child && !(child instanceof Element && child.matches(toggleSelector)) ? child : body, atEnd);
}

function notify(editor: HTMLElement) {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
}

function setExpanded(toggle: HTMLElement, expanded: boolean) {
    const trigger = toggle.querySelector<HTMLElement>(`:scope > .note-toggle-heading > ${triggerSelector}`);
    const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
    if (!trigger || !body) return;
    trigger.setAttribute('aria-expanded', String(expanded));
    trigger.setAttribute('aria-label', expanded ? 'Collapse section' : 'Expand section');
    body.hidden = !expanded;
}

/** Never let a block-level format command split the toggle's title/body structure. */
export function canApplyNoteCommand(range: Range, editor: HTMLElement, blockCommand: boolean) {
    const start = fieldOf(range.startContainer, editor);
    const end = fieldOf(range.endContainer, editor);
    if (start !== end) return false;
    if (blockCommand && start.matches(titleSelector)) return false;
    // A selection can contain a complete nested toggle, but normal formatting
    // commands must not wrap its noneditable button or its structural elements.
    return !Array.from(start.querySelectorAll(toggleSelector)).some(toggle => range.intersectsNode(toggle));
}

/** Insert a genuine block, splitting the surrounding text at the selection. */
export function insertNoteToggle(range: Range, editor: HTMLElement): boolean {
    const root = fieldOf(range.startContainer, editor);
    if (root.matches(titleSelector) || root !== fieldOf(range.endContainer, editor) || !root.contains(range.commonAncestorContainer)) return false;

    const selected = range.extractContents();
    range.collapse(true);
    const prefix = directChild(root, range.startContainer);
    const tailRange = document.createRange();
    tailRange.setStart(range.startContainer, range.startOffset);
    tailRange.setEnd(root, root.childNodes.length);
    const tail = tailRange.extractContents();
    if (prefix && emptyLine(prefix)) root.removeChild(prefix);

    const { toggle, title } = createNoteToggle(selected);
    root.append(toggle, tail);
    ensureFollowingLine(toggle);
    placeCaret(title);
    return true;
}

function createNoteToggle(content?: DocumentFragment) {
    const toggle = document.createElement('div');
    toggle.className = 'note-toggle';
    const heading = document.createElement('div');
    heading.className = 'note-toggle-heading';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'note-toggle-trigger';
    trigger.contentEditable = 'false';
    const title = blankLine();
    title.className = 'note-toggle-title';
    title.dataset.empty = 'true';
    const body = document.createElement('div');
    body.className = 'note-toggle-body';
    body.append(content?.hasChildNodes() ? content : blankLine());
    heading.append(trigger, title);
    toggle.append(heading, body);
    setExpanded(toggle, true);
    return { toggle, title, body };
}

function followingNode(toggle: HTMLElement): Node | null {
    let next = toggle.nextSibling;
    while (next?.nodeType === Node.TEXT_NODE && !next.textContent) next = next.nextSibling;
    return next;
}

function ensureFollowingLine(toggle: HTMLElement) {
    if (!followingNode(toggle)) toggle.after(blankLine());
}

/** Enter in a title behaves like Enter in a normal list item. */
function continueNoteToggle(heading: HTMLElement, range: Range, editor: HTMLElement) {
    const toggle = heading.parentElement;
    const title = heading.querySelector<HTMLElement>(`:scope > ${titleSelector}`);
    const body = toggle?.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
    if (!toggle?.matches(toggleSelector) || !title || !body) return;

    if (emptyLine(title) && emptyLine(body)) {
        // A second Enter on an empty item ends the list, instead of making
        // an unlimited series of empty toggles. Never discard a populated body.
        const next = followingNode(toggle);
        if (next instanceof HTMLElement && emptyLine(next)) {
            toggle.remove();
            placeCaret(next);
        } else {
            const line = blankLine();
            toggle.replaceWith(line);
            placeCaret(line);
        }
        notify(editor);
        return;
    }

    // Mobile browsers sometimes normalize a caret at the end of an editable
    // title to its parent heading. Clamp that boundary back into the title.
    if (!title.contains(range.startContainer) || !title.contains(range.endContainer)) {
        range.selectNodeContents(title);
        range.collapse(false);
    }
    range.deleteContents();
    range.collapse(true);
    range.setEnd(title, title.childNodes.length);
    const tail = range.extractContents();
    if (emptyLine(title)) title.replaceChildren(document.createElement('br'));

    const next = createNoteToggle();
    if (!emptyLine(tail)) next.title.replaceChildren(tail);
    toggle.after(next.toggle);
    ensureFollowingLine(next.toggle);
    placeCaret(next.title);
    notify(editor);
}

function atEdge(field: Node, range: Range, start: boolean) {
    const part = document.createRange();
    part.selectNodeContents(field);
    if (start) part.setEnd(range.startContainer, range.startOffset);
    else part.setStart(range.endContainer, range.endOffset);
    if (part.toString().replace(/[\s\u200b-\u200d\ufeff]/gu, '')) return false;
    const fragment = part.cloneContents();
    return !fragment.querySelector('img, video, audio, svg, canvas, input, .note-toggle, ul, ol');
}

// Keep native Backspace/Delete from merging the surrounding paragraph into a toggle.
function adjacentToggle(field: HTMLElement, range: Range, backward: boolean): HTMLElement | null {
    const child = directChild(field, range.startContainer);
    let neighbor: Node | null | undefined;
    if (child) neighbor = backward ? child.previousSibling : child.nextSibling;
    else if (range.startContainer === field) neighbor = field.childNodes[range.startOffset - (backward ? 1 : 0)];
    while (neighbor?.nodeType === Node.TEXT_NODE && !neighbor.textContent) neighbor = backward ? neighbor.previousSibling : neighbor.nextSibling;
    return neighbor instanceof HTMLElement && neighbor.matches(toggleSelector) && (!child || atEdge(child, range, backward)) ? neighbor : null;
}

/** Event delegation survives autosave, undo and reloading the stored note HTML. */
export function bindNoteToggles(editor: HTMLElement) {
    const onPointerDown = (event: PointerEvent) => {
        if (event.target instanceof Element && event.target.closest(triggerSelector)) event.preventDefault();
    };
    const onMouseDown = (event: MouseEvent) => {
        if (event.target instanceof Element && event.target.closest(triggerSelector)) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
        const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>(triggerSelector) : null;
        const toggle = trigger?.closest<HTMLElement>(toggleSelector);
        if (!trigger || !toggle || !editor.contains(toggle)) return;
        event.preventDefault();
        event.stopPropagation();
        const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
        const title = toggle.querySelector<HTMLElement>(`:scope > .note-toggle-heading > ${titleSelector}`);
        if (!body || !title) return;
        const expanded = body.hidden;
        const selection = window.getSelection();
        if (!expanded && selection && (body.contains(selection.anchorNode) || body.contains(selection.focusNode))) {
            if (document.activeElement === editor) placeCaret(title, true);
            else selection.removeAllRanges();
        }
        setExpanded(toggle, expanded);
        notify(editor);
    };
    const onBeforeInput = (event: InputEvent) => {
        if (event.defaultPrevented || !event.cancelable || event.isComposing) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer) || !editor.querySelector(toggleSelector)) return;
        const enter = ['insertParagraph', 'insertLineBreak'].includes(event.inputType);
        const heading = headingOf(range.startContainer, editor);
        if (enter && heading && heading === headingOf(range.endContainer, editor)) {
            event.preventDefault();
            continueNoteToggle(heading, range, editor);
            return;
        }
        const field = fieldOf(range.startContainer, editor);
        const end = fieldOf(range.endContainer, editor);
        // Do not let native editing merge a partial toggle into surrounding text.
        if (field !== end && (event.inputType.startsWith('delete') || event.inputType.startsWith('insert'))) {
            event.preventDefault();
            return;
        }
        if (range.collapsed && (event.inputType === 'deleteContentBackward' || event.inputType === 'deleteContentForward')) {
            const backward = event.inputType === 'deleteContentBackward';
            const adjacent = adjacentToggle(field, range, backward);
            if (adjacent) {
                event.preventDefault();
                const title = adjacent.querySelector<HTMLElement>(`:scope > .note-toggle-heading > ${titleSelector}`);
                const body = adjacent.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
                if (backward && body && !body.hidden) placeBodyCaret(body, true);
                else if (title) placeCaret(title, backward);
                return;
            }
        }
        const toggle = field.closest<HTMLElement>(toggleSelector);
        if (!toggle || field === editor) return;
        const title = toggle.querySelector<HTMLElement>(`:scope > .note-toggle-heading > ${titleSelector}`);
        const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
        if (!title || !body) return;
        if (range.collapsed && field === title && event.inputType === 'deleteContentBackward' && atEdge(title, range, true)) {
            event.preventDefault();
            if (emptyLine(title) && emptyLine(body)) {
                const line = blankLine();
                toggle.replaceWith(line);
                placeCaret(line);
                notify(editor);
            }
        } else if (range.collapsed && field === body && event.inputType === 'deleteContentBackward' && atEdge(body, range, true)) {
            event.preventDefault();
            placeCaret(title, true);
        } else if (range.collapsed && event.inputType === 'deleteContentForward' && atEdge(field, range, false)) {
            event.preventDefault();
        } else if (range.collapsed && field === body && enter) {
            const line = directChild(body, range.startContainer);
            if ((line && emptyLine(line) && !line.nextSibling) || (!line && emptyLine(body))) {
                event.preventDefault();
                if (line && body.childNodes.length > 1) line.parentNode?.removeChild(line);
                if (!body.hasChildNodes()) body.append(blankLine());
                const next = toggle.nextSibling;
                if (next instanceof HTMLElement && emptyLine(next)) placeCaret(next);
                else {
                    const outside = blankLine();
                    toggle.after(outside);
                    placeCaret(outside);
                }
                notify(editor);
            }
        }
    };
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.defaultPrevented || !event.cancelable || event.isComposing || event.key !== 'Enter') return;
        if (event.target instanceof Element && event.target.closest(triggerSelector)) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        const heading = headingOf(range.startContainer, editor);
        if (!heading || heading !== headingOf(range.endContainer, editor)) return;
        event.preventDefault();
        // Dispatch beforeinput so the same handler and Undo bookkeeping run
        // for hardware keys and software keyboards that emit keydown.
        editor.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertParagraph' }));
    };
    const onInput = () => {
        // :has(br:only-child) also matches titles containing plain text and a BR.
        // Keep the placeholder state explicit instead of letting it cover typed text.
        for (const title of editor.querySelectorAll<HTMLElement>(titleSelector)) {
            const empty = String(emptyLine(title));
            if (title.dataset.empty !== empty) title.dataset.empty = empty;
        }
    };
    editor.addEventListener('input', onInput);
    editor.addEventListener('pointerdown', onPointerDown);
    editor.addEventListener('mousedown', onMouseDown);
    editor.addEventListener('click', onClick);
    editor.addEventListener('beforeinput', onBeforeInput);
    editor.addEventListener('keydown', onKeyDown);
    return () => {
        editor.removeEventListener('input', onInput);
        editor.removeEventListener('pointerdown', onPointerDown);
        editor.removeEventListener('mousedown', onMouseDown);
        editor.removeEventListener('click', onClick);
        editor.removeEventListener('beforeinput', onBeforeInput);
        editor.removeEventListener('keydown', onKeyDown);
    };
}
