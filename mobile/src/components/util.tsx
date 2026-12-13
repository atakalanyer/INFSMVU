import React from 'react';
import { View } from 'react-native';


/** Simple two-tone banner (avoids a gradient dependency). */
export function LinearGradientFallback({ colors, height }: { colors: string[]; height: number }) {
  return (
    <View style={{ height, flexDirection: 'row' }}>
      <View style={{ flex: 1, backgroundColor: colors[0] || '#1a2a44' }} />
      <View style={{ flex: 1, backgroundColor: colors[1] || colors[0] || '#9b1c31' }} />
    </View>
  );
}
