import { useEffect, useRef, useState } from 'react';
import { getNoteCaretRect, getNoteCaretScroll } from '../utils/noteCaretScroll';

const KEYBOARD_THRESHOLD = 100;
const OPEN_SETTLE_MS = 180;
const SCROLL_COOLDOWN_MS = 400;

export function useNoteKeyboard(enabled: boolean) {
    const notesRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [scrollSpace, setScrollSpace] = useState(0);
    const [isFocused, setIsFocused] = useState(false);
    const controllerRef = useRef<{ focus: () => void; blur: () => void } | null>(null);

    useEffect(() => {
        if (!enabled) {
            setIsFocused(false);
            setKeyboardHeight(0);
            setScrollSpace(0);
            return;
        }
        const viewport = window.visualViewport;
        let fullHeight = viewport?.height ?? window.innerHeight;
        let keyboardOpen = false;
        let opening = false;
        let focused = false;
        let checkTimer: number | undefined;
        let blurTimer: number | undefined;
        let lastScroll = -Infinity;
        let lastHeight = fullHeight;
        let lastWidth = viewport?.width ?? window.innerWidth;

        const getEditor = () => {
            const active = document.activeElement;
            return active instanceof HTMLElement && active.isContentEditable && notesRef.current?.contains(active)
                ? active : null;
        };

        const cancelCheck = () => {
            window.clearTimeout(checkTimer);
            checkTimer = undefined;
        };

        const checkCaret = () => {
            checkTimer = undefined;
            const editor = getEditor();
            if (!keyboardOpen || !editor) return;
            const caret = getNoteCaretRect(editor);
            if (!caret) return;

            const viewportTop = viewport?.offsetTop ?? 0;
            const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
            const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? viewportTop;
            const toolbarTop = toolbarRef.current?.getBoundingClientRect().top ?? viewportBottom;
            const delta = getNoteCaretScroll(caret, {
                top: Math.max(viewportTop, headerBottom),
                bottom: Math.min(viewportBottom, toolbarTop),
            }, opening);
            opening = false;
            if (!delta) return;

            lastScroll = performance.now();
            window.scrollBy({ top: delta, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        };

        const scheduleCheck = (settle = false) => {
            if (!keyboardOpen || !getEditor()) return;
            if (settle) cancelCheck();
            else if (checkTimer !== undefined) return;
            const wait = settle || opening ? OPEN_SETTLE_MS : 60;
            checkTimer = window.setTimeout(checkCaret, Math.max(wait, lastScroll + SCROLL_COOLDOWN_MS - performance.now()));
        };

        const updateViewport = (resized: boolean) => {
            const height = viewport?.height ?? window.innerHeight;
            const width = viewport?.width ?? window.innerWidth;
            if (Math.abs(width - lastWidth) > 80) fullHeight = window.innerHeight;
            lastWidth = width;
            const offset = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
            const shrink = Math.max(window.innerHeight - height, fullHeight - height);
            const nextOpen = focused && shrink >= KEYBOARD_THRESHOLD;
            setKeyboardHeight(focused && offset > 50 ? offset : 0);
            // Scrolling itself must not change the document height, or it can cause a loop.
            setScrollSpace(nextOpen ? Math.ceil(Math.max(0, window.innerHeight - height) + height / 2) : 0);
            if (nextOpen && !keyboardOpen) {
                opening = true;
                keyboardOpen = true;
                scheduleCheck(true);
            } else if (!nextOpen && keyboardOpen) {
                keyboardOpen = false;
                opening = false;
                cancelCheck();
            } else if (nextOpen && resized && height !== lastHeight) {
                // Wait for keyboard animation and any native caret pan to finish.
                scheduleCheck(true);
            }
            lastHeight = height;
            if (!focused && (shrink < KEYBOARD_THRESHOLD || height > fullHeight)) fullHeight = height;
        };

        const focus = () => {
            window.clearTimeout(blurTimer);
            focused = true;
            setIsFocused(true);
            updateViewport(true);
            scheduleCheck(opening);
        };
        const blur = () => {
            window.clearTimeout(blurTimer);
            blurTimer = window.setTimeout(() => {
                if (getEditor()) return;
                focused = false;
                setIsFocused(false);
                updateViewport(false);
            }, 100);
        };
        controllerRef.current = { focus, blur };
        const resize = () => updateViewport(true);
        const viewportScroll = () => updateViewport(false);
        const caretChanged = () => scheduleCheck();
        const manualScroll = () => {
            // Let a finger drag win over pending auto-scroll work.
            cancelCheck();
            opening = false;
        };
        const notes = notesRef.current;
        viewport?.addEventListener('resize', resize);
        viewport?.addEventListener('scroll', viewportScroll);
        window.addEventListener('resize', resize);
        document.addEventListener('selectionchange', caretChanged);
        document.addEventListener('touchmove', manualScroll, { passive: true });
        notes?.addEventListener('input', caretChanged);
        if (getEditor()) focus();

        return () => {
            controllerRef.current = null;
            cancelCheck();
            window.clearTimeout(blurTimer);
            viewport?.removeEventListener('resize', resize);
            viewport?.removeEventListener('scroll', viewportScroll);
            window.removeEventListener('resize', resize);
            document.removeEventListener('selectionchange', caretChanged);
            document.removeEventListener('touchmove', manualScroll);
            notes?.removeEventListener('input', caretChanged);
        };
    }, [enabled]);

    return { notesRef, headerRef, toolbarRef, keyboardHeight, scrollSpace, isFocused,
        handleFocus: () => controllerRef.current?.focus(),
        handleBlur: () => controllerRef.current?.blur() };
}
