import { auth } from "./firebase";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signInWithPopup,
    sendPasswordResetEmail,
    reauthenticateWithCredential,
    updatePassword,
    verifyBeforeUpdateEmail,
    EmailAuthProvider,
    GoogleAuthProvider,
    signOut,
    onAuthStateChanged,
} from "firebase/auth";

const googleProvider = new GoogleAuthProvider();

// App creates the Macro profile from as soon as Firebase signs the new user in
let pendingProfile = null;

export async function register(email, password, profile) {
  pendingProfile = profile;
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    return result.user;
  } catch (err) {
    pendingProfile = null;
    throw err;
  }
}

export function takePendingProfile() {
  const profile = pendingProfile;
  pendingProfile = null;
  return profile;
}

export async function login(email, password) {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

// Account changes need a recent login
export async function confirmPassword(password) {
  const user = auth.currentUser;
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  return user;
}

export async function changePassword(currentPassword, newPassword) {
  const user = await confirmPassword(currentPassword);
  await updatePassword(user, newPassword);
}

// The email changes once the link sent to the new address is opened
export async function changeEmail(currentPassword, newEmail) {
  const user = await confirmPassword(currentPassword);
  await verifyBeforeUpdateEmail(user, newEmail);
}

export async function loginWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logout() {
  await signOut(auth);
}

export function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function getToken() {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}