import { lazy, Suspense, useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BalanceHero } from '@/components/BalanceHero'
import { Header } from '@/components/Header'
import { History } from '@/components/History'
import { NetworkStatus } from '@/components/NetworkStatus'
import { SendSheet } from '@/components/SendSheet'
import { ActionCards } from '@/components/ActionCards'
import { AssistantButton } from '@/components/assistant/AssistantButton'
import { BottomNav, Sidebar } from '@/components/layout/nav'
import { NetworkBanner } from '@/components/layout/NetworkBanner'
import type { NavKey } from '@/components/layout/nav'
import { MerchantCard } from '@/components/merchant/MerchantCard'
import { PayRequestBanner } from '@/components/merchant/PayRequestBanner'
import { DueBanner, ScheduledPayments } from '@/components/schedules/ScheduledPayments'
import { useTheme } from '@/hooks/useTheme'
import { useMerchant } from '@/hooks/useMerchant'
import { useSchedules } from '@/hooks/useSchedules'
import { useTokenBalances } from '@/hooks/useTokenBalances'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { useWallet } from '@/hooks/useWallet'
import { historyKey } from '@/hooks/useHistory'
import { swapHistoryKey } from '@/hooks/useSwapHistory'
import type { AssistantAction } from '@/lib/assistant'
import { parsePayLink } from '@/lib/merchant'
import type { PayLink } from '@/lib/merchant'
import type { Schedule } from '@/lib/schedules'
import { CHAIN_NAME } from '@/lib/network'
import type { SwapSymbol } from '@/lib/swapTokens'

// Heavier, less-used screens load on first open so the dashboard stays fast on phones.
const ReceiveSheet = lazy(() => import('@/components/ReceiveSheet').then((m) => ({ default: m.ReceiveSheet })))
const SwapSheet = lazy(() => import('@/components/swap/SwapSheet').then((m) => ({ default: m.SwapSheet })))
const ScheduleSheet = lazy(() => import('@/components/schedules/ScheduleSheet').then((m) => ({ default: m.ScheduleSheet })))
const MerchantSheet = lazy(() => import('@/components/merchant/MerchantSheet').then((m) => ({ default: m.MerchantSheet })))
const AssistantSheet = lazy(() => import('@/components/assistant/AssistantSheet').then((m) => ({ default: m.AssistantSheet })))

/** True from the first time `open` is true, so a lazy screen is fetched once and then stays mounted. */
function useEverOpened(open: boolean) {
  const [seen, setSeen] = useState(open)
  if (open && !seen) setSeen(true)
  return seen
}

type Panel = 'send' | 'receive' | 'swap' | 'assistant' | 'schedule' | 'merchant' | null

interface SendPrefill { id: number; to?: string; amount?: string; note?: string; scheduleId?: string }
interface SwapPrefill { id: number; tokenIn: SwapSymbol; tokenOut: SwapSymbol; amount?: string }

