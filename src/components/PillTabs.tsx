import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { TossDark } from '../theme/tossDark';

interface PillOption<T extends string> {
  value: T;
  label: string;
}

interface PillTabsProps<T extends string> {
  options: PillOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
}

export function PillTabs<T extends string>({
  options,
  selected,
  onSelect,
}: PillTabsProps<T>) {
  return (
    <View style={styles.container}>
      {options.map((opt) => {
        const active = opt.value === selected;
        return (
          <TouchableOpacity
            key={opt.value}
            activeOpacity={0.8}
            onPress={() => onSelect(opt.value)}
            style={[styles.pill, active && styles.pillActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  pill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: TossDark.colors.surfaceElevated,
  },
  label: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
  },
  labelActive: {
    color: TossDark.colors.textPrimary,
  },
});
