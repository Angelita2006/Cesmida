import { Platform } from "react-native";
import Constants from "expo-constants";
import { authRequired, supabase } from "./supabase";
const webFallback = "http://localhost:8001";
const expoHostUri = Constants.expoConfig?.hostUri;
const expoHost = expoHostUri?.startsWith("[")
  ? expoHostUri.slice(1, expoHostUri.indexOf("]"))
  : expoHostUri?.split(":")[0];
const nativeFallback = expoHost
  ? `http://${expoHost}:8001`
  : Platform.OS === "android"
    ? "http://10.0.2.2:8001"
    : webFallback;
const fallback = Platform.OS === "web" ? webFallback : nativeFallback;
// An explicitly empty URL keeps the browser requests on the current origin
// (used by the Docker web container, where Nginx proxies /api to FastAPI).
// In authenticated builds, require an explicit hosted API URL instead.
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
const baseUrl = (configuredApiUrl ?? (authRequired ? "" : fallback)).replace(/\/$/, "");
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (authRequired && !baseUrl) {
    throw new Error("Falta configurar EXPO_PUBLIC_API_URL para conectar con la API.");
  }
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  if (authRequired) {
    if (!supabase) throw new Error("Falta configurar Supabase Auth en la aplicación.");
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(`No se pudo comprobar la sesión: ${error.message}`);
    if (!data.session?.access_token) throw new Error("Inicia sesión para usar Cesmida.");
    headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }
  let response: Response;
  try { response = await fetch(`${baseUrl}${path}`, { ...init, headers }); }
  catch { throw new Error("No se pudo conectar con Cesmida. Comprueba que la API está encendida y que la URL es correcta."); }
  if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.detail || `Error de conexión (${response.status})`); }
  return response.json() as Promise<T>;
}
