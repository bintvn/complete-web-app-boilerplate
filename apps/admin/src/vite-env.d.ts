/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_APP_NAME?: string;
  readonly VITE_ENABLE_SIGN_UP?: string;
  readonly VITE_THEME_LOCALSTORAGE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
