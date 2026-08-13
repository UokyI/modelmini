import {Skill} from '@/types';

/**
 * Finds the skills explicitly invoked with "@name" in a message.
 * Names are matched longest-first so "@sql-review" is not shadowed by "@sql".
 */
export function extractSkillMentions(text: string, skills: Skill[]): Skill[] {
  const sorted = [...skills].sort((a, b) => b.name.length - a.name.length);
  const found: Skill[] = [];
  for (const skill of sorted) {
    if (text.includes(`@${skill.name}`)) {
      found.push(skill);
    }
  }
  return found;
}

/** Renders invoked skills as an instruction block appended to the system prompt. */
export function buildSkillPrompt(skills: Skill[]): string {
  const usable = skills.filter(s => !s.action && s.body.trim());
  if (usable.length === 0) {
    return '';
  }
  const blocks = usable.map(
    s =>
      `## 技能：${s.name}\n${s.description ? s.description + '\n' : ''}\n${s.body}`,
  );
  return [
    '用户通过 @技能名 调用了以下技能，请严格按照技能说明完成本次回答，不要复述技能内容本身。',
    ...blocks,
  ].join('\n\n');
}

/** Removes the "@name" tokens of the given skills, leaving the user's own text. */
export function stripSkillMentions(text: string, skills: Skill[]): string {
  let out = text;
  for (const skill of [...skills].sort((a, b) => b.name.length - a.name.length)) {
    out = out.split(`@${skill.name}`).join(' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}
