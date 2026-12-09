import React from "react";
import { Image, ImageSourcePropType, StyleProp, ViewStyle } from "react-native";
import { Text } from "./AppText";

interface Props {
  /** the painted medallion, when there is one for this id */
  source?: ImageSourcePropType;
  /** the emoji every text context already uses; shown when there is no painting or it is locked */
  fallback: string;
  /** width and height of the medallion; also the emoji's font size, so a missing
   * painting does not shift the layout */
  size: number;
  /** a locked item shows the padlock, never the real art, so it does not give itself away */
  locked?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** One round painted icon (a town emblem or a neighbouring town), or its emoji. */
export function MedalIcon({ source, fallback, size, locked, style }: Props) {
  if (source && !locked) {
    return (
      <Image
        source={source}
        style={[{ width: size, height: size }, style as object]}
        resizeMode="contain"
        accessibilityElementsHidden
      />
    );
  }
  return (
    <Text aria-hidden style={[{ fontSize: size * 0.9 }, style as object]}>
      {locked ? "🔒" : fallback}
    </Text>
  );
}
