/**
 * Sharing — the OS share sheet. The web build resolves `share.web.ts`,
 * which falls back to the clipboard or a download where the browser has
 * no share sheet.
 */
import { Share } from 'react-native';
import * as Sharing from 'expo-sharing';

export type ShareResult = 'shared' | 'copied' | 'saved';

/** Share a text invite (room code and link). */
export async function shareText(message: string): Promise<ShareResult> {
  await Share.share({ message });
  return 'shared';
}

/** Share a captured PNG (a file uri from react-native-view-shot). */
export async function shareImage(uri: string, title: string): Promise<ShareResult> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: title });
  }
  return 'shared';
}
