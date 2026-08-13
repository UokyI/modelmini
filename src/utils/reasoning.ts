import {ReasoningConfig} from '@/types';

export interface ParsedReasoning {
  /** Thinking text, or null when there is no thinking block. */
  think: string | null;
  /** false while the thinking block is still streaming (no closing tag yet). */
  thinkComplete: boolean;
  /** The final answer text (answer tags stripped when configured). */
  answer: string;
}

/**
 * Splits accumulated assistant output into an optional "thinking" section and
 * the final answer, based on the user-configured tags. Pure & synchronous so it
 * can run on every render and be reused for TTS.
 */
export function parseReasoning(
  content: string,
  cfg: ReasoningConfig,
): ParsedReasoning {
  if (!cfg.enabled || !cfg.thinkStart) {
    return {think: null, thinkComplete: true, answer: stripAnswer(content, cfg)};
  }

  const startIdx = content.indexOf(cfg.thinkStart);
  if (startIdx < 0) {
    return {think: null, thinkComplete: true, answer: stripAnswer(content, cfg)};
  }

  const afterStart = startIdx + cfg.thinkStart.length;
  const endIdx = cfg.thinkEnd
    ? content.indexOf(cfg.thinkEnd, afterStart)
    : -1;

  if (endIdx < 0) {
    // Closing tag not emitted yet: the whole tail is still-streaming thinking.
    return {think: content.slice(afterStart), thinkComplete: false, answer: ''};
  }

  const think = content.slice(afterStart, endIdx);
  const rest = content.slice(endIdx + cfg.thinkEnd.length);
  return {think, thinkComplete: true, answer: stripAnswer(rest, cfg)};
}

/** Extracts the inner answer text when answer tags are configured. */
function stripAnswer(text: string, cfg: ReasoningConfig): string {
  if (!cfg.answerStart) {
    return text.replace(/^\s+/, '');
  }
  const s = text.indexOf(cfg.answerStart);
  if (s < 0) {
    return text.replace(/^\s+/, '');
  }
  const afterS = s + cfg.answerStart.length;
  const e = cfg.answerEnd ? text.indexOf(cfg.answerEnd, afterS) : -1;
  const inner = e < 0 ? text.slice(afterS) : text.slice(afterS, e);
  return inner.replace(/^\s+/, '');
}
