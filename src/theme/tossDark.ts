/**
 * Toss Dark Mode Minimalist Design Tokens
 * Inspired by Toss's high-contrast, calm dark surfaces and crisp visual hierarchy.
 */
export const TossDark = {
  colors: {
    // Surfaces
    bg: '#101012',
    surface: '#1C1C1F',
    surfaceElevated: '#242428',
    surfaceSubtle: '#17171A',
    border: '#2A2A2F',
    divider: '#222226',

    // Brand & Accent (Toss Blue)
    primary: '#3182F6',
    primaryPressed: '#2272EB',
    primarySoft: 'rgba(49, 130, 246, 0.14)',

    // Semantic
    success: '#20C997',
    successSoft: 'rgba(32, 201, 151, 0.14)',
    warning: '#FF9F0A',
    warningSoft: 'rgba(255, 159, 10, 0.14)',
    danger: '#F04452',
    dangerSoft: 'rgba(240, 68, 82, 0.14)',
    aiAccent: '#7C83FF',
    aiSoft: 'rgba(124, 131, 255, 0.15)',

    // Typography
    textPrimary: '#F2F4F6',
    textSecondary: '#B0B8C1',
    textTertiary: '#8B95A1',
    textMuted: '#6B7684',
    white: '#FFFFFF',
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    xl: 24,
    pill: 999,
  },
  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 20,
    xl: 28,
  },
  fonts: {
    regular: 'Pretendard-Regular',
    medium: 'Pretendard-Medium',
    semiBold: 'Pretendard-SemiBold',
    bold: 'Pretendard-Bold',
    extraBold: 'Pretendard-ExtraBold',
  },
} as const;
