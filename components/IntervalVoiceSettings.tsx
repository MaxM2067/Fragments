import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, ChevronDown } from 'lucide-react';
import { cueLanguage, createIntervalClip, pcmToWav } from '../utils/intervalAudio';
import { NEURAL_INTERVAL_VOICES, normalizeIntervalSpeech } from '../utils/intervalVoices';
import type { IntervalSpeechSettings } from '../utils/intervalVoices';

interface Props {
  value: IntervalSpeechSettings;
  onSave: (settings: IntervalSpeechSettings) => void;
  timerRunning: boolean;
  onPreview: () => void;
}

const PREVIEW_TEXT = 'Up. Down. Breathe in. Breathe out.';

const IntervalVoiceSettings: React.FC<Props> = ({ value, onSave, timerRunning, onPreview }) => {
  const [draft, setDraft] = useState(value);
  const [preparedPreview, setPreparedPreview] = useState<{ key: string; wav: Blob } | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const cache = useRef(new Map<string, Blob>());
  const playback = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const language = cueLanguage(PREVIEW_TEXT, navigator.language || 'en-US', draft.pronunciation);
  const previewKey = JSON.stringify([draft.voice, language]);
  const preview = preparedPreview?.key === previewKey ? preparedPreview.wav : null;

  const stopPreview = () => {
    const current = playback.current;
    if (!current) return;
    playback.current = null;
    current.audio.onended = null;
    current.audio.onerror = null;
    current.audio.pause();
    URL.revokeObjectURL(current.url);
    setPlaying(false);
  };

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    stopPreview();
    setPreparedPreview(null);
    setError('');
    if (timerRunning) {
      setLoading(false);
      return;
    }
    const cached = cache.current.get(previewKey);
    if (cached) {
      setPreparedPreview({ key: previewKey, wav: cached });
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 150000);
    let cancelled = false;
    setLoading(true);
    void createIntervalClip(PREVIEW_TEXT, 12, language, draft.voice, controller.signal).then(clip => {
      if (cancelled) return;
      const wav = pcmToWav(clip);
      cache.current.set(previewKey, wav);
      setPreparedPreview({ key: previewKey, wav });
    }).catch(() => {
      if (!cancelled) setError('Could not prepare the preview.');
    }).finally(() => {
      clearTimeout(timeout);
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timeout);
      stopPreview();
    };
  }, [draft.voice, language, previewKey, retry, timerRunning]);

  useEffect(() => () => stopPreview(), []);

  const togglePreview = () => {
    if (playing) {
      stopPreview();
      return;
    }
    if (!preview) {
      setRetry(current => current + 1);
      return;
    }
    onPreview();
    const url = URL.createObjectURL(preview);
    const audio = new Audio(url);
    const current = { audio, url };
    playback.current = current;
    const failed = () => {
      if (playback.current !== current) return;
      stopPreview();
      setError('Could not play the preview.');
    };
    audio.onended = stopPreview;
    audio.onerror = failed;
    setError('');
    setPlaying(true);
    void audio.play().catch(failed);
  };

  const changed = draft.voice !== value.voice || draft.pronunciation !== value.pronunciation;
  const selectClass = 'w-full min-h-11 bg-white px-3 pr-9 rounded-block text-sm font-semibold outline-none border border-[var(--color-border)] focus:border-emerald-600 appearance-none';

  return (
    <section className="space-y-3" aria-label="Interval timer voice">
      <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2">Interval timer voice</h3>
      <div className="surface-panel space-y-3">
        <div>
          <label htmlFor="interval-voice" className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Female voice</label>
          <div className="relative mt-1">
            <select id="interval-voice" value={draft.voice} className={selectClass}
              onChange={event => setDraft(normalizeIntervalSpeech({ voice: event.target.value }))}>
              {NEURAL_INTERVAL_VOICES.map(voice => <option key={voice.id} value={voice.id}>{voice.label}</option>)}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-3 text-slate-500" />
          </div>
        </div>
        <p className="text-xs text-slate-500">US English. First use downloads about 40 MB; speech is then generated on this device. Other languages use a standard voice.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={togglePreview} disabled={loading || timerRunning}
            className="min-h-11 bg-white border border-[var(--color-border)] text-slate-700 rounded-block font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50">
            {playing ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            {playing ? 'Stop' : loading ? 'Preparing…' : error && !preview ? 'Retry preview' : 'Preview'}
          </button>
          <button type="button" disabled={!changed} onClick={() => { stopPreview(); onSave(draft); }}
            className="min-h-11 bg-emerald-600 text-white rounded-block font-semibold text-sm active:scale-95 disabled:opacity-50">
            Save voice
          </button>
        </div>
        {timerRunning ? <p className="text-xs text-slate-500">Pause the interval timer to preview a voice.</p>
          : error ? <p role="status" className="text-xs text-rose-600">{error}</p>
          : <p className="text-xs text-slate-500">{PREVIEW_TEXT}</p>}
      </div>
    </section>
  );
};

export default IntervalVoiceSettings;
