import {MediaKind, ShellConfig, ShellKind} from '@/types';

export type ToolKind = ShellKind | MediaKind;

export interface ParsedToolCall {
  kind: ToolKind;
  command: string;
}

/**
 * The model asks for an action by emitting a fenced block tagged `run-termux`,
 * `run-shell`, `gen-image` or `gen-video`. Deliberately dead simple — small
 * local models are unreliable with JSON function-calling schemas, but they copy
 * fenced blocks well.
 */
const FENCE = /```[ \t]*(run-shell|run-termux|gen-image|gen-video)[ \t]*\r?\n([\s\S]*?)```/i;

const TAG_TO_KIND: Record<string, ToolKind> = {
  'run-shell': 'shell',
  'run-termux': 'termux',
  'gen-image': 'image',
  'gen-video': 'video',
};

export function parseToolCall(
  text: string,
  cfg: ShellConfig,
  mediaKinds: MediaKind[] = [],
): ParsedToolCall | null {
  const match = FENCE.exec(text);
  if (!match) {
    return null;
  }
  const kind = TAG_TO_KIND[match[1].toLowerCase()];
  if (!kind) {
    return null;
  }
  if (kind === 'shell' && !cfg.shellEnabled) {
    return null;
  }
  if (kind === 'termux' && !cfg.termuxEnabled) {
    return null;
  }
  if ((kind === 'image' || kind === 'video') && !mediaKinds.includes(kind)) {
    return null;
  }
  const command = match[2].trim();
  return command ? {kind, command} : null;
}

/** Keeps a long command output inside a sane token budget. */
export function truncateOutput(text: string, limit = 4000): string {
  if (text.length <= limit) {
    return text;
  }
  const head = text.slice(0, Math.floor(limit * 0.6));
  const tail = text.slice(-Math.floor(limit * 0.3));
  return `${head}\n…（省略 ${text.length - head.length - tail.length} 个字符）…\n${tail}`;
}

/** Formats an execution result the way it is fed back to the model. */
export function formatToolOutput(
  exitCode: number,
  stdout: string,
  stderr: string,
): string {
  const parts = [`命令输出（退出码 ${exitCode}）：`];
  const out = stdout.trim();
  const err = stderr.trim();
  if (out) {
    parts.push(truncateOutput(out));
  }
  if (err) {
    parts.push(`[stderr]\n${truncateOutput(err, 1500)}`);
  }
  if (!out && !err) {
    parts.push('(无输出)');
  }
  return parts.join('\n');
}

const TERMUX_GUIDE = [
  '- Termux 命令由 bash 执行，家目录 /data/data/com.termux/files/home，PREFIX 为 /data/data/com.termux/files/usr。',
  '- 包管理用 pkg（等价 apt）：pkg update -y、pkg install -y python nodejs git 等。',
  '- 用户在 Termux 里执行过 termux-setup-storage 后，~/storage/shared 指向手机内部存储（/sdcard），可用它读写外部文件。',
  '- Termux 无法读取本 App 的私有目录，跨应用传文件请走 /sdcard。',
].join('\n');

const SHELL_GUIDE = [
  '- run-shell 在本 App 的 Android 沙箱内执行，没有 root、没有包管理器，受 SELinux 限制。',
  '- 适合 ls、cat、getprop、df、id 这类只读探测，不要用它安装软件。',
].join('\n');

/** System-prompt section describing the command tool to the model. */
export function buildShellPrompt(cfg: ShellConfig): string {
  if (!cfg.shellEnabled && !cfg.termuxEnabled) {
    return '';
  }
  const blocks: string[] = [];
  if (cfg.termuxEnabled) {
    blocks.push('```run-termux\n<要在 Termux(Linux) 中执行的命令>\n```');
  }
  if (cfg.shellEnabled) {
    blocks.push('```run-shell\n<要在 App 沙箱中执行的命令>\n```');
  }

  const rules = [
    '1. 一次只输出一个命令代码块，输出后立即停止，等待系统把真实输出回传给你。',
    '2. 绝对不要自己编造命令的执行结果。没有拿到「命令输出」之前不要下结论。',
    '3. 命令必须是非交互式的：安装要加 -y，不要用 vi、top、ssh、python 交互解释器等会阻塞的程序。',
    '4. 需要多步时一步一步来，根据上一步的真实输出决定下一步。',
    `5. 最多连续执行 ${cfg.maxRounds} 条命令，之后必须给出结论。`,
    '6. 拿到足够信息后，用中文总结回答用户，此时不要再输出命令代码块。',
  ];

  return [
    '【命令执行能力】',
    '你可以通过输出代码块来真实执行命令，系统会执行并把输出回传给你：',
    ...blocks,
    '环境说明：',
    cfg.termuxEnabled ? TERMUX_GUIDE : '',
    cfg.shellEnabled ? SHELL_GUIDE : '',
    '规则：',
    ...rules,
  ]
    .filter(Boolean)
    .join('\n');
}

/** System-prompt section describing image/video generation to the model. */
export function buildMediaPrompt(kinds: MediaKind[], vision: boolean): string {
  if (kinds.length === 0 && !vision) {
    return '';
  }
  const lines: string[] = ['【多模态能力】'];

  if (vision) {
    lines.push(
      '- 用户可以在消息里附带图片，你能直接看到图片内容，请结合图片作答。',
    );
  }
  if (kinds.includes('image')) {
    lines.push(
      '- 需要生成图片时，输出一个代码块，块内只写英文或中文的画面描述提示词：',
      '```gen-image\n<画面描述提示词>\n```',
    );
  }
  if (kinds.includes('video')) {
    lines.push(
      '- 需要生成视频时，输出一个代码块，块内只写镜头与画面描述：',
      '```gen-video\n<镜头与画面描述>\n```',
    );
  }
  if (kinds.length > 0) {
    lines.push(
      '规则：一次只输出一个生成代码块，输出后立即停止等待结果；',
      '不要臆造图片链接或 markdown 图片语法，生成结果会由系统插入对话；',
      '拿到结果后用中文简短说明画面内容即可。',
    );
  }
  return lines.join('\n');
}
