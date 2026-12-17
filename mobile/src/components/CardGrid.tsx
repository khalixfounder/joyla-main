import React, { useState } from 'react';
import { View } from 'react-native';

/** Keng ekranda kartalarni ustunlarga bo'ladi (telefonda 1, planshetda 2, kompyuterda 3) */
export function CardGrid({ children, gap = 12, min = 340 }: { children: React.ReactNode; gap?: number; min?: number }) {
  const [w, setW] = useState(0);
  const cols = w ? Math.max(1, Math.min(3, Math.floor((w + gap) / (min + gap)))) : 1;
  const itemW = cols > 1 ? (w - gap * (cols - 1)) / cols : undefined;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: cols > 1 ? 'row' : 'column', flexWrap: 'wrap', gap }}>
      {React.Children.toArray(children).map((ch, i) => (
        <View key={i} style={itemW ? { width: itemW } : undefined}>{ch}</View>
      ))}
    </View>
  );
}
