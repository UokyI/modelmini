import React from 'react';
import {Text} from 'react-native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {ChatScreen} from '@/screens/ChatScreen';
import {ModelsScreen} from '@/screens/ModelsScreen';
import {SettingsScreen} from '@/screens/SettingsScreen';
import {SessionsScreen} from '@/screens/SessionsScreen';
import {ModelSearchScreen} from '@/screens/ModelSearchScreen';
import {RegistryDetailScreen} from '@/screens/RegistryDetailScreen';
import {LocalModelDetailScreen} from '@/screens/LocalModelDetailScreen';
import {SessionParamsScreen} from '@/screens/SessionParamsScreen';
import {VoiceSettingsScreen} from '@/screens/VoiceSettingsScreen';
import {RegistrySettingsScreen} from '@/screens/RegistrySettingsScreen';
import {SkillsScreen} from '@/screens/SkillsScreen';
import {McpScreen} from '@/screens/McpScreen';
import {ResourceScreen} from '@/screens/ResourceScreen';
import {ShellScreen} from '@/screens/ShellScreen';
import {MediaProvidersScreen} from '@/screens/MediaProvidersScreen';
import {RootStackParamList, TabParamList} from './types';
import {useTheme} from '@/theme';

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function TabIcon({focused, glyph}: {focused: boolean; glyph: string}) {
  const t = useTheme();
  return (
    <Text style={{fontSize: 20, color: focused ? t.colors.primary : t.colors.textMuted}}>
      {glyph}
    </Text>
  );
}

function Tabs() {
  const t = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.primary,
        tabBarInactiveTintColor: t.colors.textMuted,
        tabBarStyle: {
          backgroundColor: t.colors.surface,
          borderTopColor: t.colors.border,
        },
      }}>
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{
          tabBarLabel: '对话',
          tabBarIcon: ({focused}) => <TabIcon focused={focused} glyph={'💬'} />,
        }}
      />
      <Tab.Screen
        name="Models"
        component={ModelsScreen}
        options={{
          tabBarLabel: '模型',
          tabBarIcon: ({focused}) => <TabIcon focused={focused} glyph={'🧠'} />,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsScreen}
        options={{
          tabBarLabel: '设置',
          tabBarIcon: ({focused}) => <TabIcon focused={focused} glyph={'⚙️'} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="Sessions" component={SessionsScreen} />
      <Stack.Screen name="ModelSearch" component={ModelSearchScreen} />
      <Stack.Screen name="RegistryDetail" component={RegistryDetailScreen} />
      <Stack.Screen name="LocalModelDetail" component={LocalModelDetailScreen} />
      <Stack.Screen name="SessionParams" component={SessionParamsScreen} />
      <Stack.Screen name="VoiceSettings" component={VoiceSettingsScreen} />
      <Stack.Screen name="RegistrySettings" component={RegistrySettingsScreen} />
      <Stack.Screen name="Skills" component={SkillsScreen} />
      <Stack.Screen name="Mcp" component={McpScreen} />
      <Stack.Screen name="Resources" component={ResourceScreen} />
      <Stack.Screen name="Shell" component={ShellScreen} />
      <Stack.Screen name="MediaProviders" component={MediaProvidersScreen} />
    </Stack.Navigator>
  );
}
