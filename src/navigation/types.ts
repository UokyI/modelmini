import type {CompositeScreenProps} from '@react-navigation/native';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';

export type RootStackParamList = {
  Tabs: undefined;
  Sessions: undefined;
  ModelSearch: undefined;
  RegistryDetail: {registryId: string; repoId: string};
  LocalModelDetail: {modelId: string};
  SessionParams: {sessionId: string};
  VoiceSettings: undefined;
  RegistrySettings: undefined;
  Skills: undefined;
  Mcp: undefined;
  Resources: undefined;
  Shell: undefined;
  MediaProviders: undefined;
};

export type TabParamList = {
  Chat: undefined;
  Models: undefined;
  SettingsTab: undefined;
};

export type ScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

/**
 * Props for screens hosted inside the bottom tab navigator. The composite type
 * lets them navigate to both sibling tabs and parent stack routes.
 */
export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;
