// The game is one big HTML file shipped as an asset (loaded from disk by the WebView): Metro must treat .html as an asset.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('html');
module.exports = config;
