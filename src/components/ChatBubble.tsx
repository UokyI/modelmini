import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {Attachment, ChatMessage, DEFAULT_REASONING, ReasoningConfig} from '@/types';
import {useTheme} from '@/theme';
import {formatTime} from '@/utils/format';
import {parseReasoning} from '@/utils/reasoning';
import {useChatStore} from '@/store/chatStore';

const MONO = Platform.OS === 'android' ? 'monospace' : 'Menlo';
const OUTPUT_PREVIEW = 600;

/** Thumbnails for attached or generated media. */
function AttachmentStrip({items}: {items: Attachment[]}) {
  const t = useTheme();
  if (items.length === 0) {
    return null;
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: t.spacing(2),
        marginTop: t.spacing(2),
      }}>
      {items.map(a =>
        a.type === 'image' ? (
          <Image
            key={a.id}
            source={{uri: 'file://' + a.uri}}
            resizeMode="cover"
            style={{
              width: 168,
              height: 168,
              borderRadius: t.radius.md,
              backgroundColor: t.colors.surfaceAlt,
            }}
          />
        ) : (
          <TouchableOpacity
            key={a.id}
            onPress={() =>
              Linking.openURL('file://' + a.uri).catch(() =>
                Alert.alert('无法打开', '未找到可播放该文件的应用。'),
              )
            }
            style={{
              paddingVertical: t.spacing(3),
              paddingHorizontal: t.spacing(4),
              borderRadius: t.radius.md,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: t.colors.border,
              backgroundColor: t.colors.surfaceAlt,
            }}>
            <Text style={{color: t.colors.text, fontSize: 13}}>
              {a.type === 'video' ? '▶ 视频' : '♪ 音频'}
            </Text>
            <Text
              numberOfLines={1}
              style={{color: t.colors.textMuted, fontSize: 11, marginTop: 2}}>
              {a.uri.split('/').pop()}
            </Text>
          </TouchableOpacity>
        ),
      )}
    </View>
  );
}

