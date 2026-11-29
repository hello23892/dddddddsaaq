import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { TossDark } from '../theme/tossDark';
import { AcademicEvent, TimetablePeriod } from '../types';
import { PillTabs } from '../components/PillTabs';
import { TossCard } from '../components/TossCard';
import { StatusBadge } from '../components/StatusBadge';
import { formatYYYYMMDDToKorean, getDDay } from '../utils/dateUtils';

interface ScheduleScreenProps {
  weeklyTimetable: Record<string, TimetablePeriod[]>;
  schedule: AcademicEvent[];
}

const WEEKDAYS = ['월', '화', '수', '목', '금'] as const;

export function ScheduleScreen({ weeklyTimetable, schedule }: ScheduleScreenProps) {
  const [segment, setSegment] = useState<'timetable' | 'calendar'>('timetable');
  const todayIdx = new Date().getDay();
  const initialDay = todayIdx >= 1 && todayIdx <= 5 ? WEEKDAYS[todayIdx - 1] : '월';
  const [selectedDay, setSelectedDay] = useState<string>(initialDay);

  const dayPeriods = weeklyTimetable[selectedDay] ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>일정 · 시간표</Text>
        <View style={styles.tabWrap}>
          <PillTabs
            options={[
              { value: 'timetable', label: '주간 시간표' },
              { value: 'calendar', label: '학사일정' },
            ]}
            selected={segment}
            onSelect={setSegment}
          />
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {segment === 'timetable' ? (
          <>
            {/* Day Selector */}
            <View style={styles.dayRow}>
              {WEEKDAYS.map((day) => {
                const active = selectedDay === day;
                return (
                  <TouchableOpacity
                    key={day}
                    activeOpacity={0.8}
                    onPress={() => setSelectedDay(day)}
                    style={[styles.dayBtn, active && styles.dayBtnActive]}
                  >
                    <Text style={[styles.dayText, active && styles.dayTextActive]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TossCard>
              <Text style={styles.cardHeading}>{selectedDay}요일 수업</Text>
              {dayPeriods.length > 0 ? (
                <View style={styles.periodList}>
                  {dayPeriods.map((item) => (
                    <View key={item.period} style={styles.periodItem}>
                      <View style={styles.periodCircle}>
                        <Text style={styles.periodCircleText}>{item.period}</Text>
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.subjectText}>{item.subject}</Text>
                        <Text style={styles.timeSubText}>{item.timeRange}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyText}>
                  {selectedDay}요일에 등록된 시간표가 없어요.
                </Text>
              )}
            </TossCard>
          </>
        ) : (
          <View style={styles.calendarList}>
            {schedule.length > 0 ? (
              schedule.map((ev) => {
                const dday = getDDay(ev.date);
                const isOff = ev.dayType !== '수업일';
                return (
                  <TossCard key={ev.id} style={styles.eventCard}>
                    <View style={styles.eventRow}>
                      <View style={styles.flex}>
                        <Text style={styles.eventDateText}>
                          {formatYYYYMMDDToKorean(ev.date)}
                        </Text>
                        <Text style={styles.eventTitleText}>{ev.title}</Text>
                      </View>
                      <View style={styles.eventBadges}>
                        {isOff && <StatusBadge label={ev.dayType} variant="success" />}
                        <StatusBadge
                          label={dday.label}
                          variant={dday.isUrgent ? 'danger' : 'neutral'}
                        />
                      </View>
                    </View>
                  </TossCard>
                );
              })
            ) : (
              <TossCard>
                <Text style={styles.emptyText}>다가오는 학사일정이 없어요.</Text>
              </TossCard>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TossDark.colors.bg },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
  },
  title: {
    fontSize: 24,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.5,
  },
  tabWrap: { marginTop: 14 },
  content: { padding: 20, paddingTop: 8, paddingBottom: 36 },
  dayRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  dayBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.surface,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  dayBtnActive: {
    backgroundColor: TossDark.colors.primary,
    borderColor: TossDark.colors.primary,
  },
  dayText: {
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textSecondary,
  },
  dayTextActive: {
    color: TossDark.colors.white,
  },
  cardHeading: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    marginBottom: 16,
  },
  periodList: { gap: 14 },
  periodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  periodCircle: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: TossDark.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodCircleText: {
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.primary,
  },
  subjectText: {
    fontSize: 16,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textPrimary,
  },
  timeSubText: {
    fontSize: 12,
    color: TossDark.colors.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  calendarList: { gap: 10 },
  eventCard: { padding: 16 },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  eventDateText: {
    fontSize: 12,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
    marginBottom: 4,
  },
  eventTitleText: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  eventBadges: {
    flexDirection: 'row',
    gap: 6,
  },
  emptyText: {
    fontSize: 14,
    color: TossDark.colors.textMuted,
    paddingVertical: 10,
  },
});
