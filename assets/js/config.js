// Firebase web config (public by design – real security comes from firestore.rules)
export const firebaseConfig = {
  apiKey: "AIzaSyAckiV6O72zEU2xp0qAyfJhNNqTcaRruuI",
  authDomain: "moviehub-f0e73.firebaseapp.com",
  projectId: "moviehub-f0e73",
  storageBucket: "moviehub-f0e73.firebasestorage.app",
  messagingSenderId: "5915595924",
  appId: "1:5915595924:web:ee4fb697e5384b761e5081"
};

// Default site info (can be changed any time from Admin > Settings)
export const SITE_DEFAULTS = {
  name: "MovieHub",
  tagline: "Watch & download movies and web series in HD",
  url: "",            // empty = detected automatically from the address bar
  email: "contact@example.com",
  telegram: "",
  announcement: "",
  driveApiKey: "",
  categories: ["Hollywood", "Bollywood", "South", "Web Series", "Anime", "Dual Audio"],
  navMain: 3,
  hero: [],
  footerNote: "Videos are streamed from Google Drive. If you own the rights to any title and want it removed, please see our DMCA page."
};
