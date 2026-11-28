import { View } from 'react-native'
import { getProviderDisplayName } from '../../../src/shared/agent-usage/display/usage-provider-windows'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { AccountsSnapshot } from './accounts-snapshot'
import { ProviderUsageWindows } from './ProviderUsageWindows'
import { UsageStatusNote } from './usage/UsageStatusNote'
import { getOtherUsageProviders } from './usage/usage-selectors'

/** Every other provider desktop shows usage for; usage only, since their accounts are managed on desktop. */
export function MobileAccountsOtherAgents({
  snapshot,
  now
}: {
  snapshot: AccountsSnapshot
  now: number
}) {
  const t = useMobileTranslation()
  const providers = getOtherUsageProviders(snapshot)
  if (providers.length === 0) {
    return null
  }
  return (
    <View>
      <SectionHeader title={t('accounts.screen.otherAgents', 'Other agents')} />
      <ListGroup>
        {providers.map((limits) => (
          <ListRow
            key={limits.provider}
            title={getProviderDisplayName(limits.provider)}
            leading={<MobileAgentIcon agentId={limits.provider} size={16} />}
            detail={
              <>
                <ProviderUsageWindows limits={limits} now={now} />
                <UsageStatusNote limits={limits} />
              </>
            }
          />
        ))}
      </ListGroup>
    </View>
  )
}
