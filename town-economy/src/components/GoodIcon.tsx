import React from "react";
import { Image, ImageSourcePropType } from "react-native";
import { Text } from "./AppText";
import { GOOD_IMAGES } from "../economy/goodImages";
import { GoodId } from "../economy/types";

interface Props {
  /** Assets (gold, oil, tech stock...) share GoodCard but aren't a GoodId —
   * pass their string id through anyway, it just won't match the lookup. */
  id: string;
  /** The emoji every non-visual context already uses; shown as-is when no
   * commissioned art exists for this id, or when locked. */
  fallback: string;
  /** Controls both the image's box and the fallback text's font size, so a
   * missing image doesn't shift layout against a present one. */
  size: number;
  style?: { marginRight?: number; marginBottom?: number; marginVertical?: number; opacity?: number };
  /** The compendium shows a locked good as "🔒", never its real art — a
   * picture would spoil what's behind the lock the same way spelling out
   * its name would. */
  locked?: boolean;
  /** A picture to use instead of the goods lookup (investment assets: their ids
   * can clash with a good's, e.g. grain). */
  source?: ImageSourcePropType;
}

export function GoodIcon({ id, fallback, size, style, locked, source: given }: Props) {
  const source = locked ? undefined : (given ?? GOOD_IMAGES[id as GoodId]);
  if (source) {
    return (
      <Image
        source={source}
        style={[{ width: size, height: size }, style]}
        resizeMode="contain"
        accessibilityElementsHidden
      />
    );
  }
  return (
    <Text aria-hidden style={[{ fontSize: size }, style]}>
      {fallback}
    </Text>
  );
}
