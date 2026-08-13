import {useColorScheme} from 'react-native';

export interface Theme {
  dark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    primary: string;
    onPrimary: string;
    text: string;
    textMuted: string;
    userBubble: string;
    assistantBubble: string;
    danger: string;
    success: string;
    warning: string;
  };
  spacing: (n: number) => number;
  radius: {sm: number; md: number; lg: number};
}

const base = {
  spacing: (n: number) => n * 4,
  radius: {sm: 6, md: 12, lg: 20},
};

export const lightTheme: Theme = {
  dark: false,
  colors: {
    background: '#F6F7F9',
    surface: '#FFFFFF',
    surfaceAlt: '#EFF1F4',
    border: '#E2E5EA',
    primary: '#2563EB',
    onPrimary: '#FFFFFF',
    text: '#111827',
    textMuted: '#6B7280',
    userBubble: '#2563EB',
    assistantBubble: '#FFFFFF',
    danger: '#DC2626',
    success: '#16A34A',
    warning: '#D97706',
  },
  ...base,
};

export const darkTheme: Theme = {
  dark: true,
  colors: {
    background: '#0B0F17',
    surface: '#151A23',
    surfaceAlt: '#1E2430',
    border: '#2A313D',
    primary: '#3B82F6',
    onPrimary: '#FFFFFF',
    text: '#F3F4F6',
    textMuted: '#9CA3AF',
    userBubble: '#2563EB',
    assistantBubble: '#1E2430',
    danger: '#EF4444',
    success: '#22C55E',
    warning: '#F59E0B',
  },
  ...base,
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkTheme : lightTheme;
}
