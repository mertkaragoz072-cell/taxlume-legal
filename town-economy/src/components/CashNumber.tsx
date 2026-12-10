import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleProp, StyleSheet, TextStyle, View } from "react-native";
import { visibleCashChange } from "../utils/cashFeedback";
import { AnimatedNumber } from "./AnimatedNumber";
import { Text } from "./AppText";
import { FONT } from "../theme";

const SETTLE_MS = 300;
const FLASH_MS = 900;

interface Props {
  value: number;
  formatter: (v: number) => string;
  style?: StyleProp<TextStyle>;
  /** false while a saved town is loading: that jump is not the player's gain */
  enabled?: boolean;
}

/** The cash counter with a pulse of life: when money really changes, the number
 * glows green (or red), bumps up in size and a "+12" rises off it and fades.
 * Changes that arrive within a third of a second are added together, so
 * selling a stack reads as one "+84", not twenty small ones. */
export function CashNumber({ value, formatter, style, enabled = true }: Props) {
  const prev = useRef(value);
  const pending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enabledRef = useRef(enabled);
  const valueRef = useRef(value);
  const [tint, setTint] = useState<"up" | "down" | null>(null);
  const [label, setLabel] = useState<{ id: number; text: string; up: boolean } | null>(null);
  const bump = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const nextId = useRef(1);
  const tintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  valueRef.current = value;

  useEffect(() => {
    if (!enabledRef.current) {
      prev.current = value;
      return;
    }
    pending.current += value - prev.current;
    prev.current = value;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const total = pending.current;
      pending.current = 0;
      if (!visibleCashChange(total, valueRef.current)) return;
      const up = total > 0;
      setTint(up ? "up" : "down");
      setLabel({ id: nextId.current++, text: `${up ? "+" : "−"}${formatter(Math.abs(total))}`, up });
      rise.setValue(0);
      bump.setValue(1);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(bump, { toValue: up ? 1.14 : 0.94, duration: 130, useNativeDriver: true }),
          Animated.spring(bump, { toValue: 1, friction: 4, useNativeDriver: true }),
        ]),
        Animated.timing(rise, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      if (tintTimer.current) clearTimeout(tintTimer.current);
      tintTimer.current = setTimeout(() => setTint(null), FLASH_MS);
    }, SETTLE_MS);
    // formatter is rebuilt on every render of the header; only the value matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // After the effect above, so the run that carries the load only re-reads cash.
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (tintTimer.current) clearTimeout(tintTimer.current);
    },
    []
  );

  const lift = rise.interpolate({ inputRange: [0, 1], outputRange: [0, -16] });
  const fade = rise.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] });

  return (
    <View style={styles.wrap}>
      <Animated.View style={{ transform: [{ scale: bump }] }}>
        <AnimatedNumber
          value={value}
          formatter={formatter}
          style={[style, tint === "up" && styles.up, tint === "down" && styles.down]}
        />
      </Animated.View>
      {label && (
        <Animated.View
          key={label.id}
          pointerEvents="none"
          style={[styles.floatWrap, { opacity: fade, transform: [{ translateY: lift }] }]}
        >
          <Text style={[styles.float, label.up ? styles.floatUp : styles.floatDown]} numberOfLines={1}>
            {label.text}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexShrink: 1 },
  up: { color: "#2f8f47" },
  down: { color: "#b8443b" },
  floatWrap: { position: "absolute", left: 44, top: -13 },
  float: {
    fontFamily: FONT.black,
    fontSize: 15,
    textShadowColor: "rgba(10,30,10,0.95)",
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  floatUp: { color: "#5bea7a" },
  floatDown: { color: "#ff7466" },
});
