// Firebase web config for the Office Hours Q&A board.
// These values identify the Firebase project; they are meant to be public in a web page.
// Security comes from firestore.rules, not from hiding these.
export const firebaseConfig = {
  apiKey: "AIzaSyA2ajl3TWVchHAkefYPLAp2fTVrtSKGz7U",
  authDomain: "office-hours-qa.firebaseapp.com",
  projectId: "office-hours-qa",
  storageBucket: "office-hours-qa.firebasestorage.app",
  messagingSenderId: "883821164032",
  appId: "1:883821164032:web:458904b21597195eb88ae5"
};

// Hosts sign in with Google. These accounts are hosts of every Q&A (the database rules check the same list).
export const HOST_EMAILS = ["jeff@jpattonassociates.com", "janice@jpattonassociates.com"];
// The hosts' shared list of Q&As that signed-in hosts see.
export const TEAM_HOME_ID = "5KEB3v4iYGe02OuOBiNQ";
