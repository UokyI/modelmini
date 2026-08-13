import RNFS from 'react-native-fs';
import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {
  DownloadTask,
  LocalModel,
  RegistryConfig,
  RegistryModelFile,
} from '@/types';
import {downloadService} from '@/services/download/DownloadService';
import {DEFAULT_REGISTRIES} from '@/services/registry';
import {basename, MODELS_DIR} from '@/utils/paths';
import {detectQuant, isGguf, uid} from '@/utils/format';
import {asyncStorage} from './persist';

interface ModelState {
  models: LocalModel[];
  registries: RegistryConfig[];
  downloads: Record<string, DownloadTask>;
  activeModelId: string | null;

  // model library
  importLocalFile: (path: string, name?: string) => Promise<LocalModel>;
  addModel: (model: LocalModel) => void;
  removeModel: (id: string) => Promise<void>;
  setActiveModel: (id: string | null) => void;
  updateModel: (id: string, patch: Partial<LocalModel>) => void;
  refreshModelsFromDisk: () => Promise<void>;

  // registries
  upsertRegistry: (registry: RegistryConfig) => void;
  removeRegistry: (id: string) => void;
  toggleRegistry: (id: string, enabled: boolean) => void;

  // downloads
  startDownload: (
    registryId: string,
    repoId: string,
    file: RegistryModelFile,
  ) => Promise<void>;
  cancelDownload: (taskId: string) => void;
  /** Drops a finished/failed task from the list. */
  clearDownload: (taskId: string) => void;
}

export const useModelStore = create<ModelState>()(
  persist(
    (set, get) => ({
      models: [],
      registries: DEFAULT_REGISTRIES,
      downloads: {},
      activeModelId: null,

      importLocalFile: async (path, name) => {
        const fileName = name ?? basename(path);
        if (!isGguf(fileName)) {
          throw new Error('Only .gguf files are supported');
        }
        const stat = await RNFS.stat(path);
        const model: LocalModel = {
          id: uid(),
          name: fileName.replace(/\.gguf$/i, ''),
          filePath: path,
          format: 'gguf',
          sizeBytes: Number(stat.size) || 0,
          source: 'local',
          addedAt: Date.now(),
          meta: {quantization: detectQuant(fileName)},
        };
        get().addModel(model);
        return model;
      },

      addModel: model =>
        set(state => {
          if (state.models.some(m => m.filePath === model.filePath)) {
            return state;
          }
          return {
            models: [model, ...state.models],
            activeModelId: state.activeModelId ?? model.id,
          };
        }),

      removeModel: async id => {
        const model = get().models.find(m => m.id === id);
        if (model && model.source === 'downloaded') {
          await downloadService.remove(model.filePath);
        }
        set(state => ({
          models: state.models.filter(m => m.id !== id),
          activeModelId:
            state.activeModelId === id ? null : state.activeModelId,
        }));
      },

      setActiveModel: id => set({activeModelId: id}),

      updateModel: (id, patch) =>
        set(state => ({
          models: state.models.map(m => (m.id === id ? {...m, ...patch} : m)),
        })),

      refreshModelsFromDisk: async () => {
        try {
          const exists = await RNFS.exists(MODELS_DIR);
          if (!exists) {
            return;
          }
          const entries = await RNFS.readDir(MODELS_DIR);
          const known = new Set(get().models.map(m => m.filePath));
          const discovered: LocalModel[] = [];
          for (const e of entries) {
            if (e.isFile() && isGguf(e.name) && !known.has(e.path)) {
              discovered.push({
                id: uid(),
                name: e.name.replace(/\.gguf$/i, ''),
                filePath: e.path,
                format: 'gguf',
                sizeBytes: Number(e.size) || 0,
                source: 'downloaded',
                addedAt: Date.now(),
                meta: {quantization: detectQuant(e.name)},
              });
            }
          }
          if (discovered.length) {
            set(state => ({models: [...discovered, ...state.models]}));
          }
        } catch {
          // ignore disk scan errors
        }
      },

      upsertRegistry: registry =>
        set(state => {
          const idx = state.registries.findIndex(r => r.id === registry.id);
          if (idx >= 0) {
            const next = [...state.registries];
            next[idx] = registry;
            return {registries: next};
          }
          return {registries: [...state.registries, registry]};
        }),

      removeRegistry: id =>
        set(state => ({
          registries: state.registries.filter(r => r.id !== id),
        })),

      toggleRegistry: (id, enabled) =>
        set(state => ({
          registries: state.registries.map(r =>
            r.id === id ? {...r, enabled} : r,
          ),
        })),

      startDownload: async (registryId, repoId, file) => {
        const taskId = uid();
        const destPath = downloadService.destFor(repoId, file);
        const registry = get().registries.find(r => r.id === registryId);

        // Already installed: don't re-download the same file.
        if (get().models.some(m => m.filePath === destPath)) {
          throw new Error('该文件已安装，可在“模型”页直接使用');
        }
        if (
          Object.values(get().downloads).some(
            d => d.destPath === destPath && d.status === 'downloading',
          )
        ) {
          throw new Error('该文件正在下载中');
        }

        const task: DownloadTask = {
          id: taskId,
          registryId,
          repoId,
          file,
          destPath,
          status: 'downloading',
          receivedBytes: 0,
          totalBytes: file.sizeBytes,
        };
        set(state => ({downloads: {...state.downloads, [taskId]: task}}));

        try {
          await downloadService.start(
            taskId,
            file,
            destPath,
            p =>
              set(state => {
                const t = state.downloads[taskId];
                if (!t) {
                  return state;
                }
                return {
                  downloads: {
                    ...state.downloads,
                    [taskId]: {
                      ...t,
                      receivedBytes: p.receivedBytes,
                      totalBytes: p.totalBytes,
                    },
                  },
                };
              }),
            registry?.token,
          );

          const stat = await RNFS.stat(destPath);
          const model: LocalModel = {
            id: uid(),
            name: (file.path.split('/').pop() ?? repoId).replace(
              /\.gguf$/i,
              '',
            ),
            filePath: destPath,
            format: 'gguf',
            sizeBytes: Number(stat.size) || file.sizeBytes,
            source: 'downloaded',
            addedAt: Date.now(),
            meta: {
              quantization: file.quant,
              repoId,
              registryId,
            },
          };
          get().addModel(model);

          // First model installed becomes the active one, so chatting works
          // right away without an extra step.
          if (!get().activeModelId) {
            set({activeModelId: model.id});
          }

          set(state => ({
            downloads: {
              ...state.downloads,
              [taskId]: {...state.downloads[taskId], status: 'completed'},
            },
          }));
        } catch (e) {
          set(state => ({
            downloads: {
              ...state.downloads,
              [taskId]: {
                ...state.downloads[taskId],
                status: 'error',
                error: e instanceof Error ? e.message : String(e),
              },
            },
          }));
        }
      },

      cancelDownload: taskId => {
        downloadService.cancel(taskId);
        set(state => {
          const t = state.downloads[taskId];
          if (!t) {
            return state;
          }
          void downloadService.remove(t.destPath);
          return {
            downloads: {
              ...state.downloads,
              [taskId]: {...t, status: 'paused'},
            },
          };
        });
      },

      clearDownload: taskId =>
        set(state => {
          const next = {...state.downloads};
          delete next[taskId];
          return {downloads: next};
        }),
    }),
    {
      name: 'modelmini.models',
      storage: createJSONStorage(() => asyncStorage),
      partialize: state => ({
        models: state.models,
        registries: state.registries,
        activeModelId: state.activeModelId,
      }),
    },
  ),
);
