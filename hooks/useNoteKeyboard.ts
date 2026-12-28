import { useEffect, useRef, useState } from 'react';
import { getNoteCaretRect, getNoteCaretScroll } from '../utils/noteCaretScroll';
import { getNoteCaretExtraRoom, getNoteKeyboardInset, getNoteViewportScrollRoom, isNoteKeyboardOpen, KEYBOARD_CLOSE_THRESHOLD } from '../utils/noteKeyboardGeometry';

const OPEN_SETTLE_MS = 220;
const SCROLL_COOLDOWN_MS = 400;

export function useNoteKeyboard(enabled: boolean) {
    const notesRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [isFocused, setIsFocused] = useState(false);
    const controllerRef = useRef<{ focus: () => void; blur: () => void } | null>(null);

    useEffect(() => {
        if (!enabled) {
            setIsFocused(false);
            return;
        }
        const viewport = window.visualViewport;
        const notes = notesRef.current;
        const shell = notes?.closest<HTMLElement>('.app-shell');
        const geometry = () => ({
            layoutHeight: document.documentElement.clientHeight || window.innerHeight,
            visualHeight: viewport?.height ?? window.innerHeight,
            offsetTop: viewport?.offsetTop ?? 0,
        });
        let fullHeight = geometry().visualHeight;
        let keyboardOpen = false;
        let opening = false;
        let focused = false;
        let checkTimer: number | undefined;
        let settleTimer: number | undefined;
        let blurTimer: number | undefined;
        let footerTimer: number | undefined;
        let lastScroll = -Infinity;
        let lastHeight = fullHeight;
        let lastLayoutHeight = geometry().layoutHeight;
        let lastWidth = viewport?.width ?? window.innerWidth;
        let scrollRoom = 0;
        let lastInset = -1;
        let manualUntil = -Infinity;
        let settled = false;

        const getEditor = () => {
            const active = document.activeElement;
            return active instanceof HTMLElement && active.isContentEditable && notes?.contains(active)
                ? active : null;
        };

        // The toolbar inherits this directly, with no React render or transform
        // animation between the visual viewport event and the fixed CSS position.
        const updateAnchor = () => {
            const inset = focused ? getNoteKeyboardInset(geometry()) : 0;
            if (inset === lastInset) return;
            lastInset = inset;
            shell?.style.setProperty('--note-keyboard-inset', `${inset}px`);
        };

        const setRoom = (room: number) => {
            if (scrollRoom === room) return;
            scrollRoom = room;
            if (room) notes?.style.setProperty('--note-scroll-room', `${room}px`);
            else notes?.style.removeProperty('--note-scroll-room');
        };
        const clearPendingFooter = () => {
            window.clearTimeout(footerTimer);
            footerTimer = undefined;
            shell?.removeAttribute('data-note-keyboard-pending');
        };
        const hideFooterTemporarily = (duration: number) => {
            window.clearTimeout(footerTimer);
            shell?.setAttribute('data-note-keyboard-pending', 'true');
            footerTimer = window.setTimeout(clearPendingFooter, duration);
        };
        const cancelCheck = () => {
            window.clearTimeout(checkTimer);
            checkTimer = undefined;
        };
        const cancelSettle = () => {
            window.clearTimeout(settleTimer);
            settleTimer = undefined;
        };

        const checkCaret = () => {
            checkTimer = undefined;
            const editor = getEditor();
            if (!keyboardOpen || !settled || !editor || performance.now() < manualUntil) return;
            const caret = getNoteCaretRect(editor);
            if (!caret) return;

            const { offsetTop, visualHeight } = geometry();
            const viewportBottom = offsetTop + visualHeight;
            const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? offsetTop;
            const toolbarTop = toolbarRef.current?.getBoundingClientRect().top ?? viewportBottom;
            const delta = getNoteCaretScroll(caret, {
                top: Math.max(offsetTop, headerBottom),
                bottom: Math.min(viewportBottom, toolbarTop),
            }, opening);
            opening = false;
            if (!delta) return;

            // The last line can be centered, but only add space when the actual
            // scroll range is insufficient. Never insert a big spacer on focus.
            const scroller = document.scrollingElement ?? document.documentElement;
            const extra = getNoteCaretExtraRoom(delta, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
            if (extra) setRoom(scrollRoom + extra);
            lastScroll = performance.now();
            window.scrollBy({ top: delta, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        };

        const scheduleCheck = () => {
            if (!keyboardOpen || !settled || !getEditor() || checkTimer !== undefined || performance.now() < manualUntil) return;
            checkTimer = window.setTimeout(checkCaret, Math.max(60, lastScroll + SCROLL_COOLDOWN_MS - performance.now()));
        };

        const settleViewport = () => {
            cancelSettle();
            cancelCheck();
            settled = false;
            settleTimer = window.setTimeout(() => {
                settleTimer = undefined;
                if (!keyboardOpen || !focused) return;
                settled = true;
                // Only visual-viewport browsers need occlusion padding. On Android
                // resizes-content the layout already ends at the keyboard edge.
                setRoom(Math.max(scrollRoom, getNoteViewportScrollRoom(geometry())));
                scheduleCheck();
            }, OPEN_SETTLE_MS);
        };

        const updateViewport = () => {
            const current = geometry();
            const height = current.visualHeight;
            const width = viewport?.width ?? window.innerWidth;
            if (Math.abs(width - lastWidth) > 80) fullHeight = current.layoutHeight;
            lastWidth = width;
            updateAnchor();
            const nextOpen = (focused || keyboardOpen) && isNoteKeyboardOpen(current, fullHeight, keyboardOpen);
            if (nextOpen && !keyboardOpen) {
                keyboardOpen = true;
                opening = true;
                shell?.setAttribute('data-note-keyboard-open', 'true');
                clearPendingFooter();
                settleViewport();
            } else if (!nextOpen && keyboardOpen) {
                keyboardOpen = false;
                opening = false;
                settled = false;
                cancelSettle();
                cancelCheck();
                setRoom(0);
                shell?.removeAttribute('data-note-keyboard-open');
                hideFooterTemporarily(OPEN_SETTLE_MS);
            } else if (nextOpen && (height !== lastHeight || current.layoutHeight !== lastLayoutHeight)) {
                settleViewport();
            }
            lastHeight = height;
            lastLayoutHeight = current.layoutHeight;
            if (!focused && (Math.max(current.layoutHeight - height, fullHeight - height) < KEYBOARD_CLOSE_THRESHOLD || height > fullHeight)) fullHeight = height;
        };

        const focus = () => {
            window.clearTimeout(blurTimer);
            focused = true;
            if (!keyboardOpen) hideFooterTemporarily(1000);
            setIsFocused(true);
            updateViewport();
            scheduleCheck();
        };
        const blur = () => {
            window.clearTimeout(blurTimer);
            blurTimer = window.setTimeout(() => {
                if (getEditor()) return;
                focused = false;
                setIsFocused(false);
                if (!keyboardOpen) clearPendingFooter();
                updateViewport();
            }, 100);
        };
        controllerRef.current = { focus, blur };
        const caretChanged = () => scheduleCheck();
        const input = () => { manualUntil = -Infinity; scheduleCheck(); };
        const editorPointerDown = (event: PointerEvent) => {
            // Android Back may dismiss the keyboard without blurring the note.
            // A later tap can reopen it without another focus event.
            const editor = getEditor();
            if (!keyboardOpen && editor && event.target instanceof Node && editor.contains(event.target)) hideFooterTemporarily(1000);
        };
        const manualScroll = () => {
            cancelCheck();
            opening = false;
            manualUntil = performance.now() + 250;
        };
        // Scrolling only re-anchors the toolbar if the visual viewport itself pans;
        // it never changes document padding or schedules a caret correction.
        viewport?.addEventListener('resize', updateViewport);
        viewport?.addEventListener('scroll', updateAnchor);
        window.addEventListener('resize', updateViewport);
        document.addEventListener('selectionchange', caretChanged);
        document.addEventListener('touchmove', manualScroll, { passive: true });
        notes?.addEventListener('input', input);
        notes?.addEventListener('pointerdown', editorPointerDown);
        if (getEditor()) focus();

        return () => {
            controllerRef.current = null;
            cancelCheck();
            cancelSettle();
            window.clearTimeout(blurTimer);
            clearPendingFooter();
            viewport?.removeEventListener('resize', updateViewport);
            viewport?.removeEventListener('scroll', updateAnchor);
            window.removeEventListener('resize', updateViewport);
            document.removeEventListener('selectionchange', caretChanged);
            document.removeEventListener('touchmove', manualScroll);
            notes?.removeEventListener('input', input);
            notes?.removeEventListener('pointerdown', editorPointerDown);
            notes?.style.removeProperty('--note-scroll-room');
            shell?.style.removeProperty('--note-keyboard-inset');
            shell?.removeAttribute('data-note-keyboard-open');
        };
    }, [enabled]);

    return { notesRef, headerRef, toolbarRef, isFocused,
        handleFocus: () => controllerRef.current?.focus(),
        handleBlur: () => controllerRef.current?.blur() };
}
