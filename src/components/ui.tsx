import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {useTheme} from '@/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const bg =
    variant === 'primary'
      ? t.colors.primary
      : variant === 'danger'
      ? t.colors.danger
      : variant === 'secondary'
      ? t.colors.surfaceAlt
      : 'transparent';
  const fg =
    variant === 'primary' || variant === 'danger'
      ? t.colors.onPrimary
      : t.colors.text;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[
        {
          backgroundColor: bg,
          borderRadius: t.radius.md,
          paddingVertical: t.spacing(2.5),
          paddingHorizontal: t.spacing(4),
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.5 : 1,
          borderWidth: variant === 'ghost' ? 1 : 0,
          borderColor: t.colors.border,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{color: fg, fontWeight: '600', fontSize: 15}}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.colors.surface,
          borderRadius: t.radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.colors.border,
          padding: t.spacing(4),
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function SectionTitle({children}: {children: React.ReactNode}) {
  const t = useTheme();
  return (
    <Text
      style={{
        color: t.colors.textMuted,
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: t.spacing(2),
        marginTop: t.spacing(4),
      }}>
      {children}
    </Text>
  );
}

export function Row({
  title,
  subtitle,
  right,
  onPress,
  titleStyle,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  titleStyle?: TextStyle;
}) {
  const t = useTheme();
  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: t.spacing(3),
        paddingHorizontal: t.spacing(4),
        gap: t.spacing(3),
      }}>
      <View style={{flex: 1}}>
        <Text style={[{color: t.colors.text, fontSize: 15}, titleStyle]}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.6} onPress={onPress}>
        {body}
      </TouchableOpacity>
    );
  }
  return body;
}

export function Divider() {
  const t = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: t.colors.border,
        marginLeft: t.spacing(4),
      }}
    />
  );
}

export function Badge({text, color}: {text: string; color?: string}) {
  const t = useTheme();
  return (
    <View
      style={{
        backgroundColor: (color ?? t.colors.primary) + '22',
        borderRadius: t.radius.sm,
        paddingHorizontal: t.spacing(2),
        paddingVertical: 2,
      }}>
      <Text style={{color: color ?? t.colors.primary, fontSize: 11, fontWeight: '600'}}>
        {text}
      </Text>
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const t = useTheme();
  return (
    <View style={{alignItems: 'center', padding: t.spacing(10)}}>
      <Text style={{color: t.colors.text, fontSize: 16, fontWeight: '600'}}>
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            color: t.colors.textMuted,
            fontSize: 13,
            marginTop: t.spacing(2),
            textAlign: 'center',
          }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
