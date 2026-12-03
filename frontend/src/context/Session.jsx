import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, PERSON_KEY } from "@/lib/api";
import { mondayOf } from "@/lib/week";

const SessionCtx = createContext(null);

export const SessionProvider = ({ children }) => {
  const [people, setPeople] = useState([]);
  const [sites, setSites] = useState([]);
  const [settings, setSettings] = useState(null);
  const [personId, setPersonId] = useState(() => localStorage.getItem(PERSON_KEY));
  const [week, setWeek] = useState(() => mondayOf());
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const [p, s, st] = await Promise.all([api.get("/people"), api.get("/sites"), api.get("/settings")]);
    setPeople(p.data);
    setSites(s.data);
    setSettings(st.data);
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const person = useMemo(() => people.find((p) => p.id === personId && p.active) || null, [people, personId]);

  const choose = (id) => {
    if (id) localStorage.setItem(PERSON_KEY, id);
    else localStorage.removeItem(PERSON_KEY);
    setPersonId(id);
  };

  const value = { people, sites, settings, person, choose, week, setWeek, refresh, ready };
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
};

export const useSession = () => useContext(SessionCtx);
export const isManager = (p) => p && (p.role === "admin" || p.role === "creator");
