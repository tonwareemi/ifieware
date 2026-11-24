/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Add autocomplete/types for your custom env variables here:
  readonly VITE_API_URL: string;
  readonly VITE_APP_TITLE: string;
  // readonly VITE_CUSTOM_VARIABLE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css';
declare module '*.scss';
declare module '*.module.css';
declare module '*.module.scss';