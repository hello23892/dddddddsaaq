import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { TossDark } from './src/theme/tossDark';
import {
  AcademicEvent,
  AppSettings,
  Assignment,
  MealInfo,
  TimetablePeriod,
} from './src/types';
import {
  DEFAULT_SETTINGS,
  loadAssignments,
  loadSettings,
  saveAssignments,
  saveSettings,
} from './src/services/storage';
import {
  evaluateTodayClassStatus,
  fetchAcademicSchedule,
  fetchDayTimetable,
  fetchTodayMeals,
} from './src/services/neisApi';
import {
  getDemoMeals,
  getDemoSchedule,
  getDemoTimetable,
  getDemoWeeklyTimetable,
} from './src/data/demoData';
import { getCurrentWeekDates } from './src/utils/dateUtils';
import { TodayScreen } from './src/screens/TodayScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import { AssignmentsScreen } from './src/screens/AssignmentsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AssignmentModal } from './src/components/AssignmentModal';
import { usePretendardFonts } from './src/hooks/usePretendardFonts';

type TabKey = 'today' | 'schedule' | 'assignments' | 'settings';

const TAB_ITEMS: {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'today', label: '오늘', icon: 'home-outline', iconActive: 'home' },
  { key: 'schedule', label: '일정', icon: 'calendar-outline', iconActive: 'calendar' },
  { key: 'assignments', label: '과제 AI', icon: 'sparkles-outline', iconActive: 'sparkles' },
  { key: 'settings', label: '설정', icon: 'settings-outline', iconActive: 'settings' },
];

function MainApp() {
  usePretendardFonts();
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);

  const [todayTimetable, setTodayTimetable] = useState<TimetablePeriod[]>(getDemoTimetable());
  const [weeklyTimetable, setWeeklyTimetable] = useState<Record<string, TimetablePeriod[]>>(
    getDemoWeeklyTimetable()
  );
  const [meals, setMeals] = useState<MealInfo[]>(getDemoMeals());
  const [schedule, setSchedule] = useState<AcademicEvent[]>(getDemoSchedule());
  const [refreshing, setRefreshing] = useState(false);

  const loadSchoolData = useCallback(async (cfg: AppSettings) => {
    setRefreshing(true);
    try {
      if (cfg.demoMode || !cfg.school) {
        setTodayTimetable(getDemoTimetable());
        setWeeklyTimetable(getDemoWeeklyTimetable());
        setMeals(getDemoMeals());
        setSchedule(getDemoSchedule());
        return;
      }

      const today = new Date();
      const [todayMeals, upcomingSchedule, dayPeriods] = await Promise.all([
        fetchTodayMeals(cfg.school, today, cfg.neisApiKey).catch(() => []),
        fetchAcademicSchedule(cfg.school, today, 45, cfg.neisApiKey).catch(() => []),
        fetchDayTimetable(cfg.school, cfg.grade, cfg.classNum, today, cfg.neisApiKey).catch(
          () => []
        ),
      ]);

      setMeals(todayMeals);
      setSchedule(upcomingSchedule);
      setTodayTimetable(dayPeriods);

      // Load weekly timetable (Mon-Fri)
      const weekDates = getCurrentWeekDates(today);
      const dayNames = ['월', '화', '수', '목', '금'];
      const weekEntries = await Promise.all(
        weekDates.map(async (dt, idx) => {
          const periods = await fetchDayTimetable(
            cfg.school!,
            cfg.grade,
            cfg.classNum,
            dt,
            cfg.neisApiKey
          ).catch(() => []);
          return [dayNames[idx], periods] as const;
        })
      );
      setWeeklyTimetable(Object.fromEntries(weekEntries));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [loadedSettings, loadedAssignments] = await Promise.all([
        loadSettings(),
        loadAssignments(),
      ]);
      setSettings(loadedSettings);
      setAssignments(loadedAssignments);
      await loadSchoolData(loadedSettings);
    })();
  }, [loadSchoolData]);

  const classStatus = useMemo(
    () => evaluateTodayClassStatus(new Date(), todayTimetable, schedule),
    [todayTimetable, schedule]
  );

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
    await loadSchoolData(next);
  };

  const handleUpdateAssignment = async (updated: Assignment) => {
    const next = assignments.map((a) => (a.id === updated.id ? updated : a));
    setAssignments(next);
    setSelectedAssignment(updated);
    await saveAssignments(next);
  };

  const handleAddAssignment = async (item: Assignment) => {
    const next = [item, ...assignments];
    setAssignments(next);
    await saveAssignments(next);
  };

  const handleDeleteAssignment = async (id: string) => {
    const next = assignments.filter((a) => a.id !== id);
    setAssignments(next);
    await saveAssignments(next);
  };

  const handleMergeSyncedAssignments = async (synced: Assignment[]) => {
    const existingIds = new Set(assignments.map((a) => a.id));
    const fresh = synced.filter((item) => !existingIds.has(item.id));
    const merged = [...fresh, ...assignments];
    setAssignments(merged);
    await saveAssignments(merged);
  };

  const pendingCount = assignments.filter((a) => a.status !== 'confirmed').length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" backgroundColor={TossDark.colors.bg} />

      <View style={styles.screenArea}>
        {activeTab === 'today' && (
          <TodayScreen
            settings={settings}
            classStatus={classStatus}
            timetable={todayTimetable}
            meals={meals}
            schedule={schedule}
            assignments={assignments}
            refreshing={refreshing}
            onRefresh={() => loadSchoolData(settings)}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onSelectAssignment={(a) => setSelectedAssignment(a)}
          />
        )}
        {activeTab === 'schedule' && (
          <ScheduleScreen weeklyTimetable={weeklyTimetable} schedule={schedule} />
        )}
        {activeTab === 'assignments' && (
          <AssignmentsScreen
            settings={settings}
            assignments={assignments}
            onSelectAssignment={(a) => setSelectedAssignment(a)}
            onAddAssignment={handleAddAssignment}
            onMergeSyncedAssignments={handleMergeSyncedAssignments}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsScreen settings={settings} onSaveSettings={handleSaveSettings} />
        )}
      </View>

      {/* Toss Minimalist Bottom Navigation Bar */}
      <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.75}
                onPress={() => setActiveTab(tab.key)}
                style={styles.tabBtn}
              >
                <View style={styles.tabIconWrap}>
                  <Ionicons
                    name={active ? tab.iconActive : tab.icon}
                    size={22}
                    color={active ? TossDark.colors.textPrimary : TossDark.colors.textMuted}
                  />
                  {tab.key === 'assignments' && pendingCount > 0 && (
                    <View style={styles.dotBadge} />
                  )}
                </View>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      <AssignmentModal
        visible={selectedAssignment !== null}
        assignment={selectedAssignment}
        settings={settings}
        onClose={() => setSelectedAssignment(null)}
        onUpdate={handleUpdateAssignment}
        onDelete={handleDeleteAssignment}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: TossDark.colors.bg,
  },
  screenArea: {
    flex: 1,
  },
  tabBarWrap: {
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderTopWidth: 1,
    borderTopColor: TossDark.colors.divider,
  },
  tabBar: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabIconWrap: {
    position: 'relative',
  },
  dotBadge: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: TossDark.colors.primary,
  },
  tabLabel: {
    fontSize: 11,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textMuted,
  },
  tabLabelActive: {
    color: TossDark.colors.textPrimary,
  },
});
