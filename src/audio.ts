/**
 * Sound-effect players. Native builds use expo-audio directly; the web
 * build resolves `audio.web.ts`, which plays cues through Web Audio.
 */
export { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
export type { AudioPlayer } from 'expo-audio';
