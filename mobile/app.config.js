// Web build'ni sub-yo'lda joylash uchun (masalan /partner). Oddiy ishlab chiqishda o'zgarish yo'q.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...(config.experiments || {}), ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
