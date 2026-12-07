import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB01xUaEB5KGcGL5xVSaxvrTiTcEZt0GpY",
  authDomain: "king-of-kings-2f733.firebaseapp.com",
  projectId: "king-of-kings-2f733",
  storageBucket: "king-of-kings-2f733.firebasestorage.app",
  messagingSenderId: "155728703154",
  appId: "1:155728703154:web:6b659e28f32c6a9bfa23ab"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
