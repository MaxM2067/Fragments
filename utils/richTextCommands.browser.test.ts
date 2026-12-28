// Browser DOM regression tests. Bundle with esbuild and run in a blank HTML page.
import { applyRichTextCommand } from './richTextCommands';

const editor = document.createElement('div');
editor.contentEditable = 'true';
document.body.append(editor);

function select(start: Node, startOffset: number, end = start, endOffset = startOffset) {
    editor.focus();
    const range = document.createRange();
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
}

function equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`Expected ${expected}; got ${actual}`);
}

function highlightedText() {
    return Array.from(editor.querySelectorAll('mark'))
        .filter(mark => !mark.parentElement?.closest('mark'))
        .map(mark => mark.textContent).join('');
}

const results: string[] = [];
function test(name: string, run: () => void) {
    try {
        run();
        results.push(`PASS: ${name}`);
    } catch (error) {
        results.push(`FAIL: ${name}: ${error}`);
    }
}

test('second press toggles off without selecting again and fires autosave', () => {
    editor.innerHTML = 'hello world';
    let inputs = 0;
    const listener = () => inputs++;
    editor.addEventListener('input', listener);
    select(editor.firstChild!, 0, editor.firstChild!, 5);
    applyRichTextCommand('highlight');
    equal(editor.innerHTML, '<mark>hello</mark> world');
    equal(window.getSelection()?.toString(), 'hello');
    applyRichTextCommand('highlight');
    equal(editor.innerHTML, 'hello world');
    equal(window.getSelection()?.toString(), 'hello');
    equal(inputs, 2);
    editor.removeEventListener('input', listener);
});

test('partial removal preserves unselected marks and bold/italic formatting', () => {
    editor.innerHTML = '<mark>one <b><i>two</i></b> three</mark>';
    const text = editor.querySelector('i')!.firstChild!;
    select(text, 0, text, 3);
    applyRichTextCommand('highlight');
    equal(editor.innerHTML, '<mark>one </mark><b><i>two</i></b><mark> three</mark>');
    equal(window.getSelection()?.toString(), 'two');
});

test('mixed selection across paragraphs and inline styles highlights all text, then removes it', () => {
    editor.innerHTML = '<div><mark>one</mark> <b>two</b></div><div><i>three</i></div>';
    const first = editor.querySelector('mark')!.firstChild!;
    const last = editor.querySelector('i')!.firstChild!;
    select(first, 0, last, 5);
    applyRichTextCommand('highlight');
    equal(highlightedText(), 'one twothree');
    applyRichTextCommand('highlight');
    equal(editor.querySelectorAll('mark').length, 0);
    equal(editor.innerHTML, '<div>one <b>two</b></div><div><i>three</i></div>');
});

test('old nested markers are removed from the selected substring only', () => {
    editor.innerHTML = '<mark><mark>abcde</mark></mark>';
    const text = editor.querySelector('mark mark')!.firstChild!;
    select(text, 1, text, 4);
    applyRichTextCommand('highlight');
    equal(editor.textContent, 'abcde');
    equal(highlightedText(), 'ae');
    equal(window.getSelection()?.toString(), 'bcd');
});

test('collapsed caret inside a marker continues typing without highlighting existing words', () => {
    editor.innerHTML = '<mark>abc</mark>';
    const text = editor.querySelector('mark')!.firstChild!;
    select(text, 1);
    applyRichTextCommand('highlight');
    equal(highlightedText(), 'abc');
    equal(window.getSelection()?.anchorNode?.parentElement?.closest('mark') ?? null, null);
    equal(window.getSelection()?.isCollapsed, true);
});

const output = document.createElement('pre');
output.id = 'results';
output.textContent = results.join('\n');
document.body.append(output);
