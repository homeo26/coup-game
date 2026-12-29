/**
 * app.json, plus the base path for the web build: GitHub Pages serves it
 * from https://homeo26.github.io/coup-game/. Only `npm run web` and
 * `npm run build:web` set it, so native builds keep their asset paths.
 */
module.exports = ({ config }) =>
  process.env.EXPO_WEB_BASE_URL
    ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.EXPO_WEB_BASE_URL } }
    : config;
