import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import {ChatBubble} from '@/components/ChatBubble';
import {ChatInput} from '@/components/ChatInput';
import {EmptyState} from '@/components/ui';
import {Attachment, ChatMessage} from '@/types';
import {useChatStore} from '@/store/chatStore';
import {useModelStore} from '@/store/modelStore';
import {ttsService} from '@/services/tts/TtsService';
import {useTheme} from '@/theme';
import {TabScreenProps} from '@/navigation/types';

export function ChatScreen({navigation}: TabScreenProps<'Chat'>) {
  const t = useTheme();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [menuMsg, setMenuMsg] = useState<ChatMessage | null>(null);

  const sessions = useChatStore(s => s.sessions);
  const activeSessionId = useChatStore(s => s.activeSessionId);
  const isGenerating = useChatStore(s => s.isGenerating);
  const loadProgress = useChatStore(s => s.loadProgress);
  const send = useChatStore(s => s.send);
  const stop = useChatStore(s => s.stop);
  const createSession = useChatStore(s => s.createSession);
  const duplicateFromMessage = useChatStore(s => s.duplicateFromMessage);
  const deleteMessage = useChatStore(s => s.deleteMessage);

  const models = useModelStore(s => s.models);
  const activeModelId = useModelStore(s => s.activeModelId);

  const session = useMemo(
    () => sessions.find(s => s.id === activeSessionId),
    [sessions, activeSessionId],
  );
  const activeModel = models.find(
    m => m.id === (session?.modelId ?? activeModelId),
  );

  const handleSend = useCallback(
    async (text: string, attachments?: Attachment[]) => {
      if (!activeModel) {
        Alert.alert('未选择模型', '请先在“模型”页面选择或下载一个模型。');
        return;
      }
      try {
        await send(text, attachments);
        setTimeout(
          () => listRef.current?.scrollToEnd({animated: true}),
          50,
        );
      } catch (e) {
        Alert.alert('错误', e instanceof Error ? e.message : String(e));
      }
    },
    [activeModel, send],
  );

  const messages = session?.messages ?? [];

  const closeMenu = () => setMenuMsg(null);

  const menuActions = [
    {
      label: '复制内容',
      onPress: () => {
        if (menuMsg) {
          Clipboard.setString(menuMsg.content);
        }
        closeMenu();
      },
    },
    {
      label: '从此处复制会话（分支）',
      onPress: () => {
        if (menuMsg && session) {
          duplicateFromMessage(session.id, menuMsg.id);
        }
        closeMenu();
      },
    },
    {
      label: '朗读',
      onPress: () => {
        if (menuMsg) {
          void ttsService.speak(menuMsg.content);
        }
        closeMenu();
      },
    },
    {
      label: '停止朗读',
      onPress: () => {
        void ttsService.stop();
        closeMenu();
      },
    },
    {
      label: '删除消息',
      danger: true,
      onPress: () => {
        if (menuMsg && session) {
          deleteMessage(session.id, menuMsg.id);
        }
        closeMenu();
      },
    },
  ];

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2),
          gap: t.spacing(2),
        }}>
        <TouchableOpacity
          onPress={() => navigation.navigate('Sessions')}
          style={{padding: 6}}>
          <Text style={{color: t.colors.text, fontSize: 20}}>{'☰'}</Text>
        </TouchableOpacity>
        <View style={{flex: 1}}>
          <Text
            numberOfLines={1}
            style={{color: t.colors.text, fontSize: 16, fontWeight: '600'}}>
            {session?.title ?? '新对话'}
          </Text>
          <Text numberOfLines={1} style={{color: t.colors.textMuted, fontSize: 12}}>
            {activeModel ? activeModel.name : '未选择模型'}
          </Text>
        </View>
        {session ? (
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('SessionParams', {sessionId: session.id})
            }
            style={{padding: 6}}>
            <Text style={{color: t.colors.text, fontSize: 18}}>{'⚙'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => createSession()} style={{padding: 6}}>
          <Text style={{color: t.colors.primary, fontSize: 24}}>{'+'}</Text>
        </TouchableOpacity>
      </View>

      {loadProgress != null ? (
        <View
          style={{
            paddingHorizontal: t.spacing(4),
            paddingVertical: t.spacing(1.5),
            backgroundColor: t.colors.surfaceAlt,
          }}>
          <Text style={{color: t.colors.textMuted, fontSize: 12}}>
            正在加载模型… {Math.round(loadProgress * 100)}%
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}>
        {messages.length === 0 ? (
          <View style={{flex: 1, justifyContent: 'center'}}>
            <EmptyState
              title="开始对话"
              subtitle={
                activeModel
                  ? '输入消息，或点击麦克风进行语音输入。'
                  : '请先在“模型”页选择一个本地模型。'
              }
            />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={m => m.id}
            renderItem={({item}) => (
              <ChatBubble
                message={item}
                reasoning={session?.params.reasoning}
                onLongPress={setMenuMsg}
              />
            )}
            contentContainerStyle={{paddingVertical: t.spacing(3)}}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({animated: true})
            }
          />
        )}

        <ChatInput
          onSend={handleSend}
          isGenerating={isGenerating}
          onStop={stop}
          canAttachImage={!!activeModel?.mmprojPath}
        />
      </KeyboardAvoidingView>

      {/* Long-press action sheet */}
      <Modal
        visible={!!menuMsg}
        transparent
        animationType="fade"
        onRequestClose={closeMenu}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={closeMenu}
          style={{
            flex: 1,
            backgroundColor: '#0008',
            justifyContent: 'flex-end',
          }}>
          <View
            style={{
              backgroundColor: t.colors.surface,
              borderTopLeftRadius: t.radius.lg,
              borderTopRightRadius: t.radius.lg,
              paddingBottom: t.spacing(6),
              paddingTop: t.spacing(2),
            }}>
            {menuActions.map(a => (
              <TouchableOpacity
                key={a.label}
                onPress={a.onPress}
                style={{
                  paddingVertical: t.spacing(4),
                  paddingHorizontal: t.spacing(5),
                }}>
                <Text
                  style={{
                    color: a.danger ? t.colors.danger : t.colors.text,
                    fontSize: 16,
                  }}>
                  {a.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}
