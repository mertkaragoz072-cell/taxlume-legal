import { ImageSourcePropType } from "react-native";

// Painted medallions for the emoji that tasks, crises and decisions carry as
// their icon. Keyed by the emoji itself, so a definition keeps its plain `icon`
// (which text, notifications and share messages interpolate) and every place
// that shows one big icon can look it up through MedalIcon; an emoji with no
// entry here just stays an emoji.
export const ICON_ART: Record<string, ImageSourcePropType> = {
  "🛒": require("../../assets/ui/icons/cart.png"),
  "🏛️": require("../../assets/ui/icons/townhall.png"),
  "📈": require("../../assets/ui/icons/chart.png"),
  "📊": require("../../assets/ui/icons/chart.png"),
  "🔬": require("../../assets/ui/icons/flask.png"),
  "💹": require("../../assets/ui/icons/invest.png"),
  "🏗️": require("../../assets/ui/icons/crane.png"),
  "🌋": require("../../assets/ui/icons/earthquake.png"),
  "🌵": require("../../assets/ui/icons/drought.png"),
  "🔥": require("../../assets/ui/icons/fire.png"),
  "🪧": require("../../assets/ui/icons/unrest.png"),
  "⚔️": require("../../assets/ui/icons/tradewar.png"),
  "👑": require("../../assets/ui/icons/decree.png"),
  "🌾": require("../../assets/ui/icons/wheatsack.png"),
  "📜": require("../../assets/ui/icons/taxdoc.png"),
  "🎒": require("../../assets/ui/icons/backpack.png"),
  "⚒️": require("../../assets/ui/icons/tools.png"),
  "🎲": require("../../assets/ui/icons/dice.png"),
  "🕵️": require("../../assets/ui/icons/stranger.png"),
  "📰": require("../../assets/ui/icons/newspaper.png"),
  "🎁": require("../../assets/ui/icons/gift.png"),
  // shared with the emblem and town medallions
  "💰": require("../../assets/ui/emblems/moneybag.png"),
  "🚚": require("../../assets/ui/emblems/caravan.png"),
  "🏆": require("../../assets/ui/emblems/trophy.png"),
  "🗺️": require("../../assets/ui/icons/map.png"),
};
