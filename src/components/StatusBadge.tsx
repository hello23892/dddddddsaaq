import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TossDark } from '../theme/tossDark';

type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'ai' | 'neutral';

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
}

const VARIANT_STYLES: Record<BadgeVariant, { bg: string; fg: string }> = {
  primary: { bg: TossDark.colors.primarySoft, fg: TossDark.colors.primary },
  success: { bg: TossDark.colors.successSoft, fg: TossDark.colors.success },
  warning: { bg: TossDark.colors.warningSoft, fg: TossDark.colors.warning },
  danger: { bg: TossDark.colors.dangerSoft, fg: TossDark.colors.danger },
  ai: { bg: TossDark.colors.aiSoft, fg: TossDark.colors.aiAccent },
  neutral: { bg: TossDark.colors.surfaceElevated, fg: TossDark.colors.textSecondary },
};

export function StatusBadge({ label, variant = 'neutral' }: StatusBadgeProps) {
  const { bg, fg } = VARIANT_STYLES[variant];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: TossDark.radius.pill,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontFamily: TossDark.fonts.bold,
    letterSpacing: -0.2,
  },
});
