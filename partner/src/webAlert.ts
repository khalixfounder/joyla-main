import { Alert, AlertButton, Platform } from 'react-native';

/**
 * react-native-web'da Alert.alert hech narsa qilmaydi — brauzerdagi demo/testda tasdiqlash oynalari ko'rinmay qoladi.
 * Webda brauzerning o'z oynalariga ulaymiz: bitta tugma → alert, bir nechta → confirm (oxirgi "asosiy" tugma = OK).
 */
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const list = buttons ?? [];
    if (list.length <= 1) {
      window.alert(text);
      list[0]?.onPress?.();
      return;
    }
    const cancel = list.find((b) => b.style === 'cancel');
    const actions = list.filter((b) => b !== cancel);
    if (window.confirm(text)) actions[actions.length - 1]?.onPress?.();
    else cancel?.onPress?.();
  };
}
