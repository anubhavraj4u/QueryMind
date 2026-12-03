// Next.js made one route per folder (app/connect/page.tsx -> /connect).
// With react-router we list the routes ourselves in one place.
import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import ConnectPage from "./pages/ConnectPage";
import WorkspacePage from "./pages/WorkspacePage";
import BenchmarksPage from "./pages/BenchmarksPage";

// Per-page titles (Next.js did this with the metadata template).
const titles: Record<string, string> = {
  "/": "DBSynaptix",
  "/connect": "Connect | DBSynaptix",
  "/workspace": "Workspace | DBSynaptix",
  "/benchmarks": "Benchmarks | DBSynaptix",
};

// Jump to the top on page change, or to the #section if the link has one.
function PageEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    document.title = titles[pathname] ?? "DBSynaptix";
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <>
      <PageEffects />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/connect" element={<ConnectPage />} />
        <Route path="/workspace" element={<WorkspacePage />} />
        <Route path="/benchmarks" element={<BenchmarksPage />} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </>
  );
}
