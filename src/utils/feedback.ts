export type FeedbackTone = 'success' | 'error' | 'info';

export interface FeedbackDetail {
  tone: FeedbackTone;
  text: string;
}

export const FEEDBACK_EVENT = 'tsinat:feedback';

/** Show a short, friendly Amharic confirmation anywhere in the app. */
export function notify(tone: FeedbackTone, text: string): void {
  if (typeof window === 'undefined' || !text.trim()) return;
  window.dispatchEvent(
    new CustomEvent<FeedbackDetail>(FEEDBACK_EVENT, {
      detail: { tone, text: text.trim() },
    })
  );
}

export const notifySuccess = (text: string) => notify('success', text);
export const notifyError = (text: string) => notify('error', text);
export const notifyInfo = (text: string) => notify('info', text);
