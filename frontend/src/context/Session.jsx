import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, TOKEN_KEY } from "@/lib/api";
import { mondayOf } from "@/lib/week";

const SessionCtx = createContext(null);

export const SessionProvider = ({ children }) => {
  const [people, setPeople] = useState([]);
  const [sites, setSites] = useState([]);
  const [settings, setSettings] = useState(null);
  const [personId, setPersonId] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState("");
  const [week, setWeek] = useState(() => mondayOf());
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const [p, s, st] = await Promise.all([api.get("/people"), api.get("/sites"), api.get("/settings")]);
    setPeople(p.data);
    setSites(s.data);
    setSettings(st.data);
    setReady(true);
  }, []);

  const loadProfiles = useCallback(async () => {
    const { data } = await api.get("/auth/profiles");
    setProfiles(data.profiles);
    setSetupRequired(data.setup_required);
  }, []);

  useEffect(() => {
    const initialize = async () => {
      try {
        await loadProfiles();
        if (sessionStorage.getItem(TOKEN_KEY)) {
          try {
            const { data } = await api.get("/auth/me");
            setPersonId(data.id);
            await refresh();
          } catch (e) {
            if (e.response?.status !== 401) throw e;
            sessionStorage.removeItem(TOKEN_KEY);
          }
        }
      } catch {
        setError("Could not connect to the server. Reload the app to try again.");
      } finally {
        setReady(true);
      }
    };
    initialize();
  }, [loadProfiles, refresh]);

  const person = useMemo(() => people.find((p) => p.id === personId && p.active) || null, [people, personId]);

  const signIn = async (id, password) => {
    const { data } = await api.post(setupRequired ? "/auth/setup" : "/auth/login", { person_id: id, password });
    sessionStorage.setItem(TOKEN_KEY, data.token);
    try {
      await refresh();
      setPersonId(data.person_id);
      setSetupRequired(false);
    } catch (e) {
      sessionStorage.removeItem(TOKEN_KEY);
      throw e;
    }
  };

  const choose = async (sessionAlreadyRevoked = false) => {
    try {
      if (!sessionAlreadyRevoked) await api.post("/auth/logout");
    } finally {
      sessionStorage.removeItem(TOKEN_KEY);
      setPersonId(null);
      setPeople([]);
      await loadProfiles();
    }
  };

  const value = { people, profiles, setupRequired, error, sites, settings, person, signIn, choose, week, setWeek, refresh, ready };
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
};

export const useSession = () => useContext(SessionCtx);
export const isManager = (p) => p && (p.role === "admin" || p.role === "creator");
