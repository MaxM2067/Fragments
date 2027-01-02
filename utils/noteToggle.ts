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

type TitleBoundary = { title: HTMLElement; node: Node; offset: number };

function titleBoundary(node: Node, offset: number, editor: HTMLElement): TitleBoundary | null {
    const element = elementOf(node);
    const title = element?.closest<HTMLElement>(titleSelector);
    if (title && editor.contains(title) && title.closest(toggleSelector)) return { title, node, offset };
    const heading = headingOf(node, editor);
    if (heading && !element?.closest(triggerSelector)) {
        const target = heading.querySelector<HTMLElement>(`:scope > ${titleSelector}`);
        if (target) {
            const index = Array.from(heading.childNodes).indexOf(target);
            return { title: target, node: target, offset: node === heading && offset <= index ? 0 : target.childNodes.length };
        }
    }
    // Chromium can normalize the end of a title to the outer toggle, just
    // before its body. Treat that point as part of the title, not the journal.
    if (node instanceof HTMLElement && node.matches(toggleSelector) && editor.contains(node)) {
        const heading = node.querySelector<HTMLElement>(`:scope > ${headingSelector}`);
        const target = heading?.querySelector<HTMLElement>(`:scope > ${titleSelector}`);
        if (heading && target) {
            const index = Array.from(node.childNodes).indexOf(heading);
            if (offset <= index + 1) return { title: target, node: target, offset: offset <= index ? 0 : target.childNodes.length };
        }
    }
    return null;
}

