// Firebase web config (public by design - real security comes from firestore.rules)
export const firebaseConfig = {
  apiKey: "AIzaSyAckiV6O72zEU2xp0qAyfJhNNqTcaRruuI",
  authDomain: "moviehub-f0e73.firebaseapp.com",
  projectId: "moviehub-f0e73",
  storageBucket: "moviehub-f0e73.firebasestorage.app",
  messagingSenderId: "5915595924",
  appId: "1:5915595924:web:ee4fb697e5384b761e5081",
  measurementId: "G-2XQR4RQ3GZ"
};

// Default site info (everything here can be changed later from Admin > Settings)
export const SITE_DEFAULTS = {
  name: "MovieHub",
  tagline: "Watch & download movies and web series in HD",
  url: "https://skc47313-lang.github.io/MOVIEHUB/",
  email: "contact@example.com",
  telegram: "",
  announcement: "",
  driveApiKey: "",
  theme: "light",      // default theme for visitors: "light" | "dark"
  accent: "",          // optional brand colour, e.g. "#e11d48"
  categories: ["Hollywood", "Bollywood", "South", "Web Series", "Anime", "Dual Audio"],
  navMain: 4,
  hero: [],            // [{id}] - empty = latest titles automatically
  heroOn: true,        // false = poster strip hidden completely (no empty space)
  keywords: "",        // extra SEO keywords for the whole site (comma separated)
  gaId: "",            // optional Google Analytics id, e.g. G-XXXXXXXXXX
  footerNote: "All content is provided by third parties. If you own the rights to any title and want it removed, please see our DMCA page."
};
