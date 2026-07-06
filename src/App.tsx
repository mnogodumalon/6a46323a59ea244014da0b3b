import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import BaustellenPage from '@/pages/BaustellenPage';
import BaustellenDetailPage from '@/pages/BaustellenDetailPage';
import GewerkePage from '@/pages/GewerkePage';
import GewerkeDetailPage from '@/pages/GewerkeDetailPage';
import AufgabenPage from '@/pages/AufgabenPage';
import AufgabenDetailPage from '@/pages/AufgabenDetailPage';
import PublicFormBaustellen from '@/pages/public/PublicForm_Baustellen';
import PublicFormGewerke from '@/pages/public/PublicForm_Gewerke';
import PublicFormAufgaben from '@/pages/public/PublicForm_Aufgaben';
// <public:imports>
// </public:imports>
// <custom:imports>
const AufgabeAnlegenPage = lazy(() => import('@/pages/intents/AufgabeAnlegenPage'));
const BaustelleAbschliessenPage = lazy(() => import('@/pages/intents/BaustelleAbschliessenPage'));
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a463109f7a4549941655156" element={<PublicFormBaustellen />} />
              <Route path="public/6a46310c9e37fda7b57c087f" element={<PublicFormGewerke />} />
              <Route path="public/6a46310d97d07bdac5950888" element={<PublicFormAufgaben />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<DashboardOverview />} />
                <Route path="baustellen" element={<BaustellenPage />} />
                <Route path="baustellen/:id" element={<BaustellenDetailPage />} />
                <Route path="gewerke" element={<GewerkePage />} />
                <Route path="gewerke/:id" element={<GewerkeDetailPage />} />
                <Route path="aufgaben" element={<AufgabenPage />} />
                <Route path="aufgaben/:id" element={<AufgabenDetailPage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                <Route path="intents/aufgabe-anlegen" element={<Suspense fallback={null}><AufgabeAnlegenPage /></Suspense>} />
                <Route path="intents/baustelle-abschliessen" element={<Suspense fallback={null}><BaustelleAbschliessenPage /></Suspense>} />
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
