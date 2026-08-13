import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {
  DEFAULT_SHELL,
  DEFAULT_STT,
  DEFAULT_TTS,
  ShellConfig,
  SttConfig,
  TtsConfig,
} from '@/types';
import {ttsService} from '@/services/tts/TtsService';
import {sttService} from '@/services/stt/SttService';
import {asyncStorage} from './persist';

interface SettingsState {
  tts: TtsConfig;
  stt: SttConfig;
  shell: ShellConfig;
  hydrated: boolean;

  setTts: (patch: Partial<TtsConfig>) => void;
  setStt: (patch: Partial<SttConfig>) => void;
  setShell: (patch: Partial<ShellConfig>) => void;
  applyVoiceServices: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      tts: DEFAULT_TTS,
      stt: DEFAULT_STT,
      shell: DEFAULT_SHELL,
      hydrated: false,

      setTts: patch => {
        set(state => ({tts: {...state.tts, ...patch}}));
        void ttsService.configure(get().tts);
      },

      setStt: patch => {
        set(state => ({stt: {...state.stt, ...patch}}));
        sttService.configure(get().stt);
      },

      setShell: patch =>
        set(state => ({shell: {...DEFAULT_SHELL, ...state.shell, ...patch}})),

      applyVoiceServices: async () => {
        await ttsService.configure(get().tts);
        sttService.configure(get().stt);
      },
    }),
    {
      name: 'modelmini.settings',
      storage: createJSONStorage(() => asyncStorage),
      onRehydrateStorage: () => state => {
        state?.applyVoiceServices();
        useSettingsStore.setState({hydrated: true});
      },
    },
  ),
);
