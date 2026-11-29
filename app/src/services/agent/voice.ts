import * as Speech from 'expo-speech';

/**
 * Voice I/O for the agent.
 * - Speaking replies uses the device's own text-to-speech (expo-speech), Hebrew voice.
 * - Listening is mocked: real speech recognition will come from the OpenAI connection.
 *   The mock returns sample questions so the voice flow can be tested end to end.
 */
const SAMPLE_QUESTIONS = [
  'מה אני יכול להכין היום?',
  'מה עומד לפוג השבוע?',
  'אין לי ביצים, מה אפשר להכין?',
  'מה אפשר לשים במקום חלב?',
  'מה יש לי בבית?',
];
let sampleIndex = 0;

export const mockTranscribe = async (): Promise<string> => SAMPLE_QUESTIONS[sampleIndex++ % SAMPLE_QUESTIONS.length];

let fallback: ReturnType<typeof setTimeout> | undefined;

export function speak(text: string, onDone?: () => void) {
  void Speech.stop();
  if (fallback) clearTimeout(fallback);
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    if (fallback) clearTimeout(fallback);
    onDone?.();
  };
  const clean = text.replace(/[•]/g, '');
  // Some devices (and browsers without a Hebrew voice) never fire onDone.
  // Fall back to an estimate of the speaking time so the UI never stays stuck on "speaking".
  fallback = setTimeout(done, 1500 + clean.length * 70);
  Speech.speak(clean, { language: 'he-IL', rate: 1.0, onDone: done, onStopped: done, onError: done });
}

export const stopSpeaking = (): void => { void Speech.stop(); };
