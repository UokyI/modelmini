import {Skill} from '@/types';

/** Name of the built-in session compression skill (invoked as "@压缩会话"). */
export const SKILL_COMPRESS = '压缩会话';

/**
 * Skills shipped with the app. They behave like imported skills in the "@"
 * picker but are handled by a local action instead of being injected into the
 * prompt.
 */
export const BUILTIN_SKILLS: Skill[] = [
  {
    name: SKILL_COMPRESS,
    description:
      '把当前会话较早的消息压缩成一条摘要，保留最近几轮对话，降低上下文占用',
    body: '',
    builtin: true,
    action: 'compress',
    importedAt: 0,
  },
];

const BUILTIN_NAMES = new Set(BUILTIN_SKILLS.map(s => s.name));

/** Built-ins first; imported skills with a clashing name are shadowed. */
export function withBuiltins(imported: Skill[]): Skill[] {
  return [...BUILTIN_SKILLS, ...imported.filter(s => !BUILTIN_NAMES.has(s.name))];
}
