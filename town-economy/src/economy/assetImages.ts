import { ImageSourcePropType } from "react-native";
import goldArt from "../../assets/ui/invest/asset_gold.webp";
import { AssetId } from "./assets";

// Painted icons for the investment assets. Like goodImages.ts this is a lookup,
// not a field on the asset: `asset.icon` stays the emoji that text contexts
// use, and an asset with no entry here just keeps showing it on its card.
export const ASSET_IMAGES: Partial<Record<AssetId, ImageSourcePropType>> = {
  gold: goldArt,
};
