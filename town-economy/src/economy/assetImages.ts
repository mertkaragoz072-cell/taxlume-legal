import { ImageSourcePropType } from "react-native";
import goldArt from "../../assets/ui/invest/asset_gold.webp";
import oilArt from "../../assets/ui/invest/asset_oil.webp";
import bondArt from "../../assets/ui/invest/asset_bond.webp";
import realEstateArt from "../../assets/ui/invest/asset_realEstate.webp";
import bankStockArt from "../../assets/ui/invest/asset_bankStock.webp";
import techStockArt from "../../assets/ui/invest/asset_techStock.webp";
import { AssetId } from "./assets";

// Painted icons for the investment assets. Like goodImages.ts this is a lookup,
// not a field on the asset: `asset.icon` stays the emoji that text contexts
// use, and an asset with no entry here just keeps showing it on its card.
//
// `scale` is how much bigger than the card's icon slot the picture is drawn: a
// wide painting (gold bars) fills only half of a square box, so it gets more.
export interface AssetImage {
  source: ImageSourcePropType;
  scale: number;
}

export const ASSET_IMAGES: Partial<Record<AssetId, AssetImage>> = {
  gold: { source: goldArt, scale: 1.3 },
  oil: { source: oilArt, scale: 1.1 },
  techStock: { source: techStockArt, scale: 1.1 },
  bankStock: { source: bankStockArt, scale: 1.1 },
  bond: { source: bondArt, scale: 1.1 },
  realEstate: { source: realEstateArt, scale: 1.1 },
};
