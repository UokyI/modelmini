import DocumentPicker, {types} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {Skill} from '@/types';
import {SKILLS_DIR, ensureDir, joinPath} from '@/utils/paths';

/**
 * Parses a SKILL.md file: optional YAML-ish frontmatter delimited by `---`
 * providing `name` / `description`, followed by the instruction body.
 * Falls back to the file name when no frontmatter name is present.
 */
export function parseSkillMarkdown(raw: string, fallbackName: string): Skill {
  let name = '';
  let description = '';
  let body = raw;

  const fm = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (fm) {
    body = raw.slice(fm[0].length);
    for (const line of fm[1].split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_-]+)\s*:\s*(.*)$/.exec(line);
      if (!m) {
        continue;
      }
      const key = m[1].toLowerCase();
      const value = m[2].trim().replace(/^["']|["']$/g, '');
      if (key === 'name') {
        name = value;
      } else if (key === 'description') {
        description = value;
      }
    }
  }

  if (!name) {
    // "# Title" on the first non-empty line, else the file name.
    const heading = /^\s*#\s+(.+)$/m.exec(body);
    name = (heading?.[1] ?? fallbackName).trim();
  }
  if (!description) {
    const firstPara = body
      .split(/\r?\n/)
      .map(l => l.trim())
      .find(l => l && !l.startsWith('#'));
    description = (firstPara ?? '').slice(0, 120);
  }

  return {
    name: name.trim(),
    description: description.trim(),
    body: body.trim(),
    sourceName: fallbackName,
    importedAt: Date.now(),
  };
}

/** Strips directory + extension to get a usable fallback skill name. */
function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? path;
  return file.replace(/\.[^.]+$/, '');
}

/**
 * Lets the user pick one or more Markdown files (multi-select covers the
 * "import a folder of skills" case, since Android SAF tree URIs are not
 * readable through react-native-fs).
 */
export async function pickSkillFiles(): Promise<Skill[]> {
  const picked = await DocumentPicker.pick({
    allowMultiSelection: true,
    type: [types.allFiles],
    copyTo: 'cachesDirectory',
  });

  await ensureDir(SKILLS_DIR);
  const skills: Skill[] = [];

  for (const file of picked) {
    const src = (file.fileCopyUri ?? file.uri).replace('file://', '');
    const displayName = file.name ?? baseName(src);
    if (!/\.(md|markdown|txt)$/i.test(displayName)) {
      continue;
    }
    const raw = await RNFS.readFile(decodeURIComponent(src), 'utf8');
    // A folder of skills usually names every file SKILL.md, so prefer the
    // parent directory name as the fallback identity.
    const parent = src.split(/[\\/]/).slice(-2, -1)[0] ?? '';
    const fallback = /^skill$/i.test(baseName(displayName))
      ? parent || baseName(displayName)
      : baseName(displayName);

    const skill = parseSkillMarkdown(raw, fallback);
    // Keep a copy so the body survives cache eviction.
    const dest = joinPath(SKILLS_DIR, `${sanitize(skill.name)}.md`);
    await RNFS.writeFile(dest, raw, 'utf8');
    skills.push(skill);
  }

  return skills;
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_\u4e00-\u9fa5-]+/g, '_').slice(0, 64);
}
