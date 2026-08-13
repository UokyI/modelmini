import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {Skill} from '@/types';
import {pickSkillFiles} from '@/services/skills/SkillsService';
import {asyncStorage} from './persist';

interface SkillsState {
  skills: Skill[];
  importing: boolean;

  /** Import from local files; same name overwrites, new names are merged in. */
  importFromFiles: () => Promise<number>;
  merge: (incoming: Skill[]) => void;
  remove: (name: string) => void;
  clear: () => void;
  findByName: (name: string) => Skill | undefined;
}

export const useSkillsStore = create<SkillsState>()(
  persist(
    (set, get) => ({
      skills: [],
      importing: false,

      merge: incoming =>
        set(state => {
          const byName = new Map(state.skills.map(s => [s.name, s]));
          for (const s of incoming) {
            if (!s.name) {
              continue;
            }
            byName.set(s.name, s); // same name => overwrite
          }
          return {
            skills: [...byName.values()].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          };
        }),

      importFromFiles: async () => {
        set({importing: true});
        try {
          const incoming = await pickSkillFiles();
          get().merge(incoming);
          return incoming.length;
        } finally {
          set({importing: false});
        }
      },

      remove: name =>
        set(state => ({skills: state.skills.filter(s => s.name !== name)})),

      clear: () => set({skills: []}),

      findByName: name => get().skills.find(s => s.name === name),
    }),
    {
      name: 'modelmini.skills',
      storage: createJSONStorage(() => asyncStorage),
      partialize: state => ({skills: state.skills}),
    },
  ),
);
