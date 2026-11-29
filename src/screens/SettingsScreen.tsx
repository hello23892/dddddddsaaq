import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { TossDark } from '../theme/tossDark';
import { AppSettings, GeminiModelId, RiroUserType, SchoolInfo } from '../types';
import { TossCard } from '../components/TossCard';
import { StatusBadge } from '../components/StatusBadge';
import { searchSchools } from '../services/neisApi';
import { testGeminiConnection } from '../services/geminiApi';
import { loginRiroschool } from '../services/riroschoolApi';

const RIRO_USER_TYPES: { value: RiroUserType; label: string }[] = [
  { value: '1', label: '학생' },
  { value: '2', label: '학부모' },
  { value: '3', label: '교사' },
];

const GEMINI_MODELS: { id: GeminiModelId; label: string; desc: string }[] = [
  { id: 'gemini-3.8-flash', label: '3.8 Flash', desc: '빠르고 가벼움' },
  { id: 'gemini-4-hydrogen', label: 'Hydrogen', desc: '균형 · 고품질' },
  { id: 'gemini-4-neon', label: 'Neon', desc: '최고 추론 성능' },
];

interface SettingsScreenProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
}

export function SettingsScreen({ settings, onSaveSettings }: SettingsScreenProps) {
  const [schoolQuery, setSchoolQuery] = useState('');
  const [schoolResults, setSchoolResults] = useState<SchoolInfo[]>([]);
  const [searching, setSearching] = useState(false);

  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [neisKey, setNeisKey] = useState(settings.neisApiKey);
  const [riroSchoolUrl, setRiroSchoolUrl] = useState(
    settings.riroSchoolUrl || 'https://daewonms.riroschool.kr'
  );
  const [riroBridgeUrl, setRiroBridgeUrl] = useState(settings.riroBridgeUrl);
  const [riroUserType, setRiroUserType] = useState<RiroUserType>(settings.riroUserType || '1');
  const [riroId, setRiroId] = useState(settings.riroStudentId);
  const [riroPw, setRiroPw] = useState(settings.riroPassword);
  const [showRiroPw, setShowRiroPw] = useState(false);
  const [loggingInRiro, setLoggingInRiro] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);

  const handleSchoolSearch = async () => {
    if (!schoolQuery.trim()) return;
    setSearching(true);
    try {
      const results = await searchSchools(schoolQuery, neisKey);
      setSchoolResults(results);
      if (results.length === 0) {
        Alert.alert('검색 결과 없음', '학교 이름을 정확히 입력해 보세요 (예: 서울고).');
      }
    } catch (err) {
      Alert.alert(
        '학교 검색 오류',
        err instanceof Error ? err.message : '네트워크 연결을 확인해 주세요.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSchool = (school: SchoolInfo) => {
    onSaveSettings({
      ...settings,
      school,
      demoMode: false,
    });
    setSchoolResults([]);
    setSchoolQuery('');
    Alert.alert('학교 설정 완료', `${school.schoolName}의 실제 급식·학사일정·시간표로 전환했어요.`);
  };

  const handleStepGrade = (delta: number) => {
    const next = Math.min(6, Math.max(1, settings.grade + delta));
    onSaveSettings({ ...settings, grade: next });
  };

  const handleStepClass = (delta: number) => {
    const next = Math.min(20, Math.max(1, settings.classNum + delta));
    onSaveSettings({ ...settings, classNum: next });
  };

  const handleSaveKeys = () => {
    onSaveSettings({
      ...settings,
      geminiApiKey: geminiKey.trim(),
      neisApiKey: neisKey.trim(),
      riroSchoolUrl: riroSchoolUrl.trim() || 'https://daewonms.riroschool.kr',
      riroBridgeUrl: riroBridgeUrl.trim(),
      riroUserType,
      riroStudentId: riroId.trim(),
      riroPassword: riroPw,
    });
    Alert.alert('저장 완료', '설정이 안전하게 기기에 저장되었어요.');
  };

  const handleRiroLogin = async () => {
    if (!riroId.trim() || !riroPw) {
      Alert.alert('입력 확인', '리로스쿨 아이디(또는 이메일)와 비밀번호를 입력해 주세요.');
      return;
    }
    setLoggingInRiro(true);
    try {
      const cleanUrl = riroSchoolUrl.trim() || 'https://daewonms.riroschool.kr';
      const result = await loginRiroschool({
        riroSchoolUrl: cleanUrl,
        id: riroId.trim(),
        pw: riroPw,
        userType: riroUserType,
        bridgeUrl: riroBridgeUrl.trim() || undefined,
      });
      onSaveSettings({
        ...settings,
        riroSchoolUrl: cleanUrl,
        riroBridgeUrl: riroBridgeUrl.trim(),
        riroUserType,
        riroStudentId: riroId.trim(),
        riroPassword: riroPw,
        riroConnected: true,
      });
      Alert.alert('리로스쿨 연동 성공', result.message);
    } catch (err) {
      Alert.alert(
        '리로스쿨 로그인 실패',
        err instanceof Error ? err.message : '아이디와 비밀번호를 확인해 주세요.'
      );
    } finally {
      setLoggingInRiro(false);
    }
  };

  const handleOpenRiroWebSignin = () => {
    const base = (riroSchoolUrl.trim() || 'https://daewonms.riroschool.kr')
      .replace(/\/user\.php.*$/i, '')
      .replace(/\/+$/, '');
    Linking.openURL(`${base}/user.php?action=signin`).catch(() => {
      Alert.alert('열기 실패', '리로스쿨 로그인 페이지를 열 수 없어요.');
    });
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    try {
      const reply = await testGeminiConnection(geminiKey.trim(), settings.geminiModel);
      onSaveSettings({ ...settings, geminiApiKey: geminiKey.trim() });
      Alert.alert('Gemini 연결 성공', reply);
    } catch (err) {
      Alert.alert(
        'Gemini 연결 실패',
        err instanceof Error ? err.message : 'API 키를 다시 확인해 주세요.'
      );
    } finally {
      setTestingGemini(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>설정</Text>

      {/* Demo Mode Toggle */}
      <TossCard style={styles.cardGap}>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>데모 모드</Text>
            <Text style={styles.cardSub}>
              학교 검색 전 샘플 시간표·급식으로 화면을 미리 볼 수 있어요
            </Text>
          </View>
          <Switch
            value={settings.demoMode}
            onValueChange={(v) => onSaveSettings({ ...settings, demoMode: v })}
            trackColor={{ false: TossDark.colors.border, true: TossDark.colors.primary }}
            thumbColor={TossDark.colors.white}
          />
        </View>
      </TossCard>

      {/* School Search (NEIS) */}
      <TossCard style={styles.cardGap}>
        <Text style={styles.cardTitle}>내 학교 (NEIS 실시간 연동)</Text>
        <Text style={styles.cardSub}>
          현재 설정: {settings.school?.schoolName ?? '미설정'} ({settings.grade}학년{' '}
          {settings.classNum}반)
        </Text>

        <View style={styles.searchRow}>
          <TextInput
            value={schoolQuery}
            onChangeText={setSchoolQuery}
            onSubmitEditing={handleSchoolSearch}
            placeholder="학교 이름 검색 (예: 서울고등학교)"
            placeholderTextColor={TossDark.colors.textMuted}
            style={styles.searchInput}
          />
          <TouchableOpacity
            onPress={handleSchoolSearch}
            disabled={searching}
            style={styles.searchBtn}
          >
            {searching ? (
              <ActivityIndicator size="small" color={TossDark.colors.white} />
            ) : (
              <Ionicons name="search" size={18} color={TossDark.colors.white} />
            )}
          </TouchableOpacity>
        </View>

        {schoolResults.length > 0 && (
          <View style={styles.resultsBox}>
            {schoolResults.slice(0, 6).map((s) => (
              <TouchableOpacity
                key={`${s.officeCode}-${s.schoolCode}`}
                onPress={() => handleSelectSchool(s)}
                style={styles.resultItem}
              >
                <Text style={styles.resultName}>{s.schoolName}</Text>
                <Text style={styles.resultAddr}>{s.address}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.stepperGrid}>
          <View style={styles.stepperBox}>
            <Text style={styles.stepperLabel}>학년</Text>
            <View style={styles.stepperControls}>
              <TouchableOpacity onPress={() => handleStepGrade(-1)} style={styles.stepBtn}>
                <Text style={styles.stepBtnText}>-</Text>
              </TouchableOpacity>
              <Text style={styles.stepValue}>{settings.grade}</Text>
              <TouchableOpacity onPress={() => handleStepGrade(1)} style={styles.stepBtn}>
                <Text style={styles.stepBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.stepperBox}>
            <Text style={styles.stepperLabel}>반</Text>
            <View style={styles.stepperControls}>
              <TouchableOpacity onPress={() => handleStepClass(-1)} style={styles.stepBtn}>
                <Text style={styles.stepBtnText}>-</Text>
              </TouchableOpacity>
              <Text style={styles.stepValue}>{settings.classNum}</Text>
              <TouchableOpacity onPress={() => handleStepClass(1)} style={styles.stepBtn}>
                <Text style={styles.stepBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TossCard>

      {/* Gemini API Config */}
      <TossCard style={styles.cardGap}>
        <Text style={styles.cardTitle}>Gemini API 설정</Text>
        <Text style={styles.cardSub}>
          API 키를 입력하고 사용할 모델(3.8 Flash / Hydrogen / Neon)을 선택하세요.
        </Text>

        <Text style={styles.fieldLabel}>Gemini API 키</Text>
        <View style={styles.keyInputRow}>
          <TextInput
            value={geminiKey}
            onChangeText={setGeminiKey}
            secureTextEntry={!showGeminiKey}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="AIzaSy... (API 키 입력)"
            placeholderTextColor={TossDark.colors.textMuted}
            style={styles.keyInput}
          />
          <TouchableOpacity
            onPress={() => setShowGeminiKey((v) => !v)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={showGeminiKey ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={TossDark.colors.textSecondary}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.fieldLabel}>모델 선택</Text>
        <View style={styles.modelRow}>
          {GEMINI_MODELS.map((m) => {
            const active = settings.geminiModel === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => onSaveSettings({ ...settings, geminiModel: m.id })}
                style={[styles.modelChip, active && styles.modelChipActive]}
              >
                <Text style={[styles.modelChipText, active && styles.modelChipTextActive]}>
                  {m.label}
                </Text>
                <Text style={[styles.modelChipSub, active && styles.modelChipSubActive]}>
                  {m.desc}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={handleTestGemini}
          disabled={testingGemini}
          style={styles.outlineBtn}
        >
          {testingGemini ? (
            <ActivityIndicator size="small" color={TossDark.colors.primary} />
          ) : (
            <Ionicons name="sparkles" size={16} color={TossDark.colors.primary} />
          )}
          <Text style={styles.outlineBtnText}>
            {GEMINI_MODELS.find((m) => m.id === settings.geminiModel)?.label ?? '3.8 Flash'} 연결 테스트
          </Text>
        </TouchableOpacity>
      </TossCard>

      {/* Riroschool Account Login */}
      <TossCard style={styles.cardGap}>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>리로스쿨 계정 로그인</Text>
            <Text style={styles.cardSub}>
              입력한 비밀번호는 내 기기 암호화 저장소(SecureStore)에만 보관돼요.
            </Text>
          </View>
          <StatusBadge
            label={settings.riroConnected ? '연동됨' : '미연동'}
            variant={settings.riroConnected ? 'success' : 'neutral'}
          />
        </View>

        <Text style={styles.fieldLabel}>학교 리로스쿨 주소</Text>
        <TextInput
          value={riroSchoolUrl}
          onChangeText={setRiroSchoolUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://daewonms.riroschool.kr"
          placeholderTextColor={TossDark.colors.textMuted}
          style={styles.input}
        />

        <Text style={styles.fieldLabel}>회원 유형</Text>
        <View style={styles.modelRow}>
          {RIRO_USER_TYPES.map((t) => {
            const active = riroUserType === t.value;
            return (
              <TouchableOpacity
                key={t.value}
                onPress={() => setRiroUserType(t.value)}
                style={[styles.modelChip, active && styles.modelChipActive]}
              >
                <Text style={[styles.modelChipText, active && styles.modelChipTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.fieldLabel}>아이디 (통합가입 회원은 이메일 입력)</Text>
        <TextInput
          value={riroId}
          onChangeText={setRiroId}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="아이디 또는 이메일"
          placeholderTextColor={TossDark.colors.textMuted}
          style={styles.input}
        />

        <Text style={styles.fieldLabel}>비밀번호</Text>
        <View style={styles.keyInputRow}>
          <TextInput
            value={riroPw}
            onChangeText={setRiroPw}
            secureTextEntry={!showRiroPw}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="리로스쿨 비밀번호"
            placeholderTextColor={TossDark.colors.textMuted}
            style={styles.keyInput}
          />
          <TouchableOpacity
            onPress={() => setShowRiroPw((v) => !v)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={showRiroPw ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={TossDark.colors.textSecondary}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={handleRiroLogin}
          disabled={loggingInRiro}
          style={styles.saveBtn}
        >
          {loggingInRiro ? (
            <ActivityIndicator size="small" color={TossDark.colors.white} />
          ) : (
            <Text style={styles.saveBtnText}>리로스쿨 로그인 · 연동하기</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={handleOpenRiroWebSignin} style={styles.outlineBtn}>
          <Ionicons name="open-outline" size={16} color={TossDark.colors.primary} />
          <Text style={styles.outlineBtnText}>웹 로그인 창 바로 열기</Text>
        </TouchableOpacity>
      </TossCard>

      {/* Optional Bridge & NEIS Key */}
      <TossCard style={styles.cardGap}>
        <Text style={styles.cardTitle}>추가 연동 설정 (선택)</Text>

        <Text style={styles.fieldLabel}>로컬 리로스쿨 브릿지 주소 (웹/PWA 사용 시)</Text>
        <TextInput
          value={riroBridgeUrl}
          onChangeText={setRiroBridgeUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="http://192.168.0.10:4000"
          placeholderTextColor={TossDark.colors.textMuted}
          style={styles.input}
        />

        <Text style={styles.fieldLabel}>NEIS 오픈 API 키 (선택 · open.neis.go.kr 무료 발급)</Text>
        <TextInput
          value={neisKey}
          onChangeText={setNeisKey}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="비워두어도 기본 조회 가능"
          placeholderTextColor={TossDark.colors.textMuted}
          style={styles.input}
        />

        <TouchableOpacity onPress={handleSaveKeys} style={styles.saveBtn}>
          <Text style={styles.saveBtnText}>전체 설정 저장하기</Text>
        </TouchableOpacity>
      </TossCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TossDark.colors.bg },
  flex: { flex: 1 },
  content: { padding: 20, paddingBottom: 42 },
  title: {
    fontSize: 24,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  cardGap: { marginBottom: 14 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  cardSub: {
    fontSize: 13,
    fontFamily: TossDark.fonts.regular,
    color: TossDark.colors.textTertiary,
    marginTop: 4,
    lineHeight: 19,
  },
  keyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  keyInput: {
    flex: 1,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: TossDark.colors.textPrimary,
    fontFamily: TossDark.fonts.regular,
    fontSize: 14,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  searchInput: {
    flex: 1,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  searchBtn: {
    width: 44,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultsBox: {
    marginTop: 10,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    overflow: 'hidden',
  },
  resultItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: TossDark.colors.divider,
  },
  resultName: {
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  resultAddr: {
    fontSize: 12,
    color: TossDark.colors.textMuted,
    marginTop: 2,
  },
  stepperGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  stepperBox: {
    flex: 1,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
  },
  stepperLabel: {
    fontSize: 12,
    color: TossDark.colors.textTertiary,
    marginBottom: 8,
    fontFamily: TossDark.fonts.semiBold,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: TossDark.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 18,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  stepValue: {
    fontSize: 17,
    fontFamily: TossDark.fonts.extraBold,
    color: TossDark.colors.textPrimary,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: TossDark.fonts.semiBold,
    color: TossDark.colors.textTertiary,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderRadius: TossDark.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: TossDark.colors.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    marginTop: 8,
  },
  modelRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  modelChip: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: TossDark.colors.divider,
    alignItems: 'center',
  },
  modelChipActive: {
    backgroundColor: TossDark.colors.primarySoft,
    borderColor: TossDark.colors.primary,
  },
  modelChipText: {
    fontSize: 13,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.textPrimary,
  },
  modelChipTextActive: {
    color: TossDark.colors.primary,
  },
  modelChipSub: {
    fontSize: 10,
    fontFamily: TossDark.fonts.regular,
    color: TossDark.colors.textMuted,
    marginTop: 3,
  },
  modelChipSubActive: {
    color: TossDark.colors.primary,
  },
  outlineBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: TossDark.radius.md,
    backgroundColor: TossDark.colors.primarySoft,
  },
  outlineBtnText: {
    fontSize: 14,
    fontFamily: TossDark.fonts.bold,
    color: TossDark.colors.primary,
  },
  saveBtn: {
    marginTop: 16,
    backgroundColor: TossDark.colors.primary,
    borderRadius: TossDark.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: {
    color: TossDark.colors.white,
    fontSize: 15,
    fontFamily: TossDark.fonts.bold,
  },
});
