/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional https backup RPC for Arc Mainnet, used only if the official RPC fails. */
  readonly VITE_ARC_BACKUP_RPC_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
