import {nanoid} from 'nanoid/non-secure';

export const uid = (): string => nanoid(12);

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatCount(n?: number): string {
  if (n == null) {
    return '-';
  }
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1)}M`;
  }
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1)}K`;
  }
  return String(n);
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Try to extract a quantization tag (e.g. Q4_K_M) from a GGUF filename. */
export function detectQuant(filename: string): string | undefined {
  const m = filename.match(/(IQ|Q)\d[_A-Z0-9]*|F16|F32|BF16/i);
  return m ? m[0].toUpperCase() : undefined;
}

export function isGguf(filename: string): boolean {
  return /\.gguf$/i.test(filename);
}
