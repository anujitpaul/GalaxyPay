import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BalanceHero } from '@/components/BalanceHero'
import { Header } from '@/components/Header'
import { History } from '@/components/History'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ReceiveSheet } from '@/components/ReceiveSheet'
import { SendSheet } from '@/components/SendSheet'
import { AssistantButton, AssistantSheet } from '@/components/assistant/AssistantSheet'
import { DueBanner, ScheduledPayments } from '@/components/schedules/ScheduledPayments'
import { ScheduleSheet } from '@/components/schedules/ScheduleSheet'
import { SwapSheet } from '@/components/swap/SwapSheet'
import { useTheme } from '@/hooks/useTheme'
import { useSchedules } from '@/hooks/useSchedules'
import { useTokenBalances } from '@/hooks/useTokenBalances'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { useWallet } from '@/hooks/useWallet'
import { historyKey } from '@/hooks/useHistory'
import { swapHistoryKey } from '@/hooks/useSwapHistory'
import type { AssistantAction } from '@/lib/assistant'
import type { Schedule } from '@/lib/schedules'
import { CHAIN_NAME } from '@/lib/network'
import type { SwapSymbol } from '@/lib/swapTokens'

type Panel = 'send' | 'receive' | 'swap' | 'assistant' | 'schedule' | null

interface SendPrefill { id: number; to?: string; amount?: string; note?: string; scheduleId?: string }
interface SwapPrefill { id: number; tokenIn: SwapSymbol; tokenOut: SwapSymbol; amount?: string }

export default function App() {
  const { theme, toggle } = useTheme()
  const wallet = useWallet()
  const queryClient = useQueryClient()
  const balance = useUsdcBalance(wallet.address)
  const { balances: tokenBalances } = useTokenBalances(wallet.address)
  const schedules = useSchedules(wallet.address)
  const [panel, setPanel] = useState<Panel>(null)
  const [sendPrefill, setSendPrefill] = useState<SendPrefill | undefined>()
  const [swapPrefill, setSwapPrefill] = useState<SwapPrefill | undefined>()

  // The assistant only opens a screen with values filled in. The user still reviews and confirms.
  const runAssistantAction = (action: AssistantAction) => {
    if (action.kind === 'send') {
      setSendPrefill((p) => ({ id: (p?.id ?? 0) + 1, to: action.to, amount: action.amount, note: action.note }))
      setPanel('send')
    } else if (action.kind === 'swap') {
      setSwapPrefill((p) => ({ id: (p?.id ?? 0) + 1, tokenIn: action.tokenIn, tokenOut: action.tokenOut, amount: action.amount }))
      setPanel('swap')
    } else {
      setPanel('receive')
    }
  }

  // A recurring payment opens the normal Send form, filled in. The user reviews and confirms in their wallet.
  const paySchedule = (s: Schedule) => {
    setSendPrefill((p) => ({ id: (p?.id ?? 0) + 1, to: s.to, amount: s.amount, note: s.note, scheduleId: s.id }))
    setPanel('send')
  }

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
        network={!wallet.isConnected ? 'idle' : wallet.wrongNetwork ? 'wrong' : 'ok'}
      />

      <main className="mx-auto grid w-full max-w-5xl gap-5 px-4 sm:px-6 lg:grid-cols-5">
        {wallet.address && (
          <div className="lg:col-span-5 empty:hidden">
            <DueBanner schedules={schedules.schedules} now={schedules.now} wrongNetwork={wallet.wrongNetwork} onPay={paySchedule} />
          </div>
        )}
        <div className="space-y-5 lg:col-span-2">
          <div className="rise" style={{ '--i': 0 } as React.CSSProperties}>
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
            eurcRaw={tokenBalances.EURC}
          />
          </div>
          <div className="rise" style={{ '--i': 1 } as React.CSSProperties}>
            <NetworkStatus isConnected={wallet.isConnected} wrongNetwork={wallet.wrongNetwork} switching={wallet.isSwitching} onSwitch={() => void wallet.switchNetwork()} />
          </div>
          <div className="rise" style={{ '--i': 2 } as React.CSSProperties}>
            <ScheduledPayments
              address={wallet.address}
              schedules={schedules.schedules}
              now={schedules.now}
              wrongNetwork={wallet.wrongNetwork}
              onNew={() => setPanel('schedule')}
              onPay={paySchedule}
              onTogglePause={schedules.setPaused}
              onDelete={schedules.remove}
            />
          </div>
        </div>

        <div className="rise lg:col-span-3" style={{ '--i': 3 } as React.CSSProperties}>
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
        prefill={sendPrefill}
        onPaid={schedules.markPaid}
      />
      <SwapSheet
        open={panel === 'swap'}
        onClose={() => setPanel(null)}
        address={wallet.address}
        nativeRaw={balance.nativeRaw}
        wrongNetwork={wallet.wrongNetwork}
        onSwitchNetwork={() => void wallet.switchNetwork()}
        onSettled={onSettled}
        prefill={swapPrefill}
      />
      <ReceiveSheet open={panel === 'receive'} onClose={() => setPanel(null)} address={wallet.address} />
      <ScheduleSheet open={panel === 'schedule'} onClose={() => setPanel(null)} owner={wallet.address} onSave={schedules.add} />
      <AssistantSheet open={panel === 'assistant'} onClose={() => setPanel(null)} address={wallet.address} wrongNetwork={wallet.wrongNetwork} onAction={runAssistantAction} />
      {panel === null && <AssistantButton onClick={() => setPanel('assistant')} />}
    </div>
  )
}
