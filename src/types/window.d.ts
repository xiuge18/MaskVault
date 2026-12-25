import type { MaskVaultApi } from '../../electron/preload';

declare global {
  interface Window {
    maskvault: MaskVaultApi;
  }
}

export {};
