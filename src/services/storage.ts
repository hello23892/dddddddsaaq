import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { AppSettings, Assignment } from '../types';
import { DEMO_SCHOOL, getDemoAssignments } from '../data/demoData';

const SETTINGS_KEY = '@riro_today_settings_v1';
const ASSIGNMENTS_KEY = '@riro_today_assignments_v1';
const GEMINI_KEY_SECURE = 'riro_today_gemini_api_key';
const RIRO_PW_SECURE = 'riro_today_riro_password';

export const DEFAULT_SETTINGS: AppSettings = {
  school: DEMO_SCHOOL,
  grade: 2,
  classNum: 3,
  neisApiKey: '',
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  riroSchoolUrl: 'https://daewonms.riroschool.kr',
  riroBridgeUrl: '',
  riroUserType: '1',
  riroStudentId: '',
  riroPassword: '',
  riroConnected: false,
  demoMode: true,
};

async function saveSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(`@sec_${key}`, value);
    return;
  }
  try {
    if (!value) {
      await SecureStore.deleteItemAsync(key);
    } else {
      await SecureStore.setItemAsync(key, value);
    }
  } catch {
    await AsyncStorage.setItem(`@sec_${key}`, value);
  }
}

async function readSecret(key: string): Promise<string> {
  if (Platform.OS === 'web') {
    return (await AsyncStorage.getItem(`@sec_${key}`)) ?? '';
  }
  try {
    return (await SecureStore.getItemAsync(key)) ?? '';
  } catch {
    return (await AsyncStorage.getItem(`@sec_${key}`)) ?? '';
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    const [geminiApiKey, riroPassword] = await Promise.all([
      readSecret(GEMINI_KEY_SECURE),
      readSecret(RIRO_PW_SECURE),
    ]);
    if (!raw) {
      return { ...DEFAULT_SETTINGS, geminiApiKey, riroPassword };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validModels = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-neon'];
    const safeModel = validModels.includes(parsed.geminiModel ?? '')
      ? parsed.geminiModel!
      : 'gemini-3.8-flash';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      riroSchoolUrl: parsed.riroSchoolUrl || DEFAULT_SETTINGS.riroSchoolUrl,
      geminiModel: safeModel,
      geminiApiKey: geminiApiKey || parsed.geminiApiKey || '',
      riroPassword: riroPassword || '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const { geminiApiKey, riroPassword, ...nonSensitive } = settings;
  await Promise.all([
    saveSecret(GEMINI_KEY_SECURE, geminiApiKey),
    saveSecret(RIRO_PW_SECURE, riroPassword),
  ]);
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(nonSensitive));
}

export async function loadAssignments(): Promise<Assignment[]> {
  try {
    const raw = await AsyncStorage.getItem(ASSIGNMENTS_KEY);
    if (!raw) {
      const initial = getDemoAssignments();
      await AsyncStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as Assignment[];
  } catch {
    return getDemoAssignments();
  }
}

export async function saveAssignments(assignments: Assignment[]): Promise<void> {
  await AsyncStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(assignments));
}
