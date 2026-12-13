// The Firebase web app's settings (from the console's "웹 앱 추가"). These values are public by design: what each
// visitor may read or write is decided by firestore.rules, not by keeping this secret.
// (참고용 사본: 실제 값은 뺐다 — 원본 src/fb/config.js)
module.exports = {
  apiKey: "<FIREBASE_API_KEY>",
  authDomain: "<PROJECT>.firebaseapp.com",
  projectId: "<PROJECT>",
  storageBucket: "<PROJECT>.firebasestorage.app",
  messagingSenderId: "<SENDER_ID>",
  appId: "<APP_ID>",
  // reCAPTCHA Enterprise (Fraud Defense) site key for App Check (public by design). While empty, the shared Gemini stays off and ✦ asks for a personal key instead.
  appCheckKey: "<APP_CHECK_SITE_KEY>"
};
