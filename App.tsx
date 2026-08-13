import React, {useEffect} from 'react';
import {StatusBar, useColorScheme} from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  Theme as NavTheme,
} from '@react-navigation/native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {RootNavigator} from '@/navigation/RootNavigator';
import {useSettingsStore} from '@/store/settingsStore';
import {useModelStore} from '@/store/modelStore';
import {darkTheme, lightTheme} from '@/theme';
import {ensureAppDirs} from '@/utils/paths';

function toNavTheme(dark: boolean): NavTheme {
  const t = dark ? darkTheme : lightTheme;
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: t.colors.primary,
      background: t.colors.background,
      card: t.colors.surface,
      text: t.colors.text,
      border: t.colors.border,
    },
  };
}

export default function App() {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  const applyVoiceServices = useSettingsStore(s => s.applyVoiceServices);
  const refreshModelsFromDisk = useModelStore(s => s.refreshModelsFromDisk);

  useEffect(() => {
    (async () => {
      await ensureAppDirs();
      await refreshModelsFromDisk();
      await applyVoiceServices();
    })();
  }, [applyVoiceServices, refreshModelsFromDisk]);

  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <SafeAreaProvider>
        <StatusBar
          barStyle={dark ? 'light-content' : 'dark-content'}
          backgroundColor={dark ? darkTheme.colors.background : lightTheme.colors.background}
        />
        <NavigationContainer theme={toNavTheme(dark)}>
          <RootNavigator />
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
