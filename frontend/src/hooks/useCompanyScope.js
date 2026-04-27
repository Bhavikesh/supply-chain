import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getMyChain } from '../lib/api'

const EMPTY_CHAIN = { suppliers: [], links: [], direct_supplier_ids: [], total: 0 }
const COMPANY_SCOPE_UPDATED_EVENT = 'company-scope:updated'

export function invalidateCompanyScope() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(COMPANY_SCOPE_UPDATED_EVENT))
}

export default function useCompanyScope() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const [loading, setLoading] = useState(true)
  const [chain, setChain] = useState(EMPTY_CHAIN)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const handleScopeUpdate = () => setRefreshKey((current) => current + 1)
    window.addEventListener(COMPANY_SCOPE_UPDATED_EVENT, handleScopeUpdate)

    return () => window.removeEventListener(COMPANY_SCOPE_UPDATED_EVENT, handleScopeUpdate)
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!isAuthenticated || !user?.email) {
      setChain(EMPTY_CHAIN)
      setLoading(false)
      return
    }

    setLoading(true)
    getMyChain(user.email, { name: user.name, company: user.company })
      .then((data) => {
        setChain({
          suppliers: data?.suppliers || [],
          links: data?.links || [],
          direct_supplier_ids: data?.direct_supplier_ids || [],
          total: data?.total || 0,
        })
      })
      .catch(() => {
        setChain(EMPTY_CHAIN)
      })
      .finally(() => setLoading(false))
  }, [authLoading, isAuthenticated, user?.email, user?.name, user?.company, refreshKey])

  const suppliers = chain.suppliers || []
  const links = chain.links || []
  const industries = [...new Set(suppliers.map((s) => s.industry))]
  const supplierIds = new Set(suppliers.map((s) => s.id))

  return {
    loadingScope: authLoading || loading,
    hasSuppliers: suppliers.length > 0,
    suppliers,
    links,
    industries,
    supplierIds,
    directSupplierIds: new Set(chain.direct_supplier_ids || []),
  }
}
