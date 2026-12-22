// Фото блюд: выбор из галереи или съёмка камерой, обрезка до квадрата.
// На телефоне фото копируется в память приложения (папка menu), чтобы не пропало и работало без интернета.
// В браузере фото хранится прямо в данных (data:-ссылка).
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const options: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.6,
  base64: Platform.OS === 'web',
};

async function keep(asset: ImagePicker.ImagePickerAsset, folder: string, name: string): Promise<string> {
  if (Platform.OS === 'web') return asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, folder);
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `${name}-${Date.now()}.jpg`); // новое имя — чтобы картинка обновилась на экране
  await new File(asset.uri).copy(dest);
  return dest.uri;
}

// 'denied' — нет доступа к камере или фото; null — человек передумал
export const pickPhoto = (id: number, from: 'library' | 'camera') => pick(from, options, 'menu', `dish-${id}`);
// QR для оплаты: без сжатия, иначе мелкие квадратики смажутся
export const pickQr = (slot: string, from: 'library' | 'camera') => pick(from, { ...options, quality: 1 }, 'qr', `qr-${slot}`);

async function pick(from: 'library' | 'camera', options: ImagePicker.ImagePickerOptions, folder: string, name: string): Promise<string | 'denied' | null> {
  try {
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return 'denied';
    }
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets?.[0]) return null;
    return await keep(res.assets[0], folder, name);
  } catch {
    return null;
  }
}

// Старое фото больше не нужно — удаляем файл (в браузере удалять нечего)
export async function dropPhoto(uri?: string) {
  if (!uri || Platform.OS === 'web' || !uri.startsWith('file:')) return;
  try {
    const { File } = await import('expo-file-system');
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}
