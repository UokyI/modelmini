import {Platform} from 'react-native';
import {Modality} from '@/types';

export type PlatformId = 'android' | 'ios' | 'windows' | 'macos' | 'web';

export interface PlatformCapabilities {
  id: PlatformId;
  /** Local GGUF inference is available. */
  localInference: boolean;
  /** Vision/audio input via an mmproj projector. */
  localMultimodalInput: boolean;
  /** A real Linux shell can be driven (Termux on Android, native shell on desktop). */
  shell: boolean;
  /** Media generation is always remote for now — HTTP works everywhere. */
  remoteMediaGeneration: boolean;
  /** Modalities the app can handle on this platform, before user config. */
  modalities: Modality[];
}

const BASE: Modality[] = ['text-in', 'text-out'];

/**
 * Single source of truth for "what can this build actually do".
 * The desktop targets flip these on as their native bindings land, and the UI
 * reads from here instead of sprinkling `Platform.OS` checks everywhere.
 */
export function platformCapabilities(): PlatformCapabilities {
  const os = Platform.OS as PlatformId;
  switch (os) {
    case 'android':
      return {
        id: 'android',
        localInference: true,
        localMultimodalInput: true,
        shell: true,
        remoteMediaGeneration: true,
        modalities: [...BASE, 'image-in', 'audio-in', 'image-out', 'video-out'],
      };
    case 'windows':
    case 'macos':
      // node-llama-cpp / whisper.cpp desktop bindings plug in here.
      return {
        id: os,
        localInference: true,
        localMultimodalInput: true,
        shell: true,
        remoteMediaGeneration: true,
        modalities: [...BASE, 'image-in', 'audio-in', 'image-out', 'video-out'],
      };
    default:
      return {
        id: os,
        localInference: false,
        localMultimodalInput: false,
        shell: false,
        remoteMediaGeneration: true,
        modalities: [...BASE, 'image-out', 'video-out'],
      };
  }
}

export const CAPS = platformCapabilities();
