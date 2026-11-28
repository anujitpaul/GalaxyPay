import { useCallback, useMemo, useState } from 'react'
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'
import { describeError } from '@/lib/errors'
import { TARGET_CHAIN_ID } from '@/lib/network'

/** MetaMask connection state, network detection and switching, with readable errors. */
export function useWallet() {
  const { address, chainId, isConnected, isConnecting, isReconnecting } = useAccount()
  const { connectAsync, connectors, isPending: connectPending } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChainAsync, isPending: switchPending } = useSwitchChain()
  const [error, setError] = useState<string | null>(null)

  // Prefer the MetaMask provider announced via EIP-6963, fall back to any injected wallet.
  const connector = useMemo(
    () => connectors.find((c) => c.id.startsWith('io.metamask')) ?? connectors.find((c) => c.type === 'injected'),
    [connectors],
  )

  const connect = useCallback(async () => {
    setError(null)
    if (!connector) {
      setError('No wallet detected. Install MetaMask, then reload this page.')
      return
    }
    try {
      await connectAsync({ connector, chainId: TARGET_CHAIN_ID })
    } catch (e) {
      const { rejected, message } = describeError(e)
      setError(rejected ? 'Connection request was rejected. Try again when you are ready.' : message)
    }
  }, [connector, connectAsync])

  const switchNetwork = useCallback(async () => {
    setError(null)
    try {
      // wagmi asks the wallet to add Arc to MetaMask if it does not know the network yet.
      await switchChainAsync({ chainId: TARGET_CHAIN_ID })
    } catch (e) {
      const { rejected, message } = describeError(e)
      setError(rejected ? 'Network switch was cancelled in your wallet.' : message)
    }
  }, [switchChainAsync])

  const disconnectWallet = useCallback(() => {
    setError(null)
    disconnect()
  }, [disconnect])

  return {
    address,
    chainId,
    isConnected,
    isConnecting: isConnecting || connectPending,
    isReconnecting,
    wrongNetwork: isConnected && chainId !== TARGET_CHAIN_ID,
    isSwitching: switchPending,
    hasWallet: Boolean(connector),
    error,
    clearError: () => setError(null),
    connect,
    disconnect: disconnectWallet,
    switchNetwork,
  }
}
