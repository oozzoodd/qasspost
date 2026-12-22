// Принтер чеков на этом устройстве: какой выбран, ширина ленты, печатать ли сразу после оплаты.
// Сама печать — в нативном модуле modules/qasso-printer (только Android). В браузере, в Expo Go
// и в старых сборках модуля нет: supported === false, и приложение об этом говорит.
import { useSyncExternalStore } from 'react';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { load, save } from '@/lib/storage';
import type { Row } from '@/lib/receipt';
import type { StrKey } from '@/i18n/strings';

export type PaperWidth = 58 | 80;
export type PrinterSettings = { address: string | null; name: string | null; paper: PaperWidth; auto: boolean };
export type PairedDevice = { name: string; address: string; printer: boolean };

type Native = {
  state(): 'none' | 'off' | 'on';
  paired(): Promise<PairedDevice[]>;
  preview(rows: string, width: number): Promise<string>;
  print(address: string, rows: string, width: number, cut: boolean): Promise<void>;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('QassoPrinter') : null;
export const printerSupported = !!native;

// Ширина печати в точках: 58 мм — 384, 80 мм — 576
export const dotsOf = (paper: PaperWidth) => (paper === 80 ? 576 : 384);

// ---------- Настройки ----------
let settings: PrinterSettings = { address: null, name: null, paper: 58, auto: true };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const ready = load<PrinterSettings | null>('printer', null).then((s) => {
  if (!s) return;
  settings = { ...settings, ...s };
  emit();
});

export function setPrinter(patch: Partial<PrinterSettings>) {
  settings = { ...settings, ...patch };
  save('printer', settings);
  emit();
}
export function usePrinter() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => settings,
    () => settings
  );
}

// ---------- Ошибки ----------
export class PrinterError extends Error {
  key: StrKey; // понятный текст для кассира
  constructor(key: StrKey) {
    super(key);
    this.key = key;
  }
}
const ERRORS: Record<string, StrKey> = {
  NO_BLUETOOTH: 'prn.err.none',
  NO_PERMISSION: 'prn.err.permission',
  BLUETOOTH_OFF: 'prn.err.off',
  NOT_PAIRED: 'prn.err.notPaired',
  CONNECT_FAILED: 'prn.err.connect',
  PRINT_FAILED: 'prn.err.lost',
};
const wrap = (e: unknown) => (e instanceof PrinterError ? e : new PrinterError(ERRORS[(e as { code?: string })?.code ?? ''] ?? 'prn.err.other'));

// Android 12+ спрашивает разрешение «Устройства поблизости»
async function ensurePermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return;
  const res = await PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Parameters<typeof PermissionsAndroid.request>[0]);
  if (res !== PermissionsAndroid.RESULTS.GRANTED) throw new PrinterError('prn.err.permission');
}

// ---------- Действия ----------
export async function pairedDevices(): Promise<PairedDevice[]> {
  if (!native) throw new PrinterError('prn.err.unsupported');
  try {
    await ensurePermission();
    const list = await native.paired();
    // принтеры — сверху: к телефону обычно подключены ещё наушники и часы
    return [...list].sort((a, b) => Number(b.printer) - Number(a.printer) || a.name.localeCompare(b.name));
  } catch (e) {
    throw wrap(e);
  }
}

export async function printRows(rows: Row[]) {
  if (!native) throw new PrinterError('prn.err.unsupported');
  await ready;
  const { address, paper } = settings;
  if (!address) throw new PrinterError('prn.err.notChosen');
  try {
    await ensurePermission();
    await native.print(address, JSON.stringify(rows), dotsOf(paper), paper === 80);
  } catch (e) {
    throw wrap(e);
  }
}

// Чек точно таким, каким он выйдет на бумаге (PNG); null — модуля нет, покажем рисунок приложения
export async function previewPng(rows: Row[], paper: PaperWidth): Promise<string | null> {
  if (!native) return null;
  try {
    return `data:image/png;base64,${await native.preview(JSON.stringify(rows), dotsOf(paper))}`;
  } catch {
    return null;
  }
}

export function openBluetoothSettings() {
  if (Platform.OS === 'android') Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS').catch(() => Linking.openSettings());
}

// Печатать ли этот чек сразу после оплаты. Один и тот же чек сам печатается только один раз.
let lastAuto = 0;
export async function takeAutoPrint(createdAt: number) {
  await ready;
  if (!native || !settings.auto || !settings.address || lastAuto === createdAt) return false;
  lastAuto = createdAt;
  return true;
}