function titleRangeOf(range: Range, editor: HTMLElement): { title: HTMLElement; range: Range } | null {
    let start = titleBoundary(range.startContainer, range.startOffset, editor);
    let end = titleBoundary(range.endContainer, range.endOffset, editor);
    // A drag selecting the entire visible title can begin at the boundary
    // immediately before the toggle, or end at the start of its hidden body.
    if (!start && end) {
        const toggle = end.title.closest<HTMLElement>(toggleSelector)!;
        if (range.startContainer === toggle.parentNode && range.startOffset === Array.from(toggle.parentNode!.childNodes).indexOf(toggle)) {
            start = { title: end.title, node: end.title, offset: 0 };
        }
    }
    if (start && !end) {
        const toggle = start.title.closest<HTMLElement>(toggleSelector)!;
        const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
        const afterToggle = range.endContainer === toggle.parentNode && range.endOffset === Array.from(toggle.parentNode!.childNodes).indexOf(toggle) + 1;
        if ((body && range.endContainer === body && range.endOffset === 0)
            || (afterToggle && body && (body.hidden || emptyLine(body)))) {
            end = { title: start.title, node: start.title, offset: start.title.childNodes.length };
        }
    }
    if (!start || !end || start.title !== end.title) return null;
    const normalized = document.createRange();
    normalized.setStart(start.node, start.offset);
    normalized.setEnd(end.node, end.offset);
    return { title: start.title, range: normalized };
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

/** Repair only malformed toggle wrappers. Preserve all user content and nested
 * toggles; never guess which independently saved sections should be merged. */
export function normalizeNoteToggles(editor: HTMLElement): boolean {
    let changed = false;
    const selection = window.getSelection();
    for (const toggle of Array.from(editor.querySelectorAll<HTMLElement>(toggleSelector))) {
        if (!editor.contains(toggle)) continue;
        const own = (selector: string) => Array.from(toggle.querySelectorAll<HTMLElement>(selector))
            .find(element => element.closest(toggleSelector) === toggle);
        let heading = toggle.querySelector<HTMLElement>(`:scope > ${headingSelector}`) ?? own(headingSelector);
        let title = heading?.querySelector<HTMLElement>(`:scope > ${titleSelector}`) ?? own(titleSelector);
        let body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`) ?? own(bodySelector);
        let trigger = heading?.querySelector<HTMLElement>(`:scope > ${triggerSelector}`) ?? own(triggerSelector);
        const direct = (container: HTMLElement, nodes: (HTMLElement | undefined)[]) => Array.from(container.childNodes)
            .every(node => nodes.includes(node as HTMLElement) || (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()));
        const valid = !!heading && !!title && !!body && trigger instanceof HTMLButtonElement
            && heading.parentElement === toggle && body.parentElement === toggle
            && trigger.parentElement === heading && title.parentElement === heading && !trigger.hasChildNodes()
            && direct(toggle, [heading, body]) && direct(heading, [trigger, title]);
        const expanded = body ? !body.hidden : trigger?.getAttribute('aria-expanded') !== 'false';
        if (!valid) {
            const anchor = selection?.anchorNode;
            const focus = selection?.focusNode;
            const anchorOffset = selection?.anchorOffset ?? 0;
            const focusOffset = selection?.focusOffset ?? 0;
            const selectionInside = !!anchor && !!focus && toggle.contains(anchor) && toggle.contains(focus);
            const hadTitle = !!title;
            heading ??= document.createElement('div');
            heading.className = 'note-toggle-heading';
            title ??= blankLine();
            title.className = 'note-toggle-title';
            body ??= document.createElement('div');
            body.className = 'note-toggle-body';
            const oldTrigger = trigger;
            if (!(trigger instanceof HTMLButtonElement)) trigger = document.createElement('button');
            trigger.className = 'note-toggle-trigger';

            // Extract the known fields first, then move loose content into the
            // proper field. Moving nodes (not rewriting HTML) retains formatting.
            const headingChildren = Array.from(heading.childNodes);
            // Separate the recognized elements before moving any of their old
            // wrappers, including when a browser has nested one field in another.
            title.remove();
            body.remove();
            trigger.remove();
            heading.remove();
            heading.replaceChildren();
            for (const child of headingChildren) {
                if (child === title) continue;
                if (child === oldTrigger) {
                    if (!emptyLine(child)) {
                        if (emptyLine(title)) title.replaceChildren();
                        title.append(...Array.from(child.childNodes));
                    }
                    continue;
                }
                if (child instanceof Element && child.matches(titleSelector)) title.append(...Array.from(child.childNodes));
                else if (child !== body && child !== trigger && !emptyLine(child)) {
                    if (child instanceof Element && (child.matches(toggleSelector) || child.querySelector(toggleSelector))) body.append(child);
                    else title.append(child);
                }
            }
            if (trigger.hasChildNodes()) {
                if (!emptyLine(trigger)) {
                    if (emptyLine(title)) title.replaceChildren();
                    title.append(...Array.from(trigger.childNodes));
                }
                trigger.replaceChildren();
            }
            heading.append(trigger, title);
            toggle.append(heading, body);
            for (const child of Array.from(toggle.childNodes)) {
                if (child === heading || child === body) continue;
                if (child === oldTrigger || (child instanceof Element && child.matches(triggerSelector))) {
                    if (!emptyLine(child)) {
                        if (emptyLine(title)) title.replaceChildren();
                        title.append(...Array.from(child.childNodes));
                    }
                    child.parentNode?.removeChild(child);
                } else if (child instanceof Element && child.matches(bodySelector)) {
                    body.append(...Array.from(child.childNodes));
                    child.remove();
                } else if (child instanceof Element && child.matches(headingSelector)) {
                    // Strip only duplicate disclosure controls; retain title text.
                    for (const duplicate of Array.from(child.querySelectorAll<HTMLElement>(triggerSelector))) {
                        if (duplicate.closest(toggleSelector) !== toggle) continue;
                        if (duplicate.textContent?.trim()) duplicate.replaceWith(...Array.from(duplicate.childNodes));
                        else duplicate.remove();
                    }
                    for (const wrapper of Array.from(child.querySelectorAll<HTMLElement>(titleSelector))) {
                        if (wrapper.closest(toggleSelector) === toggle) wrapper.replaceWith(...Array.from(wrapper.childNodes));
                    }
                    title.append(...Array.from(child.childNodes));
                    child.remove();
                } else if (child instanceof Element && child.matches(titleSelector)) {
                    title.append(...Array.from(child.childNodes));
                    child.remove();
                } else if (!emptyLine(child)) {
                    (!hadTitle && emptyLine(title) ? title : body).append(child);
                } else child.parentNode?.removeChild(child);
            }
            if (!title.hasChildNodes()) title.append(document.createElement('br'));
            if (!body.hasChildNodes()) body.append(blankLine());
            if (selectionInside && selection && anchor && focus) {
                const length = (node: Node) => node.nodeType === Node.TEXT_NODE ? node.textContent?.length ?? 0 : node.childNodes.length;
                if (editor.contains(anchor) && editor.contains(focus)) {
                    selection.setBaseAndExtent(anchor, Math.min(anchorOffset, length(anchor)), focus, Math.min(focusOffset, length(focus)));
                } else placeCaret(title, true);
            }
            changed = true;
        }
        if (!heading || !title || !body || !trigger) continue;
        // Native input may copy a non-editable attribute onto structural fields.
        for (const field of [toggle, heading, title, body]) {
            if (field.hasAttribute('contenteditable')) { field.removeAttribute('contenteditable'); changed = true; }
        }
        // Remove structural classes accidentally cloned inside an ordinary
        // title. Otherwise fieldOf() treats that text as another editor field.
        for (const stray of title.querySelectorAll<HTMLElement>(`${headingSelector}, ${titleSelector}, ${bodySelector}, ${triggerSelector}`)) {
            if (stray.closest(toggleSelector) !== toggle) continue;
            if (stray.matches(triggerSelector)) stray.replaceWith(...Array.from(stray.childNodes));
            else {
                stray.classList.remove('note-toggle-heading', 'note-toggle-title', 'note-toggle-body');
                stray.removeAttribute('hidden');
            }
            changed = true;
        }
        for (const stray of title.querySelectorAll<HTMLElement>('[contenteditable="false"]')) {
            if (stray.closest(toggleSelector) === toggle && !stray.matches('button, input, .note-toggle-trigger')) {
                stray.removeAttribute('contenteditable');
                changed = true;
            }
        }
        if (trigger.getAttribute('contenteditable') !== 'false') { trigger.setAttribute('contenteditable', 'false'); changed = true; }
        if (trigger.getAttribute('type') !== 'button') { trigger.setAttribute('type', 'button'); changed = true; }
        if (trigger.getAttribute('aria-expanded') !== String(expanded) || trigger.getAttribute('aria-label') !== (expanded ? 'Collapse section' : 'Expand section') || body.hidden === expanded) {
            setExpanded(toggle, expanded);
            changed = true;
        }
        const empty = String(emptyLine(title));
        if (title.dataset.empty !== empty) { title.dataset.empty = empty; changed = true; }
    }
    return changed;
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
    const titleSelection = titleRangeOf(range, editor);
    if (titleSelection) return continueNoteToggle(titleSelection.title.parentElement!, titleSelection.range, false);
    const root = fieldOf(range.startContainer, editor);
    if (root.matches(titleSelector) || root !== fieldOf(range.endContainer, editor) || !root.contains(range.commonAncestorContainer)) return false;
    // A caret inside a structural wrapper is not a free journal position.
    // Range.extractContents would split the heading from its body.
    for (const endpoint of [range.startContainer, range.endContainer]) {
        const toggle = elementOf(endpoint)?.closest(toggleSelector);
        if (toggle && !root.matches(bodySelector)) return false;
        if (toggle && root.matches(bodySelector) && toggle !== root.closest(toggleSelector)) return false;
    }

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
function continueNoteToggle(heading: HTMLElement, range: Range, exitEmpty = true): boolean {
    const toggle = heading.parentElement;
    const title = heading.querySelector<HTMLElement>(`:scope > ${titleSelector}`);
    const body = toggle?.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
    if (!toggle?.matches(toggleSelector) || !title || !body) return false;

    if (exitEmpty && emptyLine(title) && emptyLine(body)) {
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
        return true;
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
    return true;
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
        normalizeNoteToggles(editor);
        const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
        const title = toggle.querySelector<HTMLElement>(`:scope > .note-toggle-heading > ${titleSelector}`);
        if (!body || !title) return;
        const expanded = body.hidden;
        // Move the editing caret before hiding content or notifying scroll listeners.
        if (document.activeElement === editor || editor.contains(window.getSelection()?.focusNode ?? null)) {
            placeCaret(title, true);
        }
        setExpanded(toggle, expanded);
        notify(editor);
    };
    const onBeforeInput = (event: InputEvent) => {
        if (event.defaultPrevented || !event.cancelable || event.isComposing) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        let range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer) || !editor.querySelector(toggleSelector)) return;
        const enter = ['insertParagraph', 'insertLineBreak'].includes(event.inputType);
        const titleSelection = titleRangeOf(range, editor);
        if (titleSelection && enter) {
            event.preventDefault();
            if (continueNoteToggle(titleSelection.title.parentElement!, titleSelection.range)) notify(editor);
            return;
        }
        if (titleSelection && event.inputType.startsWith('delete')) {
            const title = titleSelection.title;
            if (!range.collapsed) {
                // Delete the selected text, never the title wrapper or trigger.
                event.preventDefault();
                const selected = titleSelection.range;
                selected.deleteContents();
                if (emptyLine(title)) {
                    title.replaceChildren(document.createElement('br'));
                    placeCaret(title);
                } else {
                    selected.collapse(true);
                    selection.removeAllRanges();
                    selection.addRange(selected);
                }
                notify(editor);
                return;
            }
            if (event.inputType === 'deleteContentBackward' && emptyLine(title)) {
                const toggle = title.closest<HTMLElement>(toggleSelector)!;
                const body = toggle.querySelector<HTMLElement>(`:scope > ${bodySelector}`);
                if (body) {
                    event.preventDefault();
                    const line = blankLine();
                    const content = emptyLine(body) ? [] : Array.from(body.childNodes);
                    toggle.replaceWith(line, ...content);
                    placeCaret(line);
                    notify(editor);
                    return;
                }
            }
            if (!title.contains(range.startContainer)) {
                range = titleSelection.range;
                selection.removeAllRanges();
                selection.addRange(range);
            }
        }
        if (titleSelection && event.inputType.startsWith('insert') && !enter
            && (!titleSelection.title.contains(range.startContainer) || !titleSelection.title.contains(range.endContainer))) {
            const normalized = titleSelection.range;
            // A native insert at a wrapper boundary may create a new field or
            // put characters into the disclosure button. Insert plain typed
            // text in the title instead; leave IME/paste to the normal path.
            if (event.data !== null && ['insertText', 'insertReplacementText'].includes(event.inputType)) {
                event.preventDefault();
                normalized.deleteContents();
                const text = document.createTextNode(event.data);
                normalized.insertNode(text);
                placeCaret(text, true);
                notify(editor);
                return;
            }
            range = normalized;
            selection.removeAllRanges();
            selection.addRange(range);
        }
        const field = fieldOf(range.startContainer, editor);
        const end = fieldOf(range.endContainer, editor);
        // A boundary at a wrapper can be neither the title nor the body.
        // Do not let the browser split a section into incomplete siblings.
        const unsafeBoundary = (node: Node, field: HTMLElement) => {
            const toggle = elementOf(node)?.closest(toggleSelector);
            return !!toggle && toggle !== field.closest(toggleSelector);
        };
        if ((event.inputType.startsWith('delete') || event.inputType.startsWith('insert'))
            && (unsafeBoundary(range.startContainer, field) || unsafeBoundary(range.endContainer, end))) {
            event.preventDefault();
            return;
        }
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
        if (event.defaultPrevented || !event.cancelable || event.isComposing) return;
        const backspace = event.key === 'Backspace' && !event.ctrlKey && !event.metaKey && !event.altKey;
        if (event.key !== 'Enter' && !backspace) return;
        if (event.target instanceof Element && event.target.closest(triggerSelector)) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        const titleSelection = titleRangeOf(range, editor);
        if (!titleSelection || (backspace && (!range.collapsed || !emptyLine(titleSelection.title)))) return;
        // Dispatch beforeinput so the same handler and Undo bookkeeping run
        // for hardware keys and software keyboards that emit keydown.
        const inputType = backspace ? 'deleteContentBackward' : 'insertParagraph';
        if (!editor.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType }))) {
            event.preventDefault();
        }
    };
    const onInput = () => { normalizeNoteToggles(editor); };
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
