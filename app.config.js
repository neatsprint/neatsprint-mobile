const base = require('./app.json');

/**
 * Dynamic Expo config (`P2-T13`).
 *
 * Android release builds block cleartext traffic by default, which is correct for production but
 * breaks local preview builds that talk to the Compose gateway over `http://localhost:8000`.
 * Cleartext is therefore opt-in per build profile (`EXPO_PUBLIC_ALLOW_HTTP=1`, set on `preview`
 * in `eas.json`) and applied through a small manifest plugin; production builds keep the secure
 * default and must point `EXPO_PUBLIC_API_URL` at an HTTPS API.
 */
module.exports = ({ config }) => {
  const resolved = config ?? base.expo;
  const allowCleartext = process.env.EXPO_PUBLIC_ALLOW_HTTP === '1';
  const plugins = [...(resolved.plugins ?? [])];
  if (allowCleartext) {
    plugins.push('./plugins/with-cleartext');
  }
  return {
    ...resolved,
    plugins,
  };
};
