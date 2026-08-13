import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {
  ChatMessage,
  ChatSession,
  DEFAULT_PARAMS,
  DEFAULT_REASONING,
  GenerationParams,
  LocalModel,
  Attachment,
} from '@/types';
import {llamaService} from '@/services/llama/LlamaService';
import {ttsService} from '@/services/tts/TtsService';
import {parseReasoning} from '@/utils/reasoning';
import {
  buildSkillPrompt,
  extractSkillMentions,
  stripSkillMentions,
} from '@/utils/skillMentions';
import {
  buildMediaPrompt,
  buildShellPrompt,
  formatToolOutput,
  parseToolCall,
} from '@/utils/toolCalls';
import {shellService} from '@/services/shell/ShellService';
import {mediaService} from '@/services/media/MediaService';
import {useSkillsStore} from '@/store/skillsStore';
import {useMcpStore} from '@/store/mcpStore';
import {useMediaStore} from '@/store/mediaStore';
import {withBuiltins} from '@/skills/builtin';
import {uid} from '@/utils/format';
import {asyncStorage} from './persist';
import {useModelStore} from './modelStore';
import {useSettingsStore} from './settingsStore';

interface ChatState {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isGenerating: boolean;
  loadProgress: number | null; // 0..1 while loading a model

  createSession: (modelId?: string) => string;
  deleteSession: (id: string) => void;
  renameSession: (id: string, title: string) => void;
  setActiveSession: (id: string) => void;
  getActiveSession: () => ChatSession | undefined;

  updateSessionParams: (id: string, patch: Partial<GenerationParams>) => void;
  setSessionModel: (id: string, modelId: string) => void;

  send: (text: string, attachments?: Attachment[]) => Promise<void>;
  regenerate: () => Promise<void>;
  stop: () => Promise<void>;

  /** Copy the conversation up to & including a message into a brand new session. */
  duplicateFromMessage: (sessionId: string, messageId: string) => string;
  deleteMessage: (sessionId: string, messageId: string) => void;

  /**
   * Summarizes older messages into a single system "summary" message, keeping
   * only the most recent turns verbatim. Invoked via the built-in @压缩会话 skill.
   */
  compressSession: (sessionId: string, extraInstruction?: string) => Promise<void>;

  /** Runs a command the model requested (used by the confirm button). */
  approveToolCall: (sessionId: string, messageId: string) => Promise<void>;
  /** Declines a command the model requested; the loop stops there. */
  rejectToolCall: (sessionId: string, messageId: string) => void;

  /** @internal streams a completion into the given assistant message. */
  _runCompletion: (
    sessionId: string,
    assistantId: string,
    model: LocalModel,
  ) => Promise<void>;

  /** @internal appends a pending command turn after an assistant reply. */
  _queueToolCall: (
    sessionId: string,
    model: LocalModel,
    call: {kind: 'shell' | 'termux' | 'image' | 'video'; command: string},
  ) => void;

  /** @internal executes a queued command then continues the conversation. */
  _executeToolCall: (sessionId: string, messageId: string) => Promise<void>;
}

/** How many trailing messages stay verbatim when compressing a session. */
const KEEP_RECENT_MESSAGES = 4;

/**
 * Number of command turns since the last real user message — the safety valve
 * that stops a model from looping on `ls` forever.
 */
function toolRoundsSoFar(session: ChatSession): number {
  let rounds = 0;
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const m = session.messages[i];
    if (m.tool) {
      rounds++;
      continue;
    }
    if (m.role === 'user') {
      break;
    }
  }
  return rounds;
}

/** Model driving the in-flight tool loop of a session (never persisted). */
const toolModels = new Map<string, LocalModel>();

/** Describes the tools of enabled remote MCP servers for the system prompt. */
function buildMcpPrompt(): string {
  const lines = useMcpStore
    .getState()
    .servers.filter(s => s.enabled && s.tools?.length)
    .flatMap(s =>
      (s.tools ?? []).map(
        tool =>
          `- ${s.name}.${tool.name}${
            tool.description ? `：${tool.description}` : ''
          }`,
      ),
    );
  if (lines.length === 0) {
    return '';
  }
  return ['可用的外部工具 (MCP)：', ...lines].join('\n');
}

