export function hasNoteContent(html: string): boolean {
    const template = document.createElement('template');
    template.innerHTML = html;
    return !!template.content.textContent?.replace(/[\s\u200b-\u200d\ufeff]/gu, '')
        || !!template.content.querySelector('img, video, audio, svg, canvas, .note-toggle, input[type="checkbox"][checked]');
}

export function readNotes(value: unknown, template?: string): Record<string, string> {
    if (typeof value === 'string') {
        let parsed: unknown;
        try { parsed = JSON.parse(value); } catch { /* Legacy plain text or HTML. */ }
        value = parsed && typeof parsed === 'object' ? parsed : { legacy: value };
    }
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(Object.entries(value).filter(([date, html]) =>
        typeof html === 'string' && (date === 'legacy' || html !== template) && hasNoteContent(html)
    ));
}
