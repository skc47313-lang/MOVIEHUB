/**
 * MovieHub — Firebase Configuration (Free Spark Plan Compatible)
 *
 * Replace the placeholder values below with your own Firebase project's
 * Web App config from Firebase Console -> Project Settings -> Your Apps.
 *
 * Leave as-is to run MovieHub in Local Demo Mode until Firebase is connected.
 */

window.MOVIEHUB_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAckiV6O72zEU2xp0qAyfJhNNqTcaRruuI",
  authDomain: "moviehub-f0e73.firebaseapp.com",
  projectId: "moviehub-f0e73",
  storageBucket: "moviehub-f0e73.firebasestorage.app",
  messagingSenderId: "5915595924",
  appId: "1:5915595924:web:ee4fb697e5384b761e5081",
  measurementId: "G-2XQR4RQ3GZ"
};

window.MovieHubFirebase = (function () {
  const cfg = window.MOVIEHUB_FIREBASE_CONFIG;
  const isConfigured =
    cfg &&
    cfg.apiKey &&
    !cfg.apiKey.startsWith("YOUR_") &&
    cfg.projectId &&
    !cfg.projectId.startsWith("YOUR_");

  let app = null;
  let auth = null;
  let db = null;

  if (isConfigured && typeof firebase !== "undefined") {
    try {
      app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
      auth = firebase.auth();
      db = firebase.firestore();
    } catch (err) {
      console.error("Firebase initialization error:", err);
    }
  }

  return {
    isConfigured: Boolean(isConfigured && app && auth && db),
    app,
    auth,
    db
  };
})();
