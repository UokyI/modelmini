import React from 'react';
import {Alert, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import DocumentPicker from 'react-native-document-picker';
import {Card, Divider, SectionTitle} from '@/components/ui';
import {useSkillsStore} from '@/store/skillsStore';
import {BUILTIN_SKILLS} from '@/skills/builtin';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

export function SkillsScreen({navigation}: ScreenProps<'Skills'>) {
  const t = useTheme();
  const skills = useSkillsStore(s => s.skills);
  const importing = useSkillsStore(s => s.importing);
  const importFromFiles = useSkillsStore(s => s.importFromFiles);
  const remove = useSkillsStore(s => s.remove);

  const doImport = async () => {
    try {
      const n = await importFromFiles();
      Alert.alert('导入完成', `已合并 ${n} 个技能（同名覆盖）`);
    } catch (e: any) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      Alert.alert('导入失败', String(e?.message ?? e));
    }
  };

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(4),
          paddingVertical: t.spacing(3),
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{color: t.colors.primary, fontSize: 16}}>{'‹ 返回'}</Text>
        </TouchableOpacity>
        <Text
          style={{
            flex: 1,
            textAlign: 'center',
            color: t.colors.text,
            fontSize: 17,
            fontWeight: '600',
          }}>
          技能集
        </Text>
        <View style={{width: 48}} />
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <SectionTitle>导入</SectionTitle>
        <Card>
          <Text style={{color: t.colors.textMuted, fontSize: 13, lineHeight: 20}}>
            选择本地技能文件（SKILL.md / *.md，可多选整个文件夹内的文件）。
            按技能名合并：同名覆盖，不同名新增。
          </Text>
          <TouchableOpacity
            onPress={doImport}
            disabled={importing}
            style={{
              marginTop: t.spacing(3),
              backgroundColor: importing ? t.colors.surfaceAlt : t.colors.primary,
              borderRadius: t.radius.md,
              paddingVertical: t.spacing(3),
              alignItems: 'center',
            }}>
            <Text
              style={{
                color: importing ? t.colors.textMuted : '#fff',
                fontWeight: '600',
              }}>
              {importing ? '导入中…' : '选择技能文件'}
            </Text>
          </TouchableOpacity>
        </Card>

        <SectionTitle>内置技能</SectionTitle>
        <Card style={{padding: 0}}>
          {BUILTIN_SKILLS.map((s, i) => (
            <View key={s.name}>
              {i > 0 ? <Divider /> : null}
              <View style={{padding: t.spacing(4)}}>
                <Text
                  style={{
                    color: t.colors.text,
                    fontSize: 15,
                    fontWeight: '600',
                  }}>
                  @{s.name}
                </Text>
                <Text
                  style={{
                    color: t.colors.textMuted,
                    fontSize: 12,
                    marginTop: 2,
                  }}>
                  {s.description}
                </Text>
              </View>
            </View>
          ))}
        </Card>

        <SectionTitle>{`已导入（${skills.length}）`}</SectionTitle>
        <Card style={{padding: 0}}>
          {skills.length === 0 ? (
            <Text
              style={{
                color: t.colors.textMuted,
                padding: t.spacing(4),
                fontSize: 13,
              }}>
              暂无技能。导入后可在输入框用 @ 调用。
            </Text>
          ) : (
            skills.map((s, i) => (
              <View key={s.name}>
                {i > 0 ? <Divider /> : null}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: t.spacing(4),
                    gap: t.spacing(3),
                  }}>
                  <View style={{flex: 1}}>
                    <Text
                      style={{
                        color: t.colors.text,
                        fontSize: 15,
                        fontWeight: '600',
                      }}>
                      @{s.name}
                    </Text>
                    {s.description ? (
                      <Text
                        numberOfLines={3}
                        style={{
                          color: t.colors.textMuted,
                          fontSize: 12,
                          marginTop: 2,
                        }}>
                        {s.description}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      Alert.alert('删除技能', `确定删除 @${s.name}？`, [
                        {text: '取消', style: 'cancel'},
                        {
                          text: '删除',
                          style: 'destructive',
                          onPress: () => remove(s.name),
                        },
                      ])
                    }>
                    <Text style={{color: t.colors.danger, fontSize: 13}}>
                      删除
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </Card>

        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
