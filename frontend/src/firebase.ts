import { initializeApp } from 'firebase/app';
import { getAuth } from "firebase/auth";
const firebaseConfig = {
  apiKey: "AIzaSyAUIhsQ67fVTBd1JObikooji5qw9zAjQ44",
  authDomain: "saas-6127b.firebaseapp.com",
  projectId: "saas-6127b",
  storageBucket: "saas-6127b.firebasestorage.app",
  messagingSenderId: "218732383965",
  appId: "1:218732383965:web:e2ec1d4d389831ae16d534",
  measurementId: "G-FX6PG8GC7W"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

export default auth;