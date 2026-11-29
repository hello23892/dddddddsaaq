import React, { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TossDark } from '../theme/tossDark';
import {
  AcademicEvent,
  AppSettings,
  Assignment,
  MealInfo,
  TimetablePeriod,
  TodayClassStatus,
} from '../types';
import { TossCard } from '../components/TossCard';
import { StatusBadge } from '../components/StatusBadge';
import { generateDailyBriefing } from '../services/geminiApi';
import {
  formatKoreanDate,
  formatYYYYMMDDToKorean,
  getDDay,
} from '../utils/dateUtils';

interface TodayScreenProps {
  settings: AppSettings;
  classStatus: TodayClassStatus;
  timetable: TimetablePeriod[];
  meals: MealInfo[];
  schedule: AcademicEvent[];
  assignments: Assignment[];
  refreshing: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: 'schedule' | 'assignments' | 'settings') => void;
  onSelectAssignment: (assignment: Assignment) => void;
}

export function TodayScreen({
  settings,
  classStatus,
  timetable,
  meals,
  schedule,
  assignments,
  refreshing,
  onRefresh,
  onNavigateTab,
  onSelectAssignment,
}: TodayScreenProps) {
  const [selectedMealIndex, setSelectedMealIndex] = useState(0);
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);

  const pendingAssignments = assignments.filter((a) => a.status !== 'confirmed');
  const activeMeal = meals[selectedMealIndex] ?? meals[0] ?? null;

  const handleGetBriefing = async () => {
    setBriefingLoading(true);
    try {
      const text = await generateDailyBriefing({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        classStatus,
        timetable,
        meals,
        schedule,
        pendingAssignments,
      });
      setBriefing(text);
    } catch (err) {
      setBriefing(
        err instanceof Error
          ? err.message
          : 'Gemini API 키를 설정하면 오늘의 AI 브리핑을 받을 수 있어요.'
      );
    } finally {
      setBriefingLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={TossDark.colors.primary}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Top Minimal Header */}
      <View style={styles.topRow}>
        <View>
          <Text style={styles.dateLabel}>{formatKoreanDate()}</Text>
          <Text style={styles.schoolLabel}>
            {settings.school?.schoolName ?? '학교를 설정해 주세요'} · {settings.grade}학년{' '}
            {settings.classNum}반
          </Text>
        </View>
        {settings.demoMode && <StatusBadge label="데모" variant="ai" />}
      </View>

      {/* Hero Card: 오늘 수업 여부 */}
      <TossCard style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <StatusBadge
            label={classStatus.badgeText}
            variant={classStatus.hasClass ? 'primary' : 'success'}
          />
          <TouchableOpacity
            onPress={handleGetBriefing}
            disabled={briefingLoading}
            style={styles.aiMiniBtn}
          >
            {briefingLoading ? (
              <ActivityIndicator size="small" color={TossDark.colors.aiAccent} />
            ) : (
              <>
                <Ionicons name="sparkles" size={13} color={TossDark.colors.aiAccent} />
                <Text style={styles.aiMiniBtnText}>AI 브리핑</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.heroHeadline}>{classStatus.headline}</Text>
        <Text style={styles.heroSubline}>{classStatus.subline}</Text>

        {briefing && (
          <View style={styles.briefingBox}>
            <Text style={styles.briefingText}>{briefing}</Text>
          </View>
        )}
      </TossCard>

      {/* Pending Assignments Quick Card */}
      <TossCard
        style={styles.sectionGap}
        onPress={() =>
          pendingAssignments.length === 1
            ? onSelectAssignment(pendingAssignments[0])
            : onNavigateTab('assignments')
        }
      >
        <View style={styles.rowBetween}>
          <View style={styles.rowCenter}>
            <View style={styles.iconCircleBlue}>
              <Ionicons name="document-text" size={18} color={TossDark.colors.primary} />
            </View>
            <View>
              <Text style={styles.cardTitle}>
                {pendingAssignments.length > 0
                  ? `확인할 과제가 ${pendingAssignments.length}개 있어요`
                  : '남은 과제가 없어요'}
              </Text>
              <Text style={styles.cardSub}>
                {pendingAssignments.length > 0
                  ? `${pendingAssignments[0].subject} · ${pendingAssignments[0].title}`
                  : '리로스쿨 과제를 모두 완료했어요'}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={TossDark.colors.textMuted} />
        </View>
      </TossCard>

      {/* Today's Meal Card */}
      <TossCard style={styles.sectionGap}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>오늘의 급식</Text>
          {meals.length > 1 && (
            <View style={styles.mealPills}>
              {meals.map((m, idx) => {
                const active = idx === selectedMealIndex;
                return (
                  <TouchableOpacity
                    key={`${m.mealType}-${idx}`}
                    onPress={() => setSelectedMealIndex(idx)}
                    style={[styles.mealPill, active && styles.mealPillActive]}
                  >
                    <Text style={[styles.mealPillText, active && styles.mealPillTextActive]}>
                      {m.mealType}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {activeMeal ? (
          <>
            <View style={styles.dishList}>
              {activeMeal.dishes.map((dish, idx) => (
                <View key={`${dish}-${idx}`} style={styles.dishRow}>
                  <View style={styles.dot} />
                  <Text style={styles.dishText}>{dish}</Text>
                </View>
              ))}
            </View>
            <View style={styles.mealFooter}>
              <Text style={styles.kcalText}>{activeMeal.calories || '열량 정보 없음'}</Text>
              {activeMeal.allergies.length > 0 && (
                <Text style={styles.allergyText} numberOfLines={1}>
                  알레르기: {activeMeal.allergies.slice(0, 5).join(', ')}
                </Text>
              )}
            </View>
          </>
        ) : (
          <Text style={styles.emptyText}>오늘은 등록된 급식 식단이 없어요.</Text>
        )}
      </TossCard>

      {/* Today's Timetable Card */}
      <TossCard style={styles.sectionGap}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>오늘의 시간표</Text>
          <TouchableOpacity onPress={() => onNavigateTab('schedule')}>
            <Text style={styles.linkText}>전체 보기</Text>
          </TouchableOpacity>
        </View>

        {timetable.length > 0 ? (
          <View style={styles.timetableList}>
            {timetable.map((item) => (
              <View key={item.period} style={styles.periodRow}>
                <View style={styles.periodBadge}>
                  <Text style={styles.periodNum}>{item.period}</Text>
                </View>
                <Text style={styles.subjectName}>{item.subject}</Text>
                <Text style={styles.timeText}>{item.timeRange}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyText}>오늘 예정된 수업 시간표가 없어요.</Text>
        )}
      </TossCard>

      {/* Upcoming Academic Schedule */}
      <TossCard style={styles.sectionGap}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>다가오는 학사일정</Text>
          <TouchableOpacity onPress={() => onNavigateTab('schedule')}>
            <Text style={styles.linkText}>더보기</Text>
          </TouchableOpacity>
        </View>

        {schedule.length > 0 ? (
          <View style={styles.eventList}>
            {schedule.slice(0, 4).map((ev) => {
              const dday = getDDay(ev.date);
              return (
                <View key={ev.id} style={styles.eventRow}>
                  <View style={styles.eventLeft}>
                    <Text style={styles.eventTitle}>{ev.title}</Text>
                    <Text style={styles.eventDate}>
                      {formatYYYYMMDDToKorean(ev.date)}
                      {ev.dayType !== '수업일' ? ` · ${ev.dayType}` : ''}
                    </Text>
                  </View>
                  <StatusBadge
                    label={dday.label}
                    variant={
                      ev.dayType !== '수업일'
                        ? 'success'
                        : dday.isUrgent
                        ? 'danger'
                        : 'neutral'
                    }
                  />
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyText}>예정된 학사일정이 없어요.</Text>
        )}
      </TossCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TossDark.colors.bg },
  content: { padding: 20, paddingBottom: 36 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  dateLabel: {
    fontSize: 24,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.6,
  },
  schoolLabel: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    marginTop: 4,
  },
  heroCard: {
    paddingVertical: 22,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  aiMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TossDark.colors.aiSoft,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: TossDark.radius.pill,
  },
  aiMiniBtnText: {
    color: TossDark.colors.aiAccent,
    fontSize: 12,
    fontFamily: TossDark.fonts.bold,
  },
  heroHeadline: {
    fontSize: 23,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.5,
    lineHeight: 31,
  },
  heroSubline: {
    fontSize: 14,
    color: TossDark.colors.textSecondary,
    marginTop: 6,
    lineHeight: 20,
  },
  briefingBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  briefingText: {
    fontSize: 13,
    color: TossDark.colors.textSecondary,
    lineHeight: 20,
  },
  sectionGap: { marginTop: 14 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 8,
  },
  iconCircleBlue: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: TossDark.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  cardSub: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    marginTop: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.3,
  },
  linkText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
  },
  mealPills: { flexDirection: 'row', gap: 6 },
  mealPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: TossDark.radius.pill,
    backgroundColor: TossDark.colors.surfaceSubtle,
  },
  mealPillActive: {
    backgroundColor: TossDark.colors.primarySoft,
  },
  mealPillText: {
    fontSize: 12,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textMuted,
  },
  mealPillTextActive: {
    color: TossDark.colors.primary,
  },
  dishList: { gap: 8 },
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: TossDark.colors.primary,
  },
  dishText: {
    fontSize: 15,
    color: TossDark.colors.textPrimary,
    fontFamily: TossDark.fonts.medium,
  },
  mealFooter: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: TossDark.colors.divider,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  kcalText: {
    fontSize: 12,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textTertiary,
  },
  allergyText: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: TossDark.colors.textMuted,
  },
  timetableList: { gap: 10 },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  periodBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: TossDark.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodNum: {
    fontSize: 13,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  subjectName: {
    flex: 1,
    fontSize: 15,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textPrimary,
  },
  timeText: {
    fontSize: 12,
    color: TossDark.colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  eventList: { gap: 14 },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  eventLeft: { flex: 1 },
  eventTitle: {
    fontSize: 15,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textPrimary,
  },
  eventDate: {
    fontSize: 12,
    color: TossDark.colors.textTertiary,
    marginTop: 3,
  },
  emptyText: {
    fontSize: 14,
    color: TossDark.colors.textMuted,
    paddingVertical: 8,
  },
});
