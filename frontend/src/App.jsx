import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import EmptyCompanyState from './components/EmptyCompanyState'
import useCompanyScope from './hooks/useCompanyScope'
import Dashboard from './pages/Dashboard'
import SupplierGraph from './pages/SupplierGraph'
import RiskScoring from './pages/RiskScoring'
import DisruptionPrediction from './pages/DisruptionPrediction'
import SinglePointFailure from './pages/SinglePointFailure'
import AlternativeSuppliers from './pages/AlternativeSuppliers'
import Alerts from './pages/Alerts'
import Simulation from './pages/Simulation'
import Copilot from './pages/Copilot'
import SignIn from './pages/SignIn'
import SignUp from './pages/SignUp'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import MyChain from './pages/MyChain'

function Layout({ children }) {
  const location = useLocation()
  const { loadingScope, hasSuppliers } = useCompanyScope()

  const allowWithoutSuppliers = new Set(['/my-chain', '/copilot'])
  const shouldShowEmpty = !loadingScope && !hasSuppliers && !allowWithoutSuppliers.has(location.pathname)

  return (
    <div className="min-h-screen bg-slate-950">
      <Sidebar />
      <Header />
      <main className="ml-56 pt-14 min-h-screen">
        <div className="p-6 animate-fade-in">
          {shouldShowEmpty ? (
            <EmptyCompanyState />
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public auth routes */}
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Protected routes — redirect to /signin if not logged in */}
          <Route path="/" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
          <Route path="/graph" element={<ProtectedRoute><Layout><SupplierGraph /></Layout></ProtectedRoute>} />
          <Route path="/risk-scoring" element={<ProtectedRoute><Layout><RiskScoring /></Layout></ProtectedRoute>} />
          <Route path="/prediction" element={<ProtectedRoute><Layout><DisruptionPrediction /></Layout></ProtectedRoute>} />
          <Route path="/spof" element={<ProtectedRoute><Layout><SinglePointFailure /></Layout></ProtectedRoute>} />
          <Route path="/alternatives" element={<ProtectedRoute><Layout><AlternativeSuppliers /></Layout></ProtectedRoute>} />
          <Route path="/alerts" element={<ProtectedRoute><Layout><Alerts /></Layout></ProtectedRoute>} />
          <Route path="/simulation" element={<ProtectedRoute><Layout><Simulation /></Layout></ProtectedRoute>} />
          <Route path="/copilot" element={<ProtectedRoute><Layout><Copilot /></Layout></ProtectedRoute>} />
          <Route path="/my-chain" element={<ProtectedRoute><Layout><MyChain /></Layout></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
