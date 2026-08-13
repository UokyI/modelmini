import React from 'react';
import {Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useTheme} from '@/theme';

/**
 * A labelled numeric parameter row with -/+ steppers and a direct input.
 * Used for Modelfile-like generation parameters.
 */
export function ParamRow({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
  precision = 0,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  precision?: number;
}) {
  const t = useTheme();

  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const fmt = (v: number) => (precision > 0 ? v.toFixed(precision) : String(Math.round(v)));

  const bump = (dir: number) => onChange(clamp(Number((value + dir * step).toFixed(precision))));

  const stepBtn = (label2: string, dir: number) => (
    <TouchableOpacity
      onPress={() => bump(dir)}
      style={{
        width: 34,
        height: 34,
        borderRadius: t.radius.sm,
        backgroundColor: t.colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{color: t.colors.text, fontSize: 18, fontWeight: '600'}}>
        {label2}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={{paddingVertical: t.spacing(3)}}>
      <View style={{flexDirection: 'row', alignItems: 'center'}}>
        <View style={{flex: 1}}>
          <Text style={{color: t.colors.text, fontSize: 15}}>{label}</Text>
          {hint ? (
            <Text style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
              {hint}
            </Text>
          ) : null}
        </View>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
          {stepBtn('−', -1)}
          <TextInput
            value={fmt(value)}
            onChangeText={txt => {
              const n = Number(txt.replace(/[^\d.\-]/g, ''));
              if (!Number.isNaN(n)) {
                onChange(clamp(n));
              }
            }}
            keyboardType="numeric"
            style={{
              minWidth: 64,
              textAlign: 'center',
              color: t.colors.text,
              backgroundColor: t.colors.surfaceAlt,
              borderRadius: t.radius.sm,
              paddingVertical: 6,
              paddingHorizontal: 8,
              fontSize: 15,
            }}
          />
          {stepBtn('+', 1)}
        </View>
      </View>
    </View>
  );
}
