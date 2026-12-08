/// <reference types="vite/client" />

interface ViteTypeOptions {
  // Disallow import.meta.env keys that are not declared on ImportMetaEnv.
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string
  readonly VITE_ADSENSE_CLIENT: string
  readonly VITE_ADSENSE_SLOT: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
