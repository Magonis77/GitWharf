import { invoke } from "@tauri-apps/api/core";

declare global {
  interface Window {
    __TAURI__?: unknown;
  }
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && typeof window.__TAURI__ !== "undefined";
}

export async function invokeCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error("GitWharf backend is only available inside the Tauri app.");
  }

  return invoke<T>(command, args);
}
