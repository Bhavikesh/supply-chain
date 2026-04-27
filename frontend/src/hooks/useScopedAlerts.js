import useApi from './useApi'
import { getAlerts } from '../lib/api'
import useCompanyScope from './useCompanyScope'
import { getScopedAlerts } from '../lib/companyScope'

export default function useScopedAlerts() {
  const { suppliers } = useCompanyScope()
  const { data } = useApi(getAlerts, [])

  const alerts = getScopedAlerts(data?.alerts ?? [], suppliers)
  const activeAlerts = alerts.filter((alert) => alert.status === 'active')

  return { alerts, activeAlerts }
}
