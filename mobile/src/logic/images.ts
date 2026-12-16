import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

/** Rasmni JPEG data URI ga kichraytiradi (serverga yuborish uchun) */
export async function compress(uri: string, width = 1080, quality = 0.7): Promise<string | null> {
  const out = await ImageManipulator.manipulateAsync(uri, [{ resize: { width } }], { compress: quality, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}

/** Galereyadan rasm tanlash (post, chat, avatar) */
export async function pickImage({ square = false, width = 1080 } = {}): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Ruxsat kerak', 'Rasm tanlash uchun galereyaga ruxsat bering.');
      return null;
    }
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: square, aspect: square ? [1, 1] : undefined, quality: 1 });
  if (res.canceled || !res.assets?.[0]) return null;
  return compress(res.assets[0].uri, Math.min(width, res.assets[0].width || width));
}
