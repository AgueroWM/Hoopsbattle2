import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import { TournamentProvider, useTournament } from "./data/store";
import { Footer, MobileDock, TopNav } from "./components/Nav";
import Intro from "./components/Intro";
import { Spinner } from "./components/ui";
import { PageBoundary } from "./components/ErrorBoundary";
import EssaiBanner from "./components/EssaiBanner";
import OptionsPreview from "./components/OptionsPreview";
import { DunkAlert } from "./components/DunkAlert";
import Home from "./pages/Home";
import { on } from "./config/features";
import { ADMIN_PATH, CONSOLE_PATH } from "./config/acces";
import { SeoTags } from "./lib/seo";

const SlamDunk = lazy(() => import("./pages/SlamDunk"));
const DunkDemo = lazy(() => import("./pages/DunkDemo"));
const Live = lazy(() => import("./pages/Live"));
const Matches = lazy(() => import("./pages/Matches"));
const MatchPage = lazy(() => import("./pages/Match"));
const Players = lazy(() => import("./pages/Players"));
const Rankings = lazy(() => import("./pages/Rankings"));
const Feed = lazy(() => import("./pages/Feed"));
const PlayerPage = lazy(() => import("./pages/Player"));
const Teams = lazy(() => import("./pages/Teams"));
const TeamPage = lazy(() => import("./pages/Team"));
const Staff = lazy(() => import("./pages/Staff"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Hommage = lazy(() => import("./pages/Hommage"));
const EditionUne = lazy(() => import("./pages/EditionUne"));
const Ecran = lazy(() => import("./pages/Ecran"));
const Overlay = lazy(() => import("./pages/Overlay"));
const LaboIntro = lazy(() => import("./pages/LaboIntro"));
const LaboOptions = lazy(() => import("./pages/LaboOptions"));
const Admin = lazy(() => import("./pages/Admin"));
const Film = lazy(() => import("./pages/Film"));
const Tribunes = lazy(() => import("./pages/Tribunes"));
const Design = lazy(() => import("./pages/Design"));
const Labo = lazy(() => import("./pages/Labo"));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

function Shell() {
  const { t, error } = useTournament();
  const { pathname, search } = useLocation();
  const query = new URLSearchParams(search);
  const rehearsal = query.has('demo');
  // n'arrive que si même l'archive de secours n'a pas pu être lue (réseau coupé au tout premier chargement)
  if (error && !t)
    return (
      <div className="grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <div className="font-display text-5xl">PAS DE RÉSEAU</div>
          <p className="mt-3 text-sm text-chalk/65">
            Le site n’a pas pu se charger. Vérifie la connexion, puis réessaie.
          </p>
          <button
            className="btn btn-primary mt-6"
            onClick={() => location.reload()}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  return (
    <>
      <SeoTags />
      <TopNav />
      <main className="relative min-h-dvh">
        {!t ? (
          <Spinner label="Échauffement…" />
        ) : (
          <PageBoundary key={pathname}>
            <Suspense fallback={<Spinner />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/live" element={rehearsal ? <Admin><Live /></Admin> : <Live />} />
                <Route path="/live/:id" element={rehearsal ? <Admin><Live /></Admin> : <Live />} />
                <Route path="/matchs" element={<Matches />} />
                <Route path="/match/:id" element={<MatchPage />} />
                <Route path="/match/:id/film" element={<Film />} />
                <Route path="/joueurs" element={<Players />} />
                <Route path="/classements" element={<Rankings />} />
                <Route path="/feed" element={<Feed />} />
                <Route path="/joueur/:id" element={<PlayerPage />} />
                <Route path="/equipes" element={<Teams />} />
                <Route path="/equipe/:id" element={<TeamPage />} />
                <Route path="/edition-2" element={<Hommage editionId={1} />} />
                <Route path="/edition-1" element={<EditionUne />} />
                <Route path="/ecran" element={rehearsal || query.has('apercu') ? <Admin><Ecran /></Admin> : <Ecran />} />
                <Route path="/overlay" element={rehearsal ? <Admin><Overlay /></Admin> : <Overlay />} />
                <Route path="/labo" element={<Admin><Labo /></Admin>} />
                <Route path="/labo/intro" element={<Admin><LaboIntro /></Admin>} />
                <Route path="/labo/options" element={<Admin><LaboOptions /></Admin>} />
                <Route path="/slam-dunk" element={<SlamDunk />} />
                <Route path="/slam-dunk/demo" element={<DunkDemo />} />
                <Route path="/tribunes" element={<Admin><Tribunes /></Admin>} />
                <Route path="/design" element={<Admin><Design /></Admin>} />
                {/* l'organisation : une adresse envoyée seulement aux statisticiens (config/acces.ts) */}
                <Route path={ADMIN_PATH} element={<Admin />} />
                <Route path={`${CONSOLE_PATH}/*`} element={<Staff />} />
                <Route path={`${ADMIN_PATH}/:section`} element={<Admin />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </PageBoundary>
        )}
      </main>
      <Footer />
      <MobileDock />
      {t && on('bandeauSlamDunk') && <DunkAlert />}
      <EssaiBanner />
      <OptionsPreview />
    </>
  );
}

export default function App() {
  return (
    <TournamentProvider>
      <BrowserRouter>
        <ScrollTop />
        <Intro />
        <Shell />
      </BrowserRouter>
    </TournamentProvider>
  );
}
