import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Txt } from './ui';
import { C, S } from '../lib/theme';

/** Continuously scrolling single-line announcement. */
export default function Marquee({ text }) {
  const [boxW, setBoxW] = useState(0);
  const [textW, setTextW] = useState(0);
  const [x] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!boxW || !textW) return undefined;
    x.setValue(boxW);
    const anim = Animated.loop(Animated.timing(x, { toValue: -textW, duration: ((boxW + textW) / 55) * 1000, easing: Easing.linear, useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [boxW, textW, text, x]);

  if (!text) return null;
  return (
    <View style={styles.box} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.track, { transform: [{ translateX: x }] }]}>
        <Txt w="semibold" size={S.base} color={C.red} numberOfLines={1} onLayout={(e) => setTextW(e.nativeEvent.layout.width)} style={{ flexShrink: 0 }}>{text}</Txt>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 36, overflow: 'hidden', justifyContent: 'center', backgroundColor: '#FFF8F2' },
  track: { position: 'absolute', left: 0, flexDirection: 'row', width: 4000 },
});
