import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import DocumentPicker, {types} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {McpServer} from '@/types';
import {listTools, parseMcpConfig} from '@/services/mcp/McpService';
import {asyncStorage} from './persist';

interface McpState {
  servers: McpServer[];
  busy: string | null;

  /** Import an mcp.json; same name overwrites, new names are merged in. */
  importFromFile: () => Promise<{added: number; skipped: string[]}>;
  addServer: (server: McpServer) => void;
  toggle: (name: string) => void;
  remove: (name: string) => void;
  /** Handshake + tools/list, storing the result on the server entry. */
  refresh: (name: string) => Promise<void>;
}

export const useMcpStore = create<McpState>()(
  persist(
    (set, get) => ({
      servers: [],
      busy: null,

      addServer: server =>
        set(state => {
          const byName = new Map(state.servers.map(s => [s.name, s]));
          byName.set(server.name, {...byName.get(server.name), ...server});
          return {servers: [...byName.values()]};
        }),

      importFromFile: async () => {
        const res = await DocumentPicker.pickSingle({
          type: [types.allFiles],
          copyTo: 'cachesDirectory',
        });
        const path = (res.fileCopyUri ?? res.uri).replace('file://', '');
        const raw = await RNFS.readFile(decodeURIComponent(path), 'utf8');
        const {servers, skipped} = parseMcpConfig(raw);

        set(state => {
          const byName = new Map(state.servers.map(s => [s.name, s]));
          for (const s of servers) {
            byName.set(s.name, {...byName.get(s.name), ...s});
          }
          return {
            servers: [...byName.values()].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          };
        });
        return {added: servers.length, skipped};
      },

      toggle: name =>
        set(state => ({
          servers: state.servers.map(s =>
            s.name === name ? {...s, enabled: !s.enabled} : s,
          ),
        })),

      remove: name =>
        set(state => ({servers: state.servers.filter(s => s.name !== name)})),

      refresh: async name => {
        const server = get().servers.find(s => s.name === name);
        if (!server) {
          return;
        }
        set({busy: name});
        const patch = (p: Partial<McpServer>) =>
          set(state => ({
            servers: state.servers.map(s =>
              s.name === name ? {...s, ...p} : s,
            ),
          }));
        try {
          const tools = await listTools(server);
          patch({tools, lastError: undefined, lastCheckedAt: Date.now()});
        } catch (e: any) {
          patch({
            lastError: String(e?.message ?? e),
            lastCheckedAt: Date.now(),
          });
        } finally {
          set({busy: null});
        }
      },
    }),
    {
      name: 'modelmini.mcp',
      storage: createJSONStorage(() => asyncStorage),
      partialize: state => ({servers: state.servers}),
    },
  ),
);
