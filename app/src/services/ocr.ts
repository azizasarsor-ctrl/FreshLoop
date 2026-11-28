/**
 * Receipt OCR. The app calls OCR through a small server function so the API key
 * never ships inside the app (see CLAUDE.md). Until that endpoint exists, the scan
 * screen falls back to pasted receipt text, which goes through the same parser.
 */
const OCR_ENDPOINT: string | undefined = process.env.EXPO_PUBLIC_OCR_ENDPOINT;

export const isOcrConfigured = () => Boolean(OCR_ENDPOINT);

export async function recognizeReceipt(imageBase64: string): Promise<string> {
  if (!OCR_ENDPOINT) throw new Error('OCR endpoint not configured');
  const res = await fetch(OCR_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageBase64 }),
  });
  if (!res.ok) throw new Error(`OCR failed: ${res.status}`);
  const { text } = (await res.json()) as { text: string };
  return text;
}