export default function App() {
  const { theme, toggle } = useTheme()
  const wallet = useWallet()
  const queryClient = useQueryClient()
  const balance = useUsdcBalance(wallet.address)
  const { balances: tokenBalances } = useTokenBalances(wallet.address)
  const schedules = useSchedules(wallet.address)
  const merchant = useMerchant(wallet.address)
  const [merchantTarget, setMerchantTarget] = useState<{ n: number; id?: string }>({ n: 0 })
  // A payment link opened in this app (customer side). Kept until the user pays or dismisses it.
  const [payLink, setPayLink] = useState(() => parsePayLink(window.location.search))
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

  const openMerchant = (id?: string) => {
    setMerchantTarget((t) => ({ n: t.n + 1, id }))
    setPanel('merchant')
  }
  const dismissPayLink = () => {
    setPayLink(null)
    window.history.replaceState(null, '', window.location.pathname)
  }
  // Opens the normal Send form with the merchant's details filled in. The user reviews and confirms.
  const payMerchantLink = (link: PayLink) => {
    const note = [link.merchantName, link.ref].filter(Boolean).join(' - ').slice(0, 120)
    setSendPrefill((p) => ({ id: (p?.id ?? 0) + 1, to: link.to, amount: link.amount, note: note || undefined }))
    setPanel('send')
  }

  const { refetch: refetchBalance } = balance
  const address = wallet.address
  const onSettled = useCallback(() => {
    void refetchBalance()
    void queryClient.invalidateQueries({ queryKey: historyKey(address) })
    void queryClient.invalidateQueries({ queryKey: swapHistoryKey(address) })
  }, [refetchBalance, queryClient, address])

  const everSwap = useEverOpened(panel === 'swap')
  const everReceive = useEverOpened(panel === 'receive')
  const everSchedule = useEverOpened(panel === 'schedule')
  const everAssistant = useEverOpened(panel === 'assistant')
  const everMerchant = useEverOpened(panel === 'merchant')

  const network = !wallet.isConnected ? 'idle' : wallet.wrongNetwork ? 'wrong' : 'ok'
  const active: NavKey = panel === 'send' || panel === 'receive' || panel === 'swap' ? panel : 'dashboard'
  const connecting = wallet.isConnecting || wallet.isReconnecting

  // Send, Receive and Swap need a wallet: without one, the navigation starts the connection instead.
  const navigate = (key: NavKey) => {
    if (key === 'dashboard') {
      setPanel(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (!wallet.address) void wallet.connect()
    else setPanel(key)
  }
  const stage = (i: number) => ({ '--i': i }) as React.CSSProperties

  return (
    <div className="min-h-dvh lg:pl-64">
      <Sidebar active={active} onNavigate={navigate} onOpenSchedule={() => setPanel('schedule')} onOpenMerchant={() => openMerchant()} onOpenAssistant={() => setPanel('assistant')} network={network} />
      <Header
        theme={theme}
        onToggleTheme={toggle}
        address={wallet.address}
        connecting={connecting}
        onConnect={() => void wallet.connect()}
        onDisconnect={wallet.disconnect}
        network={network}
        title="Dashboard"
      />

      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 lg:px-8 lg:pb-12">
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-12">
          {wallet.wrongNetwork && (
            <div className="min-w-0 md:col-span-2 lg:col-span-12">
              <NetworkBanner switching={wallet.isSwitching} onSwitch={() => void wallet.switchNetwork()} />
            </div>
          )}

          {payLink && (
            <div className="min-w-0 md:col-span-2 lg:col-span-12">
              <PayRequestBanner
                parsed={payLink}
                now={merchant.now}
                connected={Boolean(wallet.address)}
                wrongNetwork={wallet.wrongNetwork}
                onPay={payMerchantLink}
                onConnect={() => void wallet.connect()}
                onDismiss={dismissPayLink}
              />
            </div>
          )}

          {wallet.address && (
            <div className="min-w-0 empty:hidden md:col-span-2 lg:col-span-12">
              <DueBanner schedules={schedules.schedules} now={schedules.now} wrongNetwork={wallet.wrongNetwork} onPay={paySchedule} />
            </div>
          )}

          <div className="rise min-w-0 md:col-span-2 lg:col-span-7" style={stage(0)}>
            <BalanceHero
              address={wallet.address}
              balanceRaw={wallet.wrongNetwork ? undefined : balance.raw}
              loading={balance.isLoading}
              balanceError={balance.isError && !wallet.wrongNetwork}
              wrongNetwork={wallet.wrongNetwork}
              connecting={connecting}
              hasWallet={wallet.hasWallet}
              walletError={wallet.error}
              onConnect={() => void wallet.connect()}
              onSend={() => setPanel('send')}
              onReceive={() => setPanel('receive')}
              onSwap={() => setPanel('swap')}
              eurcRaw={tokenBalances.EURC}
            />
          </div>

          <div className="rise order-last min-w-0 md:col-span-1 lg:order-none lg:col-span-5" style={stage(1)}>
            <NetworkStatus isConnected={wallet.isConnected} wrongNetwork={wallet.wrongNetwork} switching={wallet.isSwitching} onSwitch={() => void wallet.switchNetwork()} />
          </div>

          <div className="rise min-w-0 md:col-span-2 lg:col-span-12" style={stage(2)}>
            <ActionCards
              connected={Boolean(wallet.address)}
              onConnect={() => void wallet.connect()}
              onSend={() => setPanel('send')}
              onReceive={() => setPanel('receive')}
              onSwap={() => setPanel('swap')}
            />
          </div>

          <div className="rise min-w-0 md:col-span-2 lg:col-span-12 xl:col-span-8" style={stage(3)}>
            <History address={wallet.address} />
          </div>

          <div className="rise grid min-w-0 content-start gap-4 sm:gap-5 md:col-span-2 md:grid-cols-2 lg:col-span-12 xl:col-span-4 xl:grid-cols-1" style={stage(4)}>
            <div className="min-w-0">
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
            <div className="min-w-0">
              <MerchantCard
                address={wallet.address}
                requests={merchant.requests}
                now={merchant.now}
                detection={merchant.detection}
                onNew={() => openMerchant()}
                onOpen={(id) => openMerchant(id)}
              />
            </div>
          </div>
        </div>

        <footer className="mt-8 text-center text-xs" style={{ color: 'var(--subtle)' }}>
          {`Running on ${CHAIN_NAME}. Transfers use real USDC and cannot be reversed. `}
          GalaxyPay never asks for your private key or seed phrase.
        </footer>
      </main>

      <BottomNav active={active} onNavigate={navigate} />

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
      <Suspense fallback={null}>
        {everSwap && (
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
        )}
        {everReceive && <ReceiveSheet open={panel === 'receive'} onClose={() => setPanel(null)} address={wallet.address} />}
        {everSchedule && <ScheduleSheet open={panel === 'schedule'} onClose={() => setPanel(null)} owner={wallet.address} onSave={schedules.add} />}
        {everMerchant && (
          <MerchantSheet
            open={panel === 'merchant'}
            onClose={() => setPanel(null)}
            address={wallet.address}
            requests={merchant.requests}
            now={merchant.now}
            detection={merchant.detection}
            create={merchant.create}
            cancel={merchant.cancel}
            remove={merchant.remove}
            target={merchantTarget}
          />
        )}
        {everAssistant && <AssistantSheet open={panel === 'assistant'} onClose={() => setPanel(null)} address={wallet.address} wrongNetwork={wallet.wrongNetwork} onAction={runAssistantAction} />}
      </Suspense>
      {panel === null && <AssistantButton onClick={() => setPanel('assistant')} />}
    </div>
  )
}
