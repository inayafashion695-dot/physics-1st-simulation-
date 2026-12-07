/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProgressProvider } from './hooks/useProgress';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ChaptersPage } from './pages/ChaptersPage';
import { FormulasPage } from './pages/FormulasPage';
import { ProgressPage } from './pages/ProgressPage';
import { SimulationPage } from './pages/SimulationPage';

export default function App() {
  return (
    <ProgressProvider>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/labs" element={<ChaptersPage />} />
            <Route path="/formulas" element={<FormulasPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/sim/:slug" element={<SimulationPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </ProgressProvider>
  );
}
