export const NEURAL_INTERVAL_VOICES = [
  { id: 'bella', label: 'Bella', variant: 'Bella', engine: 'neural' },
  { id: 'luna', label: 'Luna', variant: 'Luna', engine: 'neural' },
  { id: 'rosie', label: 'Rosie', variant: 'Rosie', engine: 'neural' },
  { id: 'kiki', label: 'Kiki', variant: 'Kiki', engine: 'neural' },
] as const;

export const STANDARD_INTERVAL_VOICES = [
  { id: 'belinda', label: 'Belinda', variant: 'belinda', engine: 'standard' },
  { id: 'andrea', label: 'Andrea', variant: 'Andrea', engine: 'standard' },
  { id: 'steph', label: 'Steph', variant: 'steph3', engine: 'standard' },
  { id: 'soft', label: 'Soft', variant: 'f5', engine: 'standard' },
] as const;

export const INTERVAL_VOICES = [...NEURAL_INTERVAL_VOICES, ...STANDARD_INTERVAL_VOICES];

export type IntervalVoice = typeof INTERVAL_VOICES[number]['id'];
export type NeuralIntervalVoice = typeof NEURAL_INTERVAL_VOICES[number]['id'];
export type IntervalPronunciation = 'en-us' | 'en-gb' | 'auto';

export interface IntervalSpeechSettings {
  voice: NeuralIntervalVoice;
  pronunciation: 'en-us';
}

export const DEFAULT_INTERVAL_SPEECH: IntervalSpeechSettings = {
  voice: 'bella',
  pronunciation: 'en-us',
};

export const DEFAULT_STANDARD_INTERVAL_VOICE = 'belinda';

export function getIntervalVoice(value: unknown) {
  return INTERVAL_VOICES.find(voice => voice.id === value);
}

export function normalizeIntervalSpeech(value: unknown): IntervalSpeechSettings {
  const settings = value as { voice?: unknown } | undefined;
  const voice = NEURAL_INTERVAL_VOICES.find(item => item.id === settings?.voice);
  return {
    voice: voice?.id ?? DEFAULT_INTERVAL_SPEECH.voice,
    pronunciation: DEFAULT_INTERVAL_SPEECH.pronunciation,
  };
}
