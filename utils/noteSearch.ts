/** Search journal text without altering the editable HTML or its undo history. */
type TextSegment = { node: Text; start: number; end: number; offset: number };

const blockTags = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT',
    'FIGCAPTION', 'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR',
    'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TD', 'TH', 'TR', 'UL']);

export function findNoteMatches(text: string, query: string): { start: number; end: number }[] {
    const needle = query.trim();
    if (!needle) return [];
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Array.from(text.matchAll(new RegExp(escaped, 'giu')), match => ({
        start: match.index!, end: match.index! + match[0].length,
    }));
}

/** Inline formatting joins naturally; a line or block boundary separates words. */
function indexNote(root: Node) {
    let text = '';
    const segments: TextSegment[] = [];
    const boundary = () => {
        if (text.length && !text.endsWith('\n')) text += '\n';
    };
    function visit(node: Node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const value = (node as Text).data;
            // Ignore editor caret placeholders, but retain the offsets of real characters.
            for (const match of value.matchAll(/[^\u200b\ufeff]+/gu)) {
                const start = text.length;
                text += match[0];
                segments.push({ node: node as Text, start, end: text.length, offset: match.index! });
            }
            return;
        }
        if (node instanceof Element && (node.matches('script, style, template') || (node !== root && node.matches('[contenteditable="false"]')))) return;
        const block = node instanceof Element && (blockTags.has(node.tagName) || node.tagName === 'BR');
        if (block) boundary();
        for (const child of node.childNodes) visit(child);
        if (block) boundary();
    }
    visit(root);
    return { text, segments };
}

export function getNoteSearchText(html: string): string {
    const template = document.createElement('template');
    template.innerHTML = html;
    return indexNote(template.content).text;
}

export function getNoteSearchRanges(root: Node, query: string): Range[] {
    const { text, segments } = indexNote(root);
    return findNoteMatches(text, query).flatMap(match => {
        const first = segments.find(segment => segment.start <= match.start && match.start < segment.end);
        const last = segments.find(segment => segment.start < match.end && match.end <= segment.end);
        if (!first || !last) return [];
        const range = document.createRange();
        range.setStart(first.node, first.offset + match.start - first.start);
        range.setEnd(last.node, last.offset + match.end - last.start);
        return [range];
    });
}

export const NOTE_SEARCH_HIGHLIGHT = 'note-search-match';

/** CSS highlights live outside the DOM and therefore never enter stored notes. */
export function setNoteSearchHighlights(root: HTMLElement, query: string) {
    if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return;
    CSS.highlights.delete(NOTE_SEARCH_HIGHLIGHT);
    if (!query.trim()) return;
    const ranges = Array.from(root.querySelectorAll<HTMLElement>('[data-note-editor]'))
        .filter(editor => !editor.closest('[hidden]'))
        .flatMap(editor => getNoteSearchRanges(editor, query));
    CSS.highlights.set(NOTE_SEARCH_HIGHLIGHT, new Highlight(...ranges));
}

export function clearNoteSearchHighlights() {
    if (typeof CSS !== 'undefined' && CSS.highlights) CSS.highlights.delete(NOTE_SEARCH_HIGHLIGHT);
}
