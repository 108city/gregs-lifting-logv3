// src/firebaseClient.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore/lite";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";

// Web config is public by design; access is enforced by Firestore rules,
// which only admit the signed-in owner.
const firebaseConfig = {
  apiKey: "AIzaSyAvocHpUYtuHEXBkY_vzHbTNTfaGr445mw",
  authDomain: "lifting-log-50bb9.firebaseapp.com",
  projectId: "lifting-log-50bb9",
  storageBucket: "lifting-log-50bb9.firebasestorage.app",
  messagingSenderId: "959354202811",
  appId: "1:959354202811:web:b95188ff2da489000f979e",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export const signInWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signOutUser = () => signOut(auth);
