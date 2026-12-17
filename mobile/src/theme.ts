// JoySpace vizual tizimi (TZ 21.2) + homiy C Space ranglari
export const colors = {
  primary: '#7C2086',
  primaryDark: '#2B0059',
  accent: '#D670D1',
  primarySoft: '#F3E6F5',
  bg: '#FFFFFF',
  card: '#FFFFFF',
  text: '#1A1220',
  textMuted: '#6B6272',
  border: '#ECE9EF',
  // Bandlik holati (TZ 6.3): yashil, sariq, kulrang
  free: '#1E9E5A',
  freeSoft: '#E3F5EB',
  few: '#C98A00',
  fewSoft: '#FFF4D6',
  busy: '#8E8794',
  busySoft: '#EEECEF',
  danger: '#D33A3A',
  white: '#FFFFFF',
};

// 8 px to'r
export const space = (n: number) => n * 8;

export const radius = { card: 12, button: 999, input: 12, chip: 999 };

// Bir oila, 4 o'lcham: 12, 14, 16, 24 (sarlavhalar 600)
export const font = {
  regular: 'InterTight_400Regular',
  medium: 'InterTight_500Medium',
  semibold: 'InterTight_600SemiBold',
  bold: 'InterTight_700Bold',
};

export const size = { xs: 12, sm: 14, md: 16, lg: 24 };

export const shadow = {
  shadowColor: '#2B0059',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};
