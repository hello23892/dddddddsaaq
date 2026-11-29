import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TossDark } from '../theme/tossDark';
import { AppSettings, Assignment, AssignmentStatus } from '../types';
import { TossCard } from '../components/TossCard';
import { StatusBadge } from '../components/StatusBadge';
import { parseRiroNoticeToAssignment } from '../services/geminiApi';
import { syncRiroschool } from '../services/riroschoolApi';
import { getDDay, toISODate } from '../utils/dateUtils';

interface AssignmentsScreenProps {
  settings: AppSettings;
  assignments: Assignment[];
  onSelectAssignment: (assignment: Assignment) => void;
  onAddAssignment: (assignment: Assignment) => void;
  onMergeSyncedAssignments: (synced: Assignment[]) => void;
}

const STATUS_FILTERS: { value: 'all' | AssignmentStatus; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'pending', label: '대기중' },
  { value: 'drafted', label: '초안 작성됨' },
  { value: 'confirmed', label: '확인 완료' },
];

export function AssignmentsScreen({
  settings,
  assignments,
  onSelectAssignment,
  onAddAssignment,
  onMergeSyncedAssignments,
}: AssignmentsScreenProps) {
  const [filter, setFilter] = useState<'all' | AssignmentStatus>('all');
  const [syncing, setSyncing] = useState(false);

  // Add / Paste Riroschool Notice Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [pasteMode, setPasteMode] = useState(true);
  const [rawNotice, setRawNotice] = useState('');
  const [parsing, setParsing] = useState(false);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(toISODate());

  const filtered = assignments.filter((a) =>
    filter === 'all' ? true : a.status === filter
  );

  const handleRiroSync = async () => {
    if (!settings.riroStudentId.trim() || !settings.riroPassword) {
      Alert.alert(
        '리로스쿨 로그인 필요',
        '설정 탭의 [리로스쿨 계정 로그인]에 아이디(이메일)와 비밀번호를 먼저 입력해 주세요.'
      );
      return;
    }
    setSyncing(true);
    try {
      const res = await syncRiroschool({
        riroSchoolUrl: settings.riroSchoolUrl || 'https://daewonms.riroschool.kr',
        id: settings.riroStudentId,
        pw: settings.riroPassword,
        userType: settings.riroUserType || '1',
        bridgeUrl: settings.riroBridgeUrl || undefined,
      });
      onMergeSyncedAssignments(res.assignments);
      Alert.alert(
        '리로스쿨 동기화 완료',
        res.assignments.length > 0
          ? `리로스쿨에서 항목 ${res.assignments.length}개를 불러왔어요.`
          : '로그인은 완료됐지만 새 과제 항목을 찾지 못했어요. + 버튼으로 공지를 붙여넣어 추가할 수도 있어요.'
      );
    } catch (err) {
      Alert.alert(
        '동기화 실패',
        err instanceof Error ? err.message : '리로스쿨에 연결할 수 없어요.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleParseWithGemini = async () => {
    if (!rawNotice.trim()) return;
    setParsing(true);
    try {
      const extracted = await parseRiroNoticeToAssignment({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        rawNoticeText: rawNotice,
      });
      setSubject(extracted.subject);
      setTitle(extracted.title);
      setDescription(extracted.description);
      setDueDate(extracted.dueDate);
      setPasteMode(false);
    } catch (err) {
      Alert.alert(
        '자동 분석 실패',
        err instanceof Error ? err.message : 'Gemini API 키를 확인해 주세요.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleCreateManual = () => {
    if (!title.trim()) {
      Alert.alert('제목을 입력해 주세요', '과제 제목은 필수 항목이에요.');
      return;
    }
    const newItem: Assignment = {
      id: `manual-${Date.now()}`,
      source: 'riroschool',
      subject: subject.trim() || '일반',
      title: title.trim(),
      description: description.trim() || title.trim(),
      dueDate: dueDate.trim() || toISODate(),
      riroUrl: settings.riroSchoolUrl || 'https://riroschool.kr',
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
    onAddAssignment(newItem);
    setRawNotice('');
    setSubject('');
    setTitle('');
    setDescription('');
    setAddModalOpen(false);
    onSelectAssignment(newItem);
  };

  const statusMeta = (status: AssignmentStatus) => {
    if (status === 'confirmed') return { label: '최종 확인 완료', variant: 'success' as const };
    if (status === 'drafted') return { label: 'AI 초안 · 확인 대기', variant: 'ai' as const };
    return { label: '초안 작성 전', variant: 'neutral' as const };
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.title}>과제 AI</Text>
            <Text style={styles.subtitle}>Gemini가 초안을 쓰고, 내 확인 후 확정해요</Text>
          </View>
          <View style={styles.headerBtns}>
            <TouchableOpacity
              onPress={handleRiroSync}
              disabled={syncing}
              style={styles.iconActionBtn}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={TossDark.colors.primary} />
              ) : (
                <Ionicons name="sync-outline" size={20} color={TossDark.colors.textPrimary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAddModalOpen(true)}
              style={styles.addBtn}
            >
              <Ionicons name="add" size={22} color={TossDark.colors.white} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((f) => {
            const active = filter === f.value;
            return (
              <TouchableOpacity
                key={f.value}
                onPress={() => setFilter(f.value)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length > 0 ? (
          filtered.map((item) => {
            const dday = getDDay(item.dueDate);
            const meta = statusMeta(item.status);
            return (
              <TossCard
                key={item.id}
                style={styles.assignCard}
                onPress={() => onSelectAssignment(item)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.badgeGroup}>
                    <StatusBadge label={item.subject} variant="primary" />
                    <StatusBadge label={meta.label} variant={meta.variant} />
                  </View>
                  <StatusBadge
                    label={dday.label}
                    variant={
                      item.status === 'confirmed'
                        ? 'neutral'
                        : dday.isUrgent
                        ? 'danger'
                        : 'warning'
                    }
                  />
                </View>

                <Text style={styles.assignTitle}>{item.title}</Text>
                <Text numberOfLines={2} style={styles.assignDesc}>
                  {item.description}
                </Text>

                <View style={styles.cardFooter}>
                  <View style={styles.footerHint}>
                    <Ionicons
                      name={item.status === 'confirmed' ? 'checkmark-done' : 'sparkles'}
                      size={14}
                      color={
                        item.status === 'confirmed'
                          ? TossDark.colors.success
                          : TossDark.colors.primary
                      }
                    />
                    <Text
                      style={[
                        styles.footerHintText,
                        item.status === 'confirmed' && { color: TossDark.colors.success },
                      ]}
                    >
                      {item.status === 'confirmed'
                        ? '최종 확인됨 · 눌러서 복사/제출'
                        : item.status === 'drafted'
                        ? '초안 검토 및 최종 확인하기'
                        : 'Gemini로 자동 초안 작성하기'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={TossDark.colors.textMuted} />
                </View>
              </TossCard>
            );
          })
        ) : (
          <TossCard style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>표시할 과제가 없어요</Text>
            <Text style={styles.emptySub}>
              오른쪽 위 + 버튼을 눌러 리로스쿨 과제를 추가하거나 공지를 붙여넣어 보세요.
            </Text>
          </TossCard>
        )}
      </ScrollView>

      {/* Add Assignment / Paste Riro Notice Modal */}
      <Modal
        visible={addModalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setAddModalOpen(false)}>
              <Ionicons name="close" size={24} color={TossDark.colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>리로스쿨 과제 추가</Text>
            <View style={{ width: 24 }} />
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            <View style={styles.modeSwitch}>
              <TouchableOpacity
                onPress={() => setPasteMode(true)}
                style={[styles.modeBtn, pasteMode && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, pasteMode && styles.modeTextActive]}>
                  ✨ 공지 붙여넣기 (AI 자동 추출)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPasteMode(false)}
                style={[styles.modeBtn, !pasteMode && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, !pasteMode && styles.modeTextActive]}>
                  직접 입력
                </Text>
              </TouchableOpacity>
            </View>

            {pasteMode ? (
              <>
                <Text style={styles.fieldLabel}>
                  리로스쿨 과제 안내나 공지 글을 그대로 붙여넣어 주세요
                </Text>
                <TextInput
                  value={rawNotice}
                  onChangeText={setRawNotice}
                  multiline
                  textAlignVertical="top"
                  placeholder="예: [2학년 국어] 이번 주 금요일까지 현대시 감상문 600자 작성 후 리로스쿨 포트폴리오에 제출..."
                  placeholderTextColor={TossDark.colors.textMuted}
                  style={styles.pasteBox}
                />
                <TouchableOpacity
                  onPress={handleParseWithGemini}
                  disabled={parsing || !rawNotice.trim()}
                  style={[
                    styles.primaryBtn,
                    (!rawNotice.trim() || parsing) && { opacity: 0.45 },
                  ]}
                >
                  {parsing ? (
                    <ActivityIndicator color={TossDark.colors.white} size="small" />
                  ) : (
                    <Ionicons name="sparkles" size={18} color={TossDark.colors.white} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {parsing ? 'Gemini가 분석하고 있어요...' : '과목·마감일 자동 추출하기'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.fieldLabel}>과목</Text>
                <TextInput
                  value={subject}
                  onChangeText={setSubject}
                  placeholder="예: 문학, 정보, 물리학Ⅰ"
                  placeholderTextColor={TossDark.colors.textMuted}
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>과제 제목</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="예: 현대시 감상문 작성"
                  placeholderTextColor={TossDark.colors.textMuted}
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>마감일 (YYYY-MM-DD)</Text>
                <TextInput
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="2026-12-03"
                  placeholderTextColor={TossDark.colors.textMuted}
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>과제 요구사항</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  textAlignVertical="top"
                  placeholder="분량, 포함할 내용, 평가 기준 등을 적어 주세요"
                  placeholderTextColor={TossDark.colors.textMuted}
                  style={styles.descInput}
                />

                <TouchableOpacity onPress={handleCreateManual} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>과제 추가하고 AI 초안 쓰기</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TossDark.colors.bg },
  flex: { flex: 1 },
  header: {
    paddingTop: 18,
    paddingBottom: 10,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    marginTop: 3,
  },
  headerBtns: { flexDirection: 'row', gap: 8 },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TossDark.colors.surface,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TossDark.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: TossDark.radius.pill,
    backgroundColor: TossDark.colors.surface,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  filterChipActive: {
    backgroundColor: TossDark.colors.textPrimary,
    borderColor: TossDark.colors.textPrimary,
  },
  filterText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textSecondary,
  },
  filterTextActive: {
    color: TossDark.colors.bg,
  },
  listContent: {
    padding: 20,
    paddingTop: 8,
    paddingBottom: 36,
    gap: 12,
  },
  assignCard: { padding: 18 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  assignTitle: {
    fontSize: 17,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    marginBottom: 6,
    lineHeight: 23,
  },
  assignDesc: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    lineHeight: 19,
  },
  cardFooter: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: TossDark.colors.divider,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerHintText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.primary,
  },
  emptyCard: { alignItems: 'center', paddingVertical: 32 },
  emptyTitle: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalSafe: { flex: 1, backgroundColor: TossDark.colors.bg },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: TossDark.colors.divider,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  modalBody: { padding: 20, paddingBottom: 40 },
  modeSwitch: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.surface,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  modeBtnActive: {
    backgroundColor: TossDark.colors.primarySoft,
    borderColor: TossDark.colors.primary,
  },
  modeText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textSecondary,
  },
  modeTextActive: {
    color: TossDark.colors.primary,
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
    marginBottom: 8,
    marginTop: 4,
  },
  pasteBox: {
    minHeight: 170,
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.lg,
    padding: 16,
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    lineHeight: 21,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    marginBottom: 16,
  },
  input: {
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: TossDark.colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    marginBottom: 14,
  },
  descInput: {
    minHeight: 110,
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.md,
    padding: 14,
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    lineHeight: 21,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    marginBottom: 18,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TossDark.colors.primary,
    borderRadius: TossDark.radius.md,
    paddingVertical: 15,
  },
  primaryBtnText: {
    color: TossDark.colors.white,
    fontSize: 15,
    fontFamily: TossDark.fonts.bold,
  },
});
