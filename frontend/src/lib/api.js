import axios from "axios";

export const TOKEN_KEY = "sp_session";

// Tauri injects window.__BACKEND_URL__ for the bundled local backend.
const BACKEND_URL = window.__BACKEND_URL__ || process.env.REACT_APP_BACKEND_URL;

export const api = axios.create({ baseURL: `${BACKEND_URL}/api` });

api.interceptors.request.use((c) => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (token) c.headers.Authorization = `Bearer ${token}`;
  return c;
});

export const errMsg = (e) => {
  const d = e?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(", ");
  return d || "Something went wrong. Please try again.";
};

export async function download(path, filename) {
  const r = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
