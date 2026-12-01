import { Platform } from 'react-native';

export const C = {
  // brand
  gold: '#FFC233',
  amber: '#FFA41B',
  orange: '#FF8A00',
  deep: '#E86A00',
  brown: '#8A4300',
  amberSoft: '#FFF3DC',
  amberLine: '#FFE0A8',
  // neutrals
  ink: '#1B1512',
  sub: '#5A524C',
  muted: '#8F8780',
  line: '#EEE8E1',
  bg: '#F6F3EF',
  card: '#FFFFFF',
  // status
  green: '#16A34A', greenSoft: '#E7F7EC', wa: '#25D366',
  red: '#E23B2E', redSoft: '#FDECEA',
  blue: '#2563EB', blueSoft: '#E8F0FE',
  gray: '#8F8780', graySoft: '#F1EEEA',
};

export const G = {
  brand: ['#FFC233', '#FF9F0A', '#FF7A00'],
  header: ['#FFB62E', '#FF8A00'],
  dark: ['#2A1F18', '#1B1512'],
};

export const F = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  black: 'Poppins_800ExtraBold',
};

export const S = { xs: 12, sm: 13.5, base: 15, md: 16.5, lg: 18.5, xl: 22, xxl: 28 };

export const shadow = (e = 1) => Platform.select({
  ios: { shadowColor: '#3B220B', shadowOpacity: 0.06 + e * 0.03, shadowRadius: 4 + e * 4, shadowOffset: { width: 0, height: 1 + e * 2 } },
  android: { elevation: 1 + e * 2 },
  default: { boxShadow: `0 ${1 + e * 2}px ${6 + e * 6}px rgba(59,34,11,${0.06 + e * 0.03})` },
});

export const STATUS = {
  upcoming: { fg: C.blue, bg: C.blueSoft },
  running: { fg: C.green, bg: C.greenSoft },
  closed: { fg: C.red, bg: C.redSoft },
  holiday: { fg: C.gray, bg: C.graySoft },
};
