import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TossDark } from '../theme/tossDark';
import { AppSettings, Assignment, DraftLength, DraftTone } from '../types';
import { generateAssignmentDraft, refineAssignmentDraft } from '../services/geminiApi';
import { getDDay } from '../utils/dateUtils';
import { StatusBadge } from './StatusBadge';

interface AssignmentModalProps {
  visible: boolean;
  assignment: Assignment | null;
  settings: AppSettings;
  onClose: () => void;
  onUpdate: (updated: Assignment) => void;
  onDelete: (id: string) => void;
}

const TONE_OPTIONS: { value: DraftTone; label: string }[] = [
  { value: 'report', label: '보고서' },
  { value: 'reflection', label: '감상문' },
  { value: 'summary', label: '핵심요약' },
  { value: 'free', label: '자유서술' },
];

const LENGTH_OPTIONS: { value: DraftLength; label: string }[] = [
  { value: 'short', label: '짧게 (~350자)' },
  { value: 'medium', label: '보통 (~700자)' },
  { value: 'long', label: '자세히 (~1100자)' },
];

export function AssignmentModal({
  visible,
  assignment,
  settings,
  onClose,
  onUpdate,
  onDelete,
}: AssignmentModalProps) {
  const [tone, setTone] = useState<DraftTone>('reflection');
  const [length, setLength] = useState<DraftLength>('medium');
  const [personalNotes, setPersonalNotes] = useState('');
  const [draftText, setDraftText] = useState('');
  const [loading, setLoading] = useState(false);
  const [refining, setRefining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Mandatory Final Confirmation Gate State
  const [confirmSheetOpen, setConfirmSheetOpen] = useState(false);
  const [checkedReview, setCheckedReview] = useState(false);
  const [checkedApprove, setCheckedApprove] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState(false);

  useEffect(() => {
    if (assignment) {
      setDraftText(assignment.finalContent || assignment.aiDraft || '');
      setPersonalNotes('');
      setErrorMsg(null);
      setConfirmSheetOpen(false);
      setCheckedReview(false);
      setCheckedApprove(false);
      setCopiedBanner(false);
    }
  }, [assignment]);

  if (!assignment) return null;

  const dday = getDDay(assignment.dueDate);

  const handleGenerate = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const generated = await generateAssignmentDraft({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        assignment,
        tone,
        length,
        personalNotes,
      });
      setDraftText(generated);
      onUpdate({
        ...assignment,
        status: 'drafted',
        aiDraft: generated,
        updatedAt: new Date().toISOString(),
      });
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '초안 생성에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefine = async (instruction: string) => {
    if (!draftText.trim()) return;
    setErrorMsg(null);
    setRefining(true);
    try {
      const refined = await refineAssignmentDraft({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        currentDraft: draftText,
        instruction,
      });
      setDraftText(refined);
      onUpdate({
        ...assignment,
        status: 'drafted',
        aiDraft: refined,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '초안 수정에 실패했습니다.');
    } finally {
      setRefining(false);
    }
  };

  const handleOpenConfirmGate = () => {
    if (!draftText.trim()) {
      Alert.alert('초안이 비어 있어요', '먼저 Gemini로 초안을 생성하거나 내용을 작성해 주세요.');
      return;
    }
    setCheckedReview(false);
    setCheckedApprove(false);
    setConfirmSheetOpen(true);
  };

  const handleFinalApprove = async () => {
    if (!checkedReview || !checkedApprove) return;
    const nowIso = new Date().toISOString();
    onUpdate({
      ...assignment,
      status: 'confirmed',
      finalContent: draftText,
      confirmedAt: nowIso,
      updatedAt: nowIso,
    });
    await Clipboard.setStringAsync(draftText);
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setConfirmSheetOpen(false);
    setCopiedBanner(true);
  };

  const handleOpenRiro = () => {
    const targetUrl =
      assignment.riroUrl || settings.riroSchoolUrl || 'https://riroschool.kr';
    Linking.openURL(targetUrl).catch(() => {
      Alert.alert('열기 실패', '리로스쿨 주소를 확인해 주세요.');
    });
  };

  const handleDeletePress = () => {
    Alert.alert('과제 삭제', '이 과제를 목록에서 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          onDelete(assignment.id);
          onClose();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Minimalist Modal Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="close" size={24} color={TossDark.colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>과제 AI 작성 · 최종 확인</Text>
            <TouchableOpacity onPress={handleDeletePress} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="trash-outline" size={20} color={TossDark.colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Assignment Info Card */}
            <View style={styles.infoBox}>
              <View style={styles.badgeRow}>
                <StatusBadge label={assignment.subject} variant="primary" />
                <StatusBadge
                  label={dday.label}
                  variant={dday.isUrgent ? 'danger' : 'neutral'}
                />
                {assignment.status === 'confirmed' && (
                  <StatusBadge label="최종 확인 완료" variant="success" />
                )}
              </View>
              <Text style={styles.title}>{assignment.title}</Text>
              <Text style={styles.description}>{assignment.description}</Text>
            </View>

            {copiedBanner && (
              <View style={styles.successBanner}>
                <Ionicons name="checkmark-circle" size={20} color={TossDark.colors.success} />
                <View style={styles.flex}>
                  <Text style={styles.successTitle}>최종 확인 완료 · 클립보드에 복사됐어요</Text>
                  <Text style={styles.successSub}>
                    아래 버튼으로 리로스쿨을 열어 직접 붙여넣어 제출하세요.
                  </Text>
                </View>
              </View>
            )}

            {/* Gemini Options */}
            <Text style={styles.sectionLabel}>작성 형식</Text>
            <View style={styles.chipRow}>
              {TONE_OPTIONS.map((opt) => {
                const active = tone === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setTone(opt.value)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>분량</Text>
            <View style={styles.chipRow}>
              {LENGTH_OPTIONS.map((opt) => {
                const active = length === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setLength(opt.value)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>내 생각 / 꼭 넣을 키워드 (선택)</Text>
            <TextInput
              value={personalNotes}
              onChangeText={setPersonalNotes}
              placeholder="예: 수업 시간에 배운 윤동주 시인의 시와 연결해서 쓰고 싶어"
              placeholderTextColor={TossDark.colors.textMuted}
              style={styles.notesInput}
            />

            {/* Generate CTA */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleGenerate}
              disabled={loading || refining}
              style={[styles.generateBtn, (loading || refining) && styles.btnDisabled]}
            >
              {loading ? (
                <ActivityIndicator color={TossDark.colors.white} size="small" />
              ) : (
                <Ionicons name="sparkles" size={18} color={TossDark.colors.white} />
              )}
              <Text style={styles.generateBtnText}>
                {loading
                  ? 'Gemini가 초안을 쓰고 있어요...'
                  : draftText
                  ? 'Gemini로 초안 다시 작성'
                  : 'Gemini로 과제 초안 작성'}
              </Text>
            </TouchableOpacity>

            {errorMsg && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            {/* Editable Draft Area */}
            <View style={styles.draftHeaderRow}>
              <Text style={styles.sectionLabel}>초안 검토 · 직접 수정</Text>
              <Text style={styles.charCount}>공백 포함 {draftText.length}자</Text>
            </View>

            <TextInput
              value={draftText}
              onChangeText={(txt) => {
                setDraftText(txt);
                setCopiedBanner(false);
              }}
              multiline
              textAlignVertical="top"
              placeholder="Gemini로 초안을 생성하면 여기에 표시돼요. 최종 확인 전 자유롭게 수정할 수 있어요."
              placeholderTextColor={TossDark.colors.textMuted}
              style={styles.draftInput}
            />

            {/* Quick AI Refinements */}
            {draftText.length > 0 && (
              <View style={styles.refineRow}>
                {[
                  { label: '더 자연스럽게', cmd: '문장을 고등학생이 직접 쓴 것처럼 더 자연스럽고 담백하게 다듬어 주세요.' },
                  { label: '조금 더 짧게', cmd: '핵심은 유지하되 분량을 25% 정도 간결하게 줄여 주세요.' },
                  { label: '논리 보강', cmd: '근거와 예시를 한 가지 더 구체적으로 보강해 주세요.' },
                ].map((item) => (
                  <TouchableOpacity
                    key={item.label}
                    disabled={refining || loading}
                    onPress={() => handleRefine(item.cmd)}
                    style={styles.refineChip}
                  >
                    <Text style={styles.refineChipText}>
                      {refining ? '다듬는 중...' : `✨ ${item.label}`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>

          {/* Sticky Bottom Action Bar */}
          <View style={styles.bottomBar}>
            {assignment.status === 'confirmed' && (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={handleOpenRiro}
                style={styles.secondaryActionBtn}
              >
                <Ionicons name="open-outline" size={18} color={TossDark.colors.textPrimary} />
                <Text style={styles.secondaryActionText}>리로스쿨 열기</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleOpenConfirmGate}
              style={[styles.primaryActionBtn, !draftText.trim() && styles.btnDisabled]}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color={TossDark.colors.white} />
              <Text style={styles.primaryActionText}>최종 확인 후 확정하기</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>

        {/* Mandatory Final Confirmation Modal */}
        <Modal
          visible={confirmSheetOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setConfirmSheetOpen(false)}
        >
          <View style={styles.overlay}>
            <View style={styles.confirmCard}>
              <View style={styles.confirmIconWrap}>
                <Ionicons name="shield-checkmark" size={26} color={TossDark.colors.primary} />
              </View>
              <Text style={styles.confirmTitle}>제출 전 최종 확인이 필요해요</Text>
              <Text style={styles.confirmSub}>
                자동 제출은 하지 않아요. 아래 내용을 확인하고 승인하면 최종본으로 저장하고 클립보드에 복사해 드려요.
              </Text>

              <View style={styles.previewSnippet}>
                <Text style={styles.previewMeta}>
                  {assignment.subject} · 공백 포함 {draftText.length}자
                </Text>
                <Text numberOfLines={4} style={styles.previewText}>
                  {draftText}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setCheckedReview((v) => !v)}
                style={styles.checkRow}
              >
                <Ionicons
                  name={checkedReview ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={checkedReview ? TossDark.colors.primary : TossDark.colors.textMuted}
                />
                <Text style={styles.checkLabel}>
                  AI가 작성한 초안을 직접 읽고 사실관계와 표현을 확인·수정했어요.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setCheckedApprove((v) => !v)}
                style={styles.checkRow}
              >
                <Ionicons
                  name={checkedApprove ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={checkedApprove ? TossDark.colors.primary : TossDark.colors.textMuted}
                />
                <Text style={styles.checkLabel}>
                  최종본으로 확정하고 리로스쿨 제출용으로 복사할게요.
                </Text>
              </TouchableOpacity>

              <View style={styles.confirmBtnRow}>
                <TouchableOpacity
                  onPress={() => setConfirmSheetOpen(false)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>다시 수정</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={!checkedReview || !checkedApprove}
                  onPress={handleFinalApprove}
                  style={[
                    styles.approveBtn,
                    (!checkedReview || !checkedApprove) && styles.btnDisabled,
                  ]}
                >
                  <Text style={styles.approveBtnText}>최종 승인 · 복사</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TossDark.colors.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: TossDark.colors.divider,
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  iconBtn: { padding: 4 },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  infoBox: {
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.lg,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 19,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    marginBottom: 8,
    lineHeight: 26,
  },
  description: {
    fontSize: 14,
    color: TossDark.colors.textSecondary,
    lineHeight: 21,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: TossDark.colors.successSoft,
    borderRadius: TossDark.radius.md,
    padding: 14,
    marginBottom: 18,
  },
  successTitle: {
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.success,
  },
  successSub: {
    fontSize: 12,
    color: TossDark.colors.textSecondary,
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
    marginBottom: 8,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: TossDark.radius.pill,
    backgroundColor: TossDark.colors.surface,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  chipActive: {
    backgroundColor: TossDark.colors.primarySoft,
    borderColor: TossDark.colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textSecondary,
  },
  chipTextActive: {
    color: TossDark.colors.primary,
  },
  notesInput: {
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    marginBottom: 16,
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TossDark.colors.primary,
    borderRadius: TossDark.radius.md,
    paddingVertical: 15,
    marginBottom: 18,
  },
  generateBtnText: {
    color: TossDark.colors.white,
    fontSize: 15,
    fontFamily: TossDark.fonts.bold,
  },
  errorBox: {
    backgroundColor: TossDark.colors.dangerSoft,
    borderRadius: TossDark.radius.md,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: TossDark.colors.danger,
    fontSize: 13,
    lineHeight: 19,
  },
  draftHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  charCount: {
    fontSize: 12,
    color: TossDark.colors.textMuted,
  },
  draftInput: {
    minHeight: 220,
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.lg,
    padding: 16,
    color: TossDark.colors.textPrimary,
    fontSize: 15,
    lineHeight: 24,
    borderWidth: 1,
    borderColor: TossDark.colors.border,
  },
  refineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  refineChip: {
    backgroundColor: TossDark.colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: TossDark.radius.pill,
  },
  refineChipText: {
    color: TossDark.colors.textSecondary,
    fontSize: 12,
    fontFamily: TossDark.fonts.semiBold,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: TossDark.colors.divider,
    backgroundColor: TossDark.colors.bg,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TossDark.colors.surfaceElevated,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  secondaryActionText: {
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TossDark.colors.primary,
    borderRadius: TossDark.radius.md,
    paddingVertical: 15,
  },
  primaryActionText: {
    color: TossDark.colors.white,
    fontSize: 15,
    fontFamily: TossDark.fonts.bold,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  confirmCard: {
    backgroundColor: TossDark.colors.surface,
    borderRadius: TossDark.radius.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: TossDark.colors.border,
  },
  confirmIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: TossDark.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  confirmTitle: {
    fontSize: 19,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
    marginBottom: 6,
  },
  confirmSub: {
    fontSize: 13,
    color: TossDark.colors.textTertiary,
    lineHeight: 19,
    marginBottom: 16,
  },
  previewSnippet: {
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  previewMeta: {
    fontSize: 12,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.primary,
    marginBottom: 6,
  },
  previewText: {
    fontSize: 13,
    color: TossDark.colors.textSecondary,
    lineHeight: 19,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  checkLabel: {
    flex: 1,
    fontSize: 13,
    color: TossDark.colors.textPrimary,
    lineHeight: 19,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: TossDark.colors.surfaceElevated,
    borderRadius: TossDark.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: TossDark.colors.textSecondary,
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
  },
  approveBtn: {
    flex: 1.5,
    backgroundColor: TossDark.colors.primary,
    borderRadius: TossDark.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  approveBtnText: {
    color: TossDark.colors.white,
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
  },
});
