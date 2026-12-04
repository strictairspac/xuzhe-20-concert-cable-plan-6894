import { Navigate, Route, Routes } from 'react-router-dom'
import Overview from './pages/Overview'
import Check from './pages/Check'
import Reports from './pages/Reports'
import Release from './pages/Release'
import { routes } from './core/workspace'

export default function WorkspaceRoutes() {
  return (
    <Routes>
      <Route path={routes[0]} element={<Overview />} />
      <Route path={routes[1]} element={<Check />} />
      <Route path={routes[2]} element={<Reports />} />
      <Route path={routes[3]} element={<Release />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
