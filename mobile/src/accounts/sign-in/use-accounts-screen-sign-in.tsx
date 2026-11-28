// Accounts' Add account and Sign in: the computer's login, relayed through the sign-in sheet.
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Plus, User } from 'lucide-react-native'
import { getCodexAccountAuthWarning } from '../../../../src/shared/agent-accounts/codex/codex-account-auth-warning'
import { MOBILE_HOST_ACCOUNT_SIGN_IN_RUNTIME_CAPABILITY } from '../../../../src/shared/remote-runtime/protocol/account-runtime-capabilities'
import { TransientToast, useTransientToast } from '../../components/feedback/TransientToast'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../../theme/themed-styles'
import { stylesSheet } from '../mobile-accounts-screen-styles'
import { useRuntimeCapability } from '../../transport/connection/use-runtime-capability'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { AccountsSnapshot } from '../accounts-snapshot'
import type { ProviderKey } from '../usage/usage-selectors'
import { MobileHostAccountSignInSheet } from './MobileHostAccountSignInSheet'
import { useHostAccountSignIn, type HostAccountSignInTarget } from './use-host-account-sign-in'

export function useAccountsScreenSignIn(input: {
  client: RpcClient | null
  connected: boolean
  hostName: string
  bottomInset: number
  onSignedIn: () => void
}): {
  /** The computer can add and sign accounts in from here. */
  supported: boolean
  start: (target: HostAccountSignInTarget) => void
  /** The sheet and its toast, for the end of the screen. */
  overlay: ReactNode
} {
  const t = useMobileTranslation()
  const supported = useRuntimeCapability(
    input.client,
    input.connected,
    MOBILE_HOST_ACCOUNT_SIGN_IN_RUNTIME_CAPABILITY
  )
  const toast = useTransientToast()
  const signIn = useHostAccountSignIn(input.client, (account) => {
    input.onSignedIn()
    if (account) {
      toast.showToast(
        t('accounts.hostSignIn.signedInAs', 'Signed in as {{email}}', { email: account.email })
      )
    }
  })
  return {
    supported,
    start: signIn.start,
    overlay: (
      <>
        <MobileHostAccountSignInSheet
          target={signIn.target}
          open={signIn.open}
          view={signIn.view}
          hostName={input.hostName}
          onCancel={signIn.cancel}
          onRetry={signIn.start}
          submitCode={signIn.submitCode}
        />
        <TransientToast message={toast.message} bottomInset={input.bottomInset} />
      </>
    )
  }
}

/** The blue row that ends a provider's group, as Home's "Pair a computer" ends its list. */
export function AddAccountRow({ onPress }: { onPress: () => void }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  return (
    <ListRow
      leading={<Plus size={18} color={colors.accentBlue} strokeWidth={2.2} />}
      title={t('accounts.screen.addAccount', 'Add account')}
      accent
      onPress={onPress}
    />
  )
}

/** A computer that can't sign accounts in from here: the desktop does it. */
export function ManageOnDesktopHint() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.footerHint}>
      <User size={14} color={colors.textMuted} />
      <Text style={styles.footerHintText}>
        {t(
          'accounts.screen.manageAccountsHint',
          'Add or re-authenticate accounts from desktop Settings → Accounts.'
        )}
      </Text>
    </View>
  )
}

/** Claude's saved folder holds no login, or Codex reported its sign-in out of date. */
export function accountSignedOut(
  provider: ProviderKey,
  account: {
    id: string
    needsSignIn?: true
    managedHomeRuntime?: 'host' | 'wsl'
    wslDistro?: string | null
  },
  activeAccountId: string | null,
  snapshot: AccountsSnapshot
): boolean {
  if (provider === 'claude') {
    return account.needsSignIn === true
  }
  const limits = snapshot.rateLimits.codex
  return (
    getCodexAccountAuthWarning({
      limits: limits ? { status: limits.status, error: limits.error } : null,
      target: snapshot.rateLimits.codexTarget,
      runtime: { runtime: account.managedHomeRuntime ?? 'host', wslDistro: account.wslDistro },
      activeAccountId,
      accountId: account.id
    }) !== null
  )
}
