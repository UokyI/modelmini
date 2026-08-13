import RNFS from 'react-native-fs';

/** Directory where downloaded GGUF models are stored. */
export const MODELS_DIR = `${RNFS.DocumentDirectoryPath}/models`;

/** Directory for voice models (Kitten TTS / whisper). */
export const VOICE_DIR = `${RNFS.DocumentDirectoryPath}/voice`;

/** Scratch directory for recorded audio. */
export const AUDIO_DIR = `${RNFS.CachesDirectoryPath}/audio`;

/** Directory where imported SKILL.md files are copied. */
export const SKILLS_DIR = `${RNFS.DocumentDirectoryPath}/skills`;

/** Attached and generated images / videos. */
export const MEDIA_DIR = `${RNFS.DocumentDirectoryPath}/media`;

export async function ensureDir(path: string): Promise<void> {
  const exists = await RNFS.exists(path);
  if (!exists) {
    await RNFS.mkdir(path);
  }
}

export async function ensureAppDirs(): Promise<void> {
  await Promise.all([
    ensureDir(MODELS_DIR),
    ensureDir(VOICE_DIR),
    ensureDir(AUDIO_DIR),
    ensureDir(SKILLS_DIR),
    ensureDir(MEDIA_DIR),
  ]);
}

export function joinPath(dir: string, name: string): string {
  return `${dir.replace(/\/$/, '')}/${name.replace(/^\//, '')}`;
}

export function basename(path: string): string {
  return path.split('/').pop() ?? path;
}
