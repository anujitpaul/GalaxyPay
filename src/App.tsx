import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BalanceHero } from '@/components/BalanceHero'
import { Header } from '@/components/Header'
import { History } from '@/components/History'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ReceiveSheet } from '@/components/ReceiveSheet'
import { SendSheet } from '@/components/SendSheet'
import { SwapSheet } from '@/components/swap/SwapSheet'
import { useTheme } from '@/hooks/useTheme'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { useWallet } from '@/hooks/useWallet'
import { historyKey } from '@/hooks/useHistory'
import { swapHistoryKey } from '@/hooks/useSwapHistory'
import { CHAIN_NAME } from '@/lib/network'

type Panel = 'send' | 'receive' | 'swap' | null

export default function App() {
  const { theme, toggle } = useTheme()
  const wallet = useWallet()
  const queryClient = useQueryClient()
  const balance = useUsdcBalance(wallet.address)
  const [panel, setPanel] = useState<Panel>(null)

  const { refetch: refetchBalance } = balance
  const address = wallet.address
  const onSettled = useCallback(() => {
    void refetchBalance()
    void queryClient.invalidateQueries({ queryKey: historyKey(address) })
    void queryClient.invalidateQueries({ queryKey: swapHistoryKey(address) })
  }, [refetchBalance, queryClient, address])

  return (
    <div className="min-h-dvh pb-20">
      <Header
        theme={theme}
        onToggleTheme={toggle}
        address={wallet.address}
        connecting={wallet.isConnecting || wallet.isReconnecting}
        onConnect={() => void wallet.connect()}
        onDisconnect={wallet.disconnect}
      />

      <main className="mx-auto grid w-full max-w-5xl gap-5 px-4 sm:px-6 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-2">
          <BalanceHero
            address={wallet.address}
            balanceRaw={wallet.wrongNetwork ? undefined : balance.raw}
            loading={balance.isLoading}
            balanceError={balance.isError && !wallet.wrongNetwork}
            wrongNetwork={wallet.wrongNetwork}
            connecting={wallet.isConnecting || wallet.isReconnecting}
            hasWallet={wallet.hasWallet}
            walletError={wallet.error}
            onConnect={() => void wallet.connect()}
            onSend={() => setPanel('send')}
            onReceive={() => setPanel('receive')}
            onSwap={() => setPanel('swap')}
          />
          <NetworkStatus isConnected={wallet.isConnected} wrongNetwork={wallet.wrongNetwork} switching={wallet.isSwitching} onSwitch={() => void wallet.switchNetwork()} />
        </div>

        <div className="lg:col-span-3">
          <History address={wallet.address} />
        </div>
      </main>

      <footer className="mx-auto mt-8 max-w-5xl px-4 text-center text-xs sm:px-6" style={{ color: 'var(--subtle)' }}>
        {`Running on ${CHAIN_NAME}. Transfers use real USDC and cannot be reversed. `}
        GalaxyPay never asks for your private key or seed phrase.
      </footer>

      <SendSheet
        open={panel === 'send'}
        onClose={() => setPanel(null)}
        address={wallet.address}
        balanceRaw={balance.raw}
        nativeRaw={balance.nativeRaw}
        wrongNetwork={wallet.wrongNetwork}
        onSwitchNetwork={() => void wallet.switchNetwork()}
        onSettled={onSettled}
      />
      <SwapSheet
        open={panel === 'swap'}
        onClose={() => setPanel(null)}
        address={wallet.address}
        nativeRaw={balance.nativeRaw}
        wrongNetwork={wallet.wrongNetwork}
        onSwitchNetwork={() => void wallet.switchNetwork()}
        onSettled={onSettled}
      />
      <ReceiveSheet open={panel === 'receive'} onClose={() => setPanel(null)} address={wallet.address} />
    </div>
  )
}