function newSession(modelId?: string): ChatSession {
  const now = Date.now();
  return {
    id: uid(),
    title: '新对话',
    modelId,
    messages: [],
    params: {...DEFAULT_PARAMS},
    createdAt: now,
    updatedAt: now,
  };
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      sessions: [],
      activeSessionId: null,
      isGenerating: false,
      loadProgress: null,

      createSession: modelId => {
        const activeModel =
          modelId ?? useModelStore.getState().activeModelId ?? undefined;
        const s = newSession(activeModel);
        set(state => ({
          sessions: [s, ...state.sessions],
          activeSessionId: s.id,
        }));
        return s.id;
      },

      deleteSession: id =>
        set(state => {
          const sessions = state.sessions.filter(s => s.id !== id);
          return {
            sessions,
            activeSessionId:
              state.activeSessionId === id
                ? sessions[0]?.id ?? null
                : state.activeSessionId,
          };
        }),

      renameSession: (id, title) =>
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id === id ? {...s, title, updatedAt: Date.now()} : s,
          ),
        })),

      setActiveSession: id => set({activeSessionId: id}),

      getActiveSession: () =>
        get().sessions.find(s => s.id === get().activeSessionId),

      updateSessionParams: (id, patch) =>
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id === id
              ? {...s, params: {...s.params, ...patch}, updatedAt: Date.now()}
              : s,
          ),
        })),

      setSessionModel: (id, modelId) =>
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id === id ? {...s, modelId, updatedAt: Date.now()} : s,
          ),
        })),

      send: async (text, attachments) => {
        const trimmed = text.trim();
        if ((!trimmed && !attachments?.length) || get().isGenerating) {
          return;
        }
        let sessionId = get().activeSessionId;
        if (!sessionId) {
          sessionId = get().createSession();
        }
        const session = get().sessions.find(s => s.id === sessionId);
        if (!session) {
          return;
        }

        // Built-in action skills (e.g. "@压缩会话") are handled locally instead
        // of being sent to the model.
        const allSkills = withBuiltins(useSkillsStore.getState().skills);
        const action = extractSkillMentions(trimmed, allSkills).find(
          s => s.action,
        );
        if (action?.action === 'compress') {
          await get().compressSession(
            sessionId,
            stripSkillMentions(trimmed, allSkills),
          );
          return;
        }

        const modelId = session.modelId ?? useModelStore.getState().activeModelId;
        const model = useModelStore
          .getState()
          .models.find(m => m.id === modelId);
        if (!model) {
          throw new Error('请先选择一个模型');
        }

        const userMsg: ChatMessage = {
          id: uid(),
          role: 'user',
          content: trimmed,
          createdAt: Date.now(),
          ...(attachments?.length ? {attachments} : {}),
        };
        const assistantMsg: ChatMessage = {
          id: uid(),
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          pending: true,
        };

        set(state => ({
          isGenerating: true,
          sessions: state.sessions.map(s => {
            if (s.id !== sessionId) {
              return s;
            }
            const title =
              s.messages.length === 0
                ? trimmed.slice(0, 24) || '图片对话'
                : s.title;
            return {
              ...s,
              title,
              modelId: model.id,
              messages: [...s.messages, userMsg, assistantMsg],
              updatedAt: Date.now(),
            };
          }),
        }));

        await get()._runCompletion(sessionId, assistantMsg.id, model);
      },

      regenerate: async () => {
        const session = get().getActiveSession();
        if (!session || get().isGenerating) {
          return;
        }
        // drop trailing assistant message then re-run against last user turn
        const msgs = [...session.messages];
        while (msgs.length && msgs[msgs.length - 1].role === 'assistant') {
          msgs.pop();
        }
        if (!msgs.length) {
          return;
        }
        const modelId =
          session.modelId ?? useModelStore.getState().activeModelId;
        const model = useModelStore
          .getState()
          .models.find(m => m.id === modelId);
        if (!model) {
          return;
        }
        const assistantMsg: ChatMessage = {
          id: uid(),
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          pending: true,
        };
        set(state => ({
          isGenerating: true,
          sessions: state.sessions.map(s =>
            s.id === session.id
              ? {...s, messages: [...msgs, assistantMsg]}
              : s,
          ),
        }));
        await get()._runCompletion(session.id, assistantMsg.id, model);
      },

      stop: async () => {
        await llamaService.stop();
        set(state => ({
          isGenerating: false,
          sessions: state.sessions.map(s => ({
            ...s,
            messages: s.messages.map(m =>
              m.pending ? {...m, pending: false} : m,
            ),
          })),
        }));
      },

      duplicateFromMessage: (sessionId, messageId) => {
        const src = get().sessions.find(s => s.id === sessionId);
        if (!src) {
          return sessionId;
        }
        const idx = src.messages.findIndex(m => m.id === messageId);
        if (idx < 0) {
          return sessionId;
        }
        const now = Date.now();
        const copy: ChatSession = {
          ...src,
          id: uid(),
          title: `${src.title} (副本)`,
          params: {...src.params},
          messages: src.messages
            .slice(0, idx + 1)
            .map(m => ({...m, id: uid(), pending: false})),
          createdAt: now,
          updatedAt: now,
        };
        set(state => ({
          sessions: [copy, ...state.sessions],
          activeSessionId: copy.id,
        }));
        return copy.id;
      },

      deleteMessage: (sessionId, messageId) =>
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id === sessionId
              ? {
                  ...s,
                  messages: s.messages.filter(m => m.id !== messageId),
                  updatedAt: Date.now(),
                }
              : s,
          ),
        })),

      compressSession: async (sessionId, extraInstruction) => {
        if (get().isGenerating) {
          return;
        }
        const session = get().sessions.find(s => s.id === sessionId);
        if (!session) {
          return;
        }
        const older = session.messages.slice(0, -KEEP_RECENT_MESSAGES);
        const recent = session.messages.slice(-KEEP_RECENT_MESSAGES);
        if (older.length < 2) {
          throw new Error('当前会话消息较少，暂不需要压缩');
        }

        const modelId = session.modelId ?? useModelStore.getState().activeModelId;
        const model = useModelStore
          .getState()
          .models.find(m => m.id === modelId);
        if (!model) {
          throw new Error('请先选择一个模型');
        }

        const transcript = older
          .map(m => {
            const who =
              m.role === 'user' ? '用户' : m.role === 'system' ? '摘要' : '助手';
            const text = parseReasoning(
              m.content,
              session.params.reasoning ?? DEFAULT_REASONING,
            ).answer;
            return `${who}：${text || m.content}`;
          })
          .join('\n');

        const summaryMsg: ChatMessage = {
          id: uid(),
          role: 'system',
          content: '',
          createdAt: Date.now(),
          pending: true,
        };

        // Swap the old messages for the (streaming) summary right away.
        set(state => ({
          isGenerating: true,
          sessions: state.sessions.map(s =>
            s.id === sessionId
              ? {...s, messages: [summaryMsg, ...recent], updatedAt: Date.now()}
              : s,
          ),
        }));

        const patch = (p: Partial<ChatMessage>) =>
          set(state => ({
            sessions: state.sessions.map(s =>
              s.id !== sessionId
                ? s
                : {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === summaryMsg.id ? {...m, ...p} : m,
                    ),
                  },
            ),
          }));

        try {
          set({loadProgress: 0});
          await llamaService.ensureLoaded(model, session.params, pct =>
            set({loadProgress: pct}),
          );
          set({loadProgress: null});

          const prompt: ChatMessage[] = [
            {
              id: 'sys',
              role: 'system',
              content:
                '你是对话摘要助手。请把下面的对话压缩成简洁的中文要点摘要，' +
                '保留用户目标、关键事实、已达成的结论和待办事项，省略寒暄与重复内容。' +
                '直接输出摘要正文，不要加入解释或标签。' +
                (extraInstruction ? `\n额外要求：${extraInstruction}` : ''),
              createdAt: 0,
            },
            {
              id: 'usr',
              role: 'user',
              content: transcript,
              createdAt: 0,
            },
          ];

          let acc = '';
          await llamaService.complete(
            prompt,
            {
              ...session.params,
              maxTokens: Math.min(session.params.maxTokens || 512, 512),
              // The summary must not be wrapped in reasoning tags.
              reasoning: {...DEFAULT_REASONING, enabled: false},
            },
            {
              onToken: token => {
                acc += token;
                patch({content: `【历史摘要】\n${acc}`, pending: true});
              },
              onDone: result => {
                const text = (result.text || acc).trim();
                patch({content: `【历史摘要】\n${text}`, pending: false});
                set({isGenerating: false});
              },
              onError: err => {
                patch({
                  content: `【历史摘要】压缩失败：${err.message}`,
                  pending: false,
                });
                set({isGenerating: false, loadProgress: null});
              },
            },
          );
        } catch (e: any) {
          patch({
            content: `【历史摘要】压缩失败：${e?.message ?? String(e)}`,
            pending: false,
          });
          set({isGenerating: false, loadProgress: null});
        }
      },

      approveToolCall: async (sessionId, messageId) => {
        await get()._executeToolCall(sessionId, messageId);
      },

      rejectToolCall: (sessionId, messageId) =>
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id !== sessionId
              ? s
              : {
                  ...s,
                  messages: s.messages.map(m =>
                    m.id === messageId && m.tool
                      ? {
                          ...m,
                          content: '用户拒绝执行该命令。',
                          tool: {...m.tool, status: 'rejected' as const},
                        }
                      : m,
                  ),
                  updatedAt: Date.now(),
                },
          ),
        })),

      // ----- internal -----------------------------------------------------
      _queueToolCall: (sessionId, model, call) => {
        const cfg = useSettingsStore.getState().shell;
        const isMedia = call.kind === 'image' || call.kind === 'video';
        // Generation is remote and non-destructive, so it does not need the
        // same explicit confirmation that shell commands do.
        const autoRun = isMedia || cfg.autoRun;
        const toolMsg: ChatMessage = {
          id: uid(),
          // Modelled as a user turn so the chat template keeps alternating.
          role: 'user',
          content: '',
          createdAt: Date.now(),
          tool: {
            kind: call.kind,
            command: call.command,
            status: autoRun ? 'running' : 'awaiting',
            ...(isMedia
              ? {
                  providerId: useMediaStore
                    .getState()
                    .pick(call.kind as 'image' | 'video')?.id,
                }
              : {}),
          },
        };
        set(state => ({
          sessions: state.sessions.map(s =>
            s.id === sessionId
              ? {...s, messages: [...s.messages, toolMsg], updatedAt: Date.now()}
              : s,
          ),
        }));
        toolModels.set(sessionId, model);
        if (autoRun) {
          void get()._executeToolCall(sessionId, toolMsg.id);
        }
      },

      _executeToolCall: async (sessionId, messageId) => {
        const session = get().sessions.find(s => s.id === sessionId);
        const msg = session?.messages.find(m => m.id === messageId);
        if (!session || !msg?.tool || msg.tool.status === 'done') {
          return;
        }
        const cfg = useSettingsStore.getState().shell;
        const {kind, command} = msg.tool;

        const patch = (p: Partial<ChatMessage>) =>
          set(state => ({
            sessions: state.sessions.map(s =>
              s.id !== sessionId
                ? s
                : {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === messageId ? {...m, ...p} : m,
                    ),
                    updatedAt: Date.now(),
                  },
            ),
          }));

        patch({tool: {...msg.tool, status: 'running'}});

        let feedback: string;
        let failed = false;
        let exitCode: number | undefined;
        let produced: Attachment[] | undefined;

        if (kind === 'image' || kind === 'video') {
          const provider = useMediaStore.getState().pick(kind);
          if (!provider) {
            feedback = `没有可用的${kind === 'image' ? '图片' : '视频'}生成服务，请先在「设置 → 图片/视频生成」中配置。`;
            failed = true;
          } else {
            try {
              const res = await mediaService.generate(
                provider,
                command,
                status => patch({content: status}),
              );
              produced = [
                {
                  id: uid(),
                  type: kind === 'image' ? 'image' : 'video',
                  uri: res.path,
                  mime: res.mime,
                  prompt: command,
                  sizeBytes: res.sizeBytes,
                },
              ];
              feedback = `已通过「${provider.name}」生成${
                kind === 'image' ? '图片' : '视频'
              }，结果已插入对话。`;
            } catch (e: any) {
              feedback = `生成失败：${e?.message ?? String(e)}`;
              failed = true;
            }
          }
        } else {
          try {
            const res = await shellService.run(kind, command, {
              workdir: kind === 'termux' ? cfg.workdir : undefined,
              timeoutSec: cfg.timeoutSec,
            });
            exitCode = res.exitCode;
            feedback = formatToolOutput(res.exitCode, res.stdout, res.stderr);
            failed = res.exitCode !== 0;
          } catch (e: any) {
            feedback = `命令执行失败：${e?.message ?? String(e)}`;
            failed = true;
          }
        }

        patch({
          content: feedback,
          ...(produced ? {attachments: produced} : {}),
          tool: {
            ...msg.tool,
            status: failed ? 'error' : 'done',
            exitCode,
          },
        });

        // Feed the real output back so the model can decide the next step.
        const model =
          toolModels.get(sessionId) ??
          useModelStore
            .getState()
            .models.find(
              m =>
                m.id ===
                (get().sessions.find(s => s.id === sessionId)?.modelId ??
                  useModelStore.getState().activeModelId),
            );
        if (!model || get().isGenerating) {
          return;
        }
        const assistantMsg: ChatMessage = {
          id: uid(),
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          pending: true,
        };
        set(state => ({
          isGenerating: true,
          sessions: state.sessions.map(s =>
            s.id === sessionId
              ? {...s, messages: [...s.messages, assistantMsg]}
              : s,
          ),
        }));
        await get()._runCompletion(sessionId, assistantMsg.id, model);
      },

      _runCompletion: async (
        sessionId: string,
        assistantId: string,
        model: LocalModel,
      ) => {
        const session = get().sessions.find(s => s.id === sessionId);
        if (!session) {
          return;
        }
        const params = session.params;

        const patchAssistant = (patch: Partial<ChatMessage>) =>
          set(state => ({
            sessions: state.sessions.map(s =>
              s.id !== sessionId
                ? s
                : {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === assistantId ? {...m, ...patch} : m,
                    ),
                  },
            ),
          }));

        try {
          set({loadProgress: 0});
          await llamaService.ensureLoaded(model, params, pct =>
            set({loadProgress: pct}),
          );
          set({loadProgress: null});

          // Build the message list (system prompt + history up to assistant).
          const history = session.messages.filter(
            m => m.id !== assistantId && m.role !== 'system',
          );

          // Skills invoked with "@name" in the latest user message.
          const lastUser = [...history]
            .reverse()
            .find(m => m.role === 'user' && !m.tool);
          const invoked = lastUser
            ? extractSkillMentions(
                lastUser.content,
                useSkillsStore.getState().skills,
              )
            : [];
          // Compression summaries live as system messages; fold them into the
          // system prompt so the chat template stays user/assistant alternating.
          const summaries = session.messages
            .filter(m => m.role === 'system' && m.content.trim())
            .map(m => m.content)
            .join('\n\n');
          const mediaKinds = useMediaStore.getState().enabledKinds();
          const systemText = [
            params.systemPrompt,
            summaries,
            buildSkillPrompt(invoked),
            buildMcpPrompt(),
            buildShellPrompt(useSettingsStore.getState().shell),
            buildMediaPrompt(mediaKinds, llamaService.supportsVision),
          ]
            .filter(Boolean)
            .join('\n\n');

          const withSystem: ChatMessage[] = systemText
            ? [
                {
                  id: 'sys',
                  role: 'system',
                  content: systemText,
                  createdAt: 0,
                },
                ...history,
              ]
            : history;

          let acc = '';
          await llamaService.complete(withSystem, params, {
            onToken: token => {
              acc += token;
              patchAssistant({content: acc, pending: true});
            },
            onDone: result => {
              const finalText = result.text || acc;
              patchAssistant({
                content: finalText,
                pending: false,
                tokensPerSecond: result.tokensPerSecond,
                tokenCount: result.tokenCount,
              });
              set({isGenerating: false});

              // The model may have asked to run a command. Queue it (and let
              // the loop continue) instead of speaking the raw code block.
              const shellCfg = useSettingsStore.getState().shell;
              const call = parseToolCall(finalText, shellCfg, mediaKinds);
              const current = get().sessions.find(s => s.id === sessionId);
              if (
                call &&
                current &&
                toolRoundsSoFar(current) < shellCfg.maxRounds
              ) {
                get()._queueToolCall(sessionId, model, call);
                return;
              }

              const tts = useSettingsStore.getState().tts;
              if (tts.enabled && tts.autoPlay && finalText) {
                const spoken = parseReasoning(
                  finalText,
                  params.reasoning ?? DEFAULT_REASONING,
                ).answer;
                if (spoken) {
                  void ttsService.speak(spoken).catch(() => {
                    // auto-play failures are surfaced in voice settings instead
                  });
                }
              }
            },
            onError: err => {
              patchAssistant({
                content: acc || `⚠️ ${err.message}`,
                pending: false,
              });
              set({isGenerating: false, loadProgress: null});
            },
          });
        } catch (e) {
          patchAssistant({
            content: `⚠️ ${
              e instanceof Error ? e.message : String(e)
            }`,
            pending: false,
          });
          set({isGenerating: false, loadProgress: null});
        }
      },
    }),
    {
      name: 'modelmini.chats',
      storage: createJSONStorage(() => asyncStorage),
      partialize: state => ({
        sessions: state.sessions,
        activeSessionId: state.activeSessionId,
      }),
    },
  ),
);
