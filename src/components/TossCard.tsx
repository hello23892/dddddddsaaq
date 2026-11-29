import React from 'react';
import { StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { TossDark } from '../theme/tossDark';

interface TossCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  elevated?: boolean;
}

export function TossCard({ children, style, onPress, elevated = false }: TossCardProps) {
  const cardStyle = [
    styles.card,
    elevated && styles.elevated,
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.78} onPress={onPress} style={cardStyle}>
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.lg,
    padding: TossDark.spacing.lg,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  elevated: {
    backgroundColor: TossDark.colors.surfaceElevated,
    borderColor: TossDark.colors.border,
  },
});
