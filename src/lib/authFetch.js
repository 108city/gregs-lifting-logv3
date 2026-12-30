// fetch() to this app's own /api routes with the signed-in user's Firebase ID
// token attached, so the server can check who is calling.
import { auth } from "@/firebaseClient";

export async function authFetch(url, init = {}) {
  const headers = new Headers(init.headers || {});
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.set("authorization", `Bearer ${token}`);
  } catch {
    /* offline or signed out — let the server answer 401 */
  }
  return fetch(url, { ...init, headers });
}
