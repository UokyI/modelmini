import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {DEFAULT_MEDIA_PROVIDER, MediaKind, MediaProviderConfig} from '@/types';
import {uid} from '@/utils/format';
import {asyncStorage} from './persist';

interface MediaState {
  providers: MediaProviderConfig[];

  addProvider: (patch: Partial<MediaProviderConfig> & {name: string}) => string;
  updateProvider: (id: string, patch: Partial<MediaProviderConfig>) => void;
  removeProvider: (id: string) => void;
  toggleProvider: (id: string) => void;

  /** First enabled provider of the given kind, if any. */
  pick: (kind: MediaKind) => MediaProviderConfig | undefined;
  enabledKinds: () => MediaKind[];
}

export const useMediaStore = create<MediaState>()(
  persist(
    (set, get) => ({
      providers: [],

      addProvider: patch => {
        const id = uid();
        const provider: MediaProviderConfig = {
          ...DEFAULT_MEDIA_PROVIDER,
          ...patch,
          id,
        };
        set(state => ({providers: [...state.providers, provider]}));
        return id;
      },

      updateProvider: (id, patch) =>
        set(state => ({
          providers: state.providers.map(p =>
            p.id === id ? {...p, ...patch} : p,
          ),
        })),

      removeProvider: id =>
        set(state => ({providers: state.providers.filter(p => p.id !== id)})),

      toggleProvider: id =>
        set(state => ({
          providers: state.providers.map(p =>
            p.id === id ? {...p, enabled: !p.enabled} : p,
          ),
        })),

      pick: kind =>
        get().providers.find(p => p.enabled && p.kind === kind && !!p.endpoint),

      enabledKinds: () => {
        const kinds = new Set<MediaKind>();
        get()
          .providers.filter(p => p.enabled && p.endpoint)
          .forEach(p => kinds.add(p.kind));
        return [...kinds];
      },
    }),
    {
      name: 'modelmini.media',
      storage: createJSONStorage(() => asyncStorage),
    },
  ),
);
