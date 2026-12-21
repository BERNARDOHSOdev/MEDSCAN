import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import api, { API_URL, USE_COOKIE_AUTH, setAuthToken, setUnauthorizedHandler } from "../api/client";
import { getStoredItem, setStoredItem, removeStoredItem } from "../utils/storage";
import { readSavedSession, saveSession, clearSavedSession } from "../utils/authSession";

import { requestSession } from "../api/authRequest";
import { forgetPushOnThisDevice } from "../utils/pushNotifications";

const AuthContext = createContext(null);
const SESSION_KEY = "medscan.session";
const LOGOUT_KEY = "medscan.signed-out";

const authRequest = (path, payload) => requestSession(API_URL, path, payload, fetch, undefined, USE_COOKIE_AUTH);

// Read synchronously so a reopened PWA goes straight to the user's screens.
function initialSession() {
  if (USE_COOKIE_AUTH) return null;
  const saved = readSavedSession();
  if (saved) setAuthToken(saved.token);
  return saved;
}

export function AuthProvider({ children }) {
  const savedRef = useRef(undefined);
  if (savedRef.current === undefined) savedRef.current = initialSession();
  const saved = savedRef.current;
  const [user, setUser] = useState(saved?.user || null);
  const [token, setToken] = useState(saved?.token || null);
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(USE_COOKIE_AUTH);
  const tokenRef = useRef(saved?.token || null);
  const rememberRef = useRef(saved ? saved.remember : true);
  const [sessionEnded, setSessionEnded] = useState(0);

  function endSavedSession() {
    tokenRef.current = null;
    clearSavedSession();
    setAuthToken(null);
    setUser(null);
    setToken(null);
  }

  // A saved session the server no longer accepts (expired or ended elsewhere) is dropped.
  useEffect(() => {
    if (USE_COOKIE_AUTH) return undefined;
    setUnauthorizedHandler(rejected => {
      if (rejected && rejected === tokenRef.current) { endSavedSession(); setSessionEnded(value => value + 1); }
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Confirm the saved session in the background and pick up a renewed token.
  useEffect(() => {
    if (USE_COOKIE_AUTH || !saved) return undefined;
    let mounted = true;
    api.get("/auth/me", { timeout: 90000 }).then(({ data }) => {
      if (!mounted || tokenRef.current !== saved.token || !data?.user) return;
      const nextToken = data.token || saved.token;
      tokenRef.current = nextToken;
      setAuthToken(nextToken);
      saveSession(nextToken, data.user, rememberRef.current);
      setUser(data.user);
      setToken(nextToken);
    }).catch(() => { /* 401 is handled above; offline or a sleeping API keeps the saved session. */ });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      try {
        // Remove tokens persisted by older versions.
        await removeStoredItem(SESSION_KEY);
      } catch (_error) {
        // Storage may be unavailable (for example, in private browsing).
      }
      try {
        if (USE_COOKIE_AUTH) {
          if (await getStoredItem(LOGOUT_KEY)) {
            api.defaults.withCredentials = false;
            return;
          }
          const { data } = await api.get("/auth/me");
          if (mounted && data.user) { setUser(data.user); setToken("cookie"); }
        }
      } catch (_error) {
        // An absent/expired session is expected for a signed-out user.
      } finally {
        if (mounted) {
          setBootstrapping(false);
        }
      }
    }

    restoreSession();

    return () => {
      mounted = false;
    };
  }, []);

  async function applySession(session, remember = true) {
    if (USE_COOKIE_AUTH) {
      try {
        api.defaults.withCredentials = true;
        const { data } = await api.get("/auth/me");
        if (!data.user) throw new Error("Sessão inválida");
        await removeStoredItem(LOGOUT_KEY);
        setUser(data.user); setToken("cookie");
      } catch (_error) {
        api.defaults.withCredentials = false;
        throw new Error("Não foi possível confirmar a sessão. Verifique se o navegador permite cookies para este serviço e tente entrar novamente.");
      }
    } else {
      tokenRef.current = session.token;
      rememberRef.current = remember;
      saveSession(session.token, session.user, remember);
      setUser(session.user);
      setToken(session.token);
      setAuthToken(session.token);
    }
  }

  async function login(email, password, remember = true) {
    setLoading(true);
    try {
      const data = await authRequest("/auth/login", { email, password });
      await applySession(data, remember);
      return data;
    } finally {
      setLoading(false);
    }
  }

  async function register(name, email, age, password, whatsapp = "", extra = {}) {
    setLoading(true);
    try {
      const data = await authRequest("/auth/register", { name, email, age, password, whatsapp, ...extra });
      await applySession(data);
      return data;
    } finally {
      setLoading(false);
    }
  }

  async function refreshMe() {
    const { data } = await api.get("/auth/me");
    setUser(data.user);
    if (!USE_COOKIE_AUTH && tokenRef.current && data.user) {
      const nextToken = data.token || tokenRef.current;
      tokenRef.current = nextToken;
      setAuthToken(nextToken);
      setToken(nextToken);
      saveSession(nextToken, data.user, rememberRef.current);
    }
    return data;
  }

  async function logout() {
    // Stop this browser's reminders, using the session that is about to end (runs in the background).
    if (tokenRef.current || USE_COOKIE_AUTH) forgetPushOnThisDevice(USE_COOKIE_AUTH ? null : tokenRef.current);
    tokenRef.current = null;
    clearSavedSession();
    setUser(null);
    setToken(null);
    setAuthToken(null);
    api.defaults.withCredentials = false;
    let remoteConfirmed = !USE_COOKIE_AUTH;
    let localRemembered = true;
    try {
      await setStoredItem(LOGOUT_KEY, "1");
      await removeStoredItem(SESSION_KEY);
    } catch (_) { localRemembered = false; }
    if (USE_COOKIE_AUTH) {
      try {
        await api.post("/auth/logout", null, { withCredentials: true, timeout: 5000 });
        remoteConfirmed = true;
      } catch (_) { /* Local access stays blocked even when the server is offline. */ }
    }
    return { remoteConfirmed, localRemembered };
  }

  // Ends the session on every phone/computer (for example, after losing a device).
  async function logoutEverywhere() {
    await forgetPushOnThisDevice(USE_COOKIE_AUTH ? null : tokenRef.current);
    await api.post("/auth/logout-all", null, { timeout: 60000 });
    return logout();
  }

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      bootstrapping,
      login,
      register,
      refreshMe,
      logout,
      logoutEverywhere,
      sessionEnded
    }),
    [user, token, loading, bootstrapping, sessionEnded]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
