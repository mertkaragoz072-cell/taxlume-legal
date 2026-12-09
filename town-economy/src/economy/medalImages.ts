import { ImageSourcePropType } from "react-native";

// Painted round medallions for the town emblems and the neighbouring towns.
// A lookup rather than a field on the definitions, for the same reason as
// goodImages.ts: `emblem.icon` / `town.icon` stay the plain emoji that text,
// notifications and share messages interpolate, and only the places that show
// one big icon (the emblem picker, the map, the trade tabs, the collection page)
// opt into a picture through MedalIcon, falling back to the emoji when an id has
// no entry here.
export const EMBLEM_IMAGES: Record<string, ImageSourcePropType> = {
  village: require("../../assets/ui/emblems/village.png"),
  castle: require("../../assets/ui/emblems/castle.png"),
  anchor: require("../../assets/ui/emblems/anchor.png"),
  wheat: require("../../assets/ui/emblems/wheat.png"),
  crown: require("../../assets/ui/emblems/crown.png"),
  trophy: require("../../assets/ui/emblems/trophy.png"),
  dragon: require("../../assets/ui/emblems/dragon.png"),
  trident: require("../../assets/ui/emblems/trident.png"),
  flame: require("../../assets/ui/emblems/flame.png"),
  star: require("../../assets/ui/emblems/star.png"),
  anvil: require("../../assets/ui/emblems/anvil.png"),
  caravan: require("../../assets/ui/emblems/caravan.png"),
  compass: require("../../assets/ui/emblems/compass.png"),
  shield: require("../../assets/ui/emblems/shield.png"),
  owl: require("../../assets/ui/emblems/owl.png"),
  moneybag: require("../../assets/ui/emblems/moneybag.png"),
  key: require("../../assets/ui/emblems/key.png"),
  hourglass: require("../../assets/ui/emblems/hourglass.png"),
  festival: require("../../assets/ui/emblems/festival.png"),
};

export const TOWN_IMAGES: Record<string, ImageSourcePropType> = {
  windyhill: require("../../assets/ui/towns/windyhill.png"),
  ironforge: require("../../assets/ui/towns/ironforge.png"),
  portcity: require("../../assets/ui/towns/portcity.png"),
  grandbazaar: require("../../assets/ui/towns/grandbazaar.png"),
  diamondharbor: require("../../assets/ui/towns/diamondharbor.png"),
  legendharbor: require("../../assets/ui/towns/legendharbor.png"),
  mythicspire: require("../../assets/ui/towns/mythicspire.png"),
};