/** Terminal-style card for a command the model asked to run. */
function ToolCard({
  message,
  onLongPress,
}: {
  message: ChatMessage;
  onLongPress: (m: ChatMessage) => void;
}) {
  const t = useTheme();
  const tool = message.tool!;
  const sessionId = useChatStore(s => s.activeSessionId);
  const approve = useChatStore(s => s.approveToolCall);
  const reject = useChatStore(s => s.rejectToolCall);
  const [expanded, setExpanded] = useState(false);

  const label =
    tool.kind === 'termux'
      ? 'Termux'
      : tool.kind === 'shell'
      ? 'App Shell'
      : tool.kind === 'image'
      ? '图片生成'
      : '视频生成';
  const isMedia = tool.kind === 'image' || tool.kind === 'video';
  const statusText =
    tool.status === 'awaiting'
      ? '等待确认'
      : tool.status === 'running'
      ? (isMedia ? '生成中' : '执行中')
      : tool.status === 'rejected'
      ? '已拒绝'
      : tool.status === 'error'
      ? `失败${tool.exitCode !== undefined ? ` · 退出码 ${tool.exitCode}` : ''}`
      : isMedia
      ? '完成'
      : `完成 · 退出码 ${tool.exitCode ?? 0}`;
  const statusColor =
    tool.status === 'error' || tool.status === 'rejected'
      ? t.colors.danger
      : t.colors.textMuted;

  const long = message.content.length > OUTPUT_PREVIEW;
  const shown =
    long && !expanded
      ? `${message.content.slice(0, OUTPUT_PREVIEW)}…`
      : message.content;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onLongPress={() => onLongPress(message)}
      style={{
        marginHorizontal: t.spacing(4),
        marginVertical: t.spacing(2),
        padding: t.spacing(3),
        borderRadius: t.radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.colors.border,
        backgroundColor: t.colors.surfaceAlt,
      }}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <Text style={{color: t.colors.primary, fontSize: 11, fontWeight: '700'}}>
          {`⌘ ${label}`}
        </Text>
        <Text style={{color: statusColor, fontSize: 11}}>{statusText}</Text>
        {tool.status === 'running' ? (
          <ActivityIndicator size="small" color={t.colors.textMuted} />
        ) : null}
      </View>

      <Text
        selectable
        style={{
          color: t.colors.text,
          fontFamily: MONO,
          fontSize: 12,
          lineHeight: 18,
          marginTop: t.spacing(2),
        }}>
        {isMedia ? tool.command : `$ ${tool.command}`}
      </Text>

      <AttachmentStrip items={message.attachments ?? []} />

      {tool.status === 'awaiting' ? (
        <View style={{flexDirection: 'row', gap: t.spacing(3), marginTop: t.spacing(3)}}>
          <TouchableOpacity
            onPress={() => sessionId && void approve(sessionId, message.id)}
            style={{
              backgroundColor: t.colors.primary,
              borderRadius: t.radius.sm,
              paddingVertical: 6,
              paddingHorizontal: t.spacing(4),
            }}>
            <Text style={{color: t.colors.onPrimary, fontSize: 13, fontWeight: '600'}}>
              执行
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => sessionId && reject(sessionId, message.id)}
            style={{
              borderRadius: t.radius.sm,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: t.colors.border,
              paddingVertical: 6,
              paddingHorizontal: t.spacing(4),
            }}>
            <Text style={{color: t.colors.text, fontSize: 13}}>拒绝</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {message.content ? (
        <View
          style={{
            marginTop: t.spacing(2),
            paddingTop: t.spacing(2),
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: t.colors.border,
          }}>
          <Text
            selectable
            style={{
              color: t.colors.textMuted,
              fontFamily: MONO,
              fontSize: 11,
              lineHeight: 16,
            }}>
            {shown}
          </Text>
          {long ? (
            <TouchableOpacity onPress={() => setExpanded(e => !e)}>
              <Text
                style={{
                  color: t.colors.primary,
                  fontSize: 12,
                  marginTop: t.spacing(1),
                }}>
                {expanded ? '收起' : '展开全部'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

/** Collapsible "thinking" section rendered above the answer. */
function ThinkBlock({
  text,
  streaming,
  pending,
  defaultExpanded,
}: {
  text: string;
  streaming: boolean;
  pending: boolean;
  defaultExpanded: boolean;
}) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const showSpinner = !expanded && streaming && pending;

  return (
    <View style={{marginBottom: text ? t.spacing(2) : 0}}>
      <TouchableOpacity
        onPress={() => setExpanded(e => !e)}
        activeOpacity={0.7}
        style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <Text style={{color: t.colors.textMuted, fontSize: 12}}>
          {expanded ? '▾' : '▸'} 思考
        </Text>
        {showSpinner ? (
          <ActivityIndicator size="small" color={t.colors.textMuted} />
        ) : null}
      </TouchableOpacity>
      {expanded ? (
        <View
          style={{
            marginTop: 4,
            paddingLeft: t.spacing(2),
            borderLeftWidth: 2,
            borderLeftColor: t.colors.border,
          }}>
          <Text
            style={{
              color: t.colors.textMuted,
              fontSize: 13,
              lineHeight: 19,
              fontStyle: 'italic',
            }}>
            {text}
            {streaming && pending ? ' ▌' : ''}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function ChatBubble({
  message,
  reasoning,
  onLongPress,
}: {
  message: ChatMessage;
  reasoning?: ReasoningConfig;
  onLongPress: (m: ChatMessage) => void;
}) {
  const t = useTheme();
  const isUser = message.role === 'user';
  const cfg: ReasoningConfig = {...DEFAULT_REASONING, ...(reasoning ?? {})};

  if (message.tool) {
    return <ToolCard message={message} onLongPress={onLongPress} />;
  }

  if (message.role === 'system') {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onLongPress={() => onLongPress(message)}
        style={{
          marginHorizontal: t.spacing(6),
          marginVertical: t.spacing(2),
          padding: t.spacing(3),
          borderRadius: t.radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.colors.border,
          backgroundColor: t.colors.surfaceAlt,
        }}>
        <View
          style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
          <Text style={{color: t.colors.textMuted, fontSize: 11}}>
            会话摘要
          </Text>
          {message.pending ? (
            <ActivityIndicator size="small" color={t.colors.textMuted} />
          ) : null}
        </View>
        <Text
          style={{
            color: t.colors.textMuted,
            fontSize: 13,
            lineHeight: 19,
            marginTop: 4,
          }}>
          {message.content || '正在压缩…'}
        </Text>
      </TouchableOpacity>
    );
  }

  const parsed =
    isUser || !cfg.enabled
      ? {
          think: null as string | null,
          thinkComplete: true,
          answer: message.content,
        }
      : parseReasoning(message.content, cfg);

  const answerPending = message.pending && parsed.thinkComplete;

  return (
    <View
      style={{
        paddingHorizontal: t.spacing(4),
        marginVertical: t.spacing(1.5),
        alignItems: isUser ? 'flex-end' : 'flex-start',
      }}>
      <TouchableOpacity
        activeOpacity={0.85}
        onLongPress={() => onLongPress(message)}
        style={{
          maxWidth: '86%',
          backgroundColor: isUser
            ? t.colors.userBubble
            : t.colors.assistantBubble,
          borderRadius: t.radius.lg,
          borderTopRightRadius: isUser ? t.radius.sm : t.radius.lg,
          borderTopLeftRadius: isUser ? t.radius.lg : t.radius.sm,
          borderWidth: isUser ? 0 : StyleSheet.hairlineWidth,
          borderColor: t.colors.border,
          paddingVertical: t.spacing(2.5),
          paddingHorizontal: t.spacing(3.5),
        }}>
        {parsed.think !== null ? (
          <ThinkBlock
            text={parsed.think}
            streaming={!parsed.thinkComplete}
            pending={!!message.pending}
            defaultExpanded={cfg.defaultExpanded}
          />
        ) : null}
        {parsed.answer || parsed.think === null ? (
          <Text
            style={{
              color: isUser ? t.colors.onPrimary : t.colors.text,
              fontSize: 15,
              lineHeight: 21,
            }}>
            {parsed.answer}
            {answerPending ? ' ▌' : ''}
          </Text>
        ) : null}
        <AttachmentStrip items={message.attachments ?? []} />
      </TouchableOpacity>
      <View
        style={{
          flexDirection: 'row',
          gap: t.spacing(2),
          marginTop: 2,
          paddingHorizontal: t.spacing(1),
        }}>
        <Text style={{color: t.colors.textMuted, fontSize: 10}}>
          {formatTime(message.createdAt)}
        </Text>
        {message.tokensPerSecond ? (
          <Text style={{color: t.colors.textMuted, fontSize: 10}}>
            {message.tokensPerSecond.toFixed(1)} tok/s
          </Text>
        ) : null}
      </View>
    </View>
  );
}
