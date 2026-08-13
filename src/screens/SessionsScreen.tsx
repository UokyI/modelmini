import React from 'react';
import {Alert, FlatList, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button, EmptyState} from '@/components/ui';
import {useChatStore} from '@/store/chatStore';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

export function SessionsScreen({navigation}: ScreenProps<'Sessions'>) {
  const t = useTheme();
  const sessions = useChatStore(s => s.sessions);
  const activeSessionId = useChatStore(s => s.activeSessionId);
  const setActiveSession = useChatStore(s => s.setActiveSession);
  const createSession = useChatStore(s => s.createSession);
  const deleteSession = useChatStore(s => s.deleteSession);

  const open = (id: string) => {
    setActiveSession(id);
    navigation.goBack();
  };

  const confirmDelete = (id: string, title: string) =>
    Alert.alert('删除会话', `确定删除 "${title}" ？`, [
      {text: '取消', style: 'cancel'},
      {text: '删除', style: 'destructive', onPress: () => deleteSession(id)},
    ]);

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2),
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{padding: 6}}>
          <Text style={{color: t.colors.text, fontSize: 22}}>{'‹'}</Text>
        </TouchableOpacity>
        <Text style={{flex: 1, color: t.colors.text, fontSize: 18, fontWeight: '700'}}>
          会话
        </Text>
      </View>

      <View style={{paddingHorizontal: t.spacing(4)}}>
        <Button
          title="+ 新建会话"
          onPress={() => {
            createSession();
            navigation.goBack();
          }}
        />
      </View>

      <FlatList
        data={sessions}
        keyExtractor={s => s.id}
        contentContainerStyle={{padding: t.spacing(4)}}
        renderItem={({item}) => {
          const active = item.id === activeSessionId;
          return (
            <TouchableOpacity
              onPress={() => open(item.id)}
              onLongPress={() => confirmDelete(item.id, item.title)}
              style={{
                backgroundColor: t.colors.surface,
                borderRadius: t.radius.md,
                borderWidth: active ? 2 : 1,
                borderColor: active ? t.colors.primary : t.colors.border,
                padding: t.spacing(3.5),
                marginBottom: t.spacing(2),
              }}>
              <Text numberOfLines={1} style={{color: t.colors.text, fontWeight: '600'}}>
                {item.title}
              </Text>
              <Text style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
                {item.messages.length} 条消息
              </Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <EmptyState title="没有会话" subtitle="点击上方按钮新建一个对话。" />
        }
      />
    </SafeAreaView>
  );
}
