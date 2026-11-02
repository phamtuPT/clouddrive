/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_STAGE?: string;
}

declare module "virtual:ext-api" {
  const operations: import("../extApiSpec").ExtOperation[];
  export default operations;
}
