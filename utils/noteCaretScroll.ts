/** Scroll delta for the actual caret within the usable part of the viewport. */
export function getNoteCaretScroll(
    caret: { top: number; bottom: number },
    visible: { top: number; bottom: number },
    opening: boolean,
): number {
    const height = visible.bottom - visible.top;
    if (height < 40) return 0;

    const margin = Math.min(24, height * 0.15);
    // Make room to type on opening; afterwards only intervene close to an edge.
    const lowerLimit = opening ? visible.top + height * 0.65 : visible.bottom - margin;
    if (caret.top >= visible.top + margin && caret.bottom <= lowerLimit) return 0;

    const center = (caret.top + caret.bottom) / 2;
    const delta = center - (visible.top + height / 2);
    return Math.abs(delta) < 8 ? 0 : Math.round(delta);
}

/** Measure the selection endpoint, without changing the document or selection. */
export function getNoteCaretRect(editor: HTMLElement): { top: number; bottom: number } | null {
    const selection = window.getSelection();
    const node = selection?.focusNode;
    if (!selection || !node || !editor.contains(node)) return null;

    const range = document.createRange();
    range.setStart(node, selection.focusOffset);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    if (rect.height > 0) return rect;

    // Some empty lines and element-boundary selections have no collapsed range rect.
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.length) {
        const offset = selection.focusOffset;
        const length = node.textContent.length;
        range.setStart(node, offset < length ? offset : offset - 1);
        range.setEnd(node, offset < length ? offset + 1 : offset);
        const adjacent = range.getBoundingClientRect();
        if (adjacent.height > 0) return adjacent;
    }
    if (node instanceof Element) {
        const next = node.childNodes[selection.focusOffset];
        const previous = node.childNodes[selection.focusOffset - 1];
        const adjacent = next ?? previous;
        if (adjacent) {
            range.selectNode(adjacent);
            const rects = range.getClientRects();
            const line = next ? rects[0] : rects[rects.length - 1];
            if (line?.height > 0) return line;
        }
    }

    const element = node instanceof HTMLElement ? node : node.parentElement ?? editor;
    const bounds = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    const top = bounds.top + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0);
    const lineHeight = parseFloat(style.lineHeight) || (parseFloat(style.fontSize) || 16) * 1.5;
    return { top, bottom: top + lineHeight };
}
