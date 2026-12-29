/**
 * Sharing on the web: the Web Share API where the browser has one
 * (phones), else the clipboard for invites and a download for images.
 */
export type ShareResult = 'shared' | 'copied' | 'saved';

/** The user closing the share sheet is not a failure. */
const isCancel = (e: unknown) => e instanceof Error && e.name === 'AbortError';

export async function shareText(message: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'shared';
    }
  }
  await navigator.clipboard.writeText(message);
  return 'copied';
}

/** `uri` is the PNG data URI react-native-view-shot returns on web. */
export async function shareImage(uri: string, title: string): Promise<ShareResult> {
  const blob = await (await fetch(uri)).blob();
  const file = new File([blob], 'coup-result.png', { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
