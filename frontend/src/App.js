import "@/App.css";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { isManager, SessionProvider, useSession } from "@/context/Session";
import { AppShell } from "@/components/AppShell";
import PersonPicker from "@/pages/PersonPicker";
import HomePage from "@/pages/Home";
import MyAvailability from "@/pages/MyAvailability";
import MyRota from "@/pages/MyRota";
import Planner from "@/pages/Planner";
import Coverage from "@/pages/Coverage";
import Publish from "@/pages/Publish";
import Admin from "@/pages/Admin";

const Guard = ({ allow, children }) => {
  const { person } = useSession();
  return allow(person) ? children : <Navigate to="/" replace />;
};

const Root = () => {
  const { ready, person, error } = useSession();
  if (!ready) return <div className="p-8 text-slate-500" data-testid="app-loading">Loading…</div>;
  if (error) return <div role="alert" className="p-8 text-red-700">{error}</div>;
  if (!person) return <PersonPicker />;
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="availability" element={<MyAvailability />} />
        <Route path="rota" element={<MyRota />} />
        <Route path="planner" element={<Guard allow={isManager}><Planner /></Guard>} />
        <Route path="coverage" element={<Guard allow={isManager}><Coverage /></Guard>} />
        <Route path="publish" element={<Guard allow={isManager}><Publish /></Guard>} />
        <Route path="admin" element={<Guard allow={(p) => p.role === "admin"}><Admin /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

function App() {
  return (
    <div className="App">
      <SessionProvider>
        <HashRouter>
          <Root />
        </HashRouter>
        <Toaster position="bottom-center" richColors />
      </SessionProvider>
    </div>
  );
}

export default App;
