const PWA_SHELL_READY_DELAY_MS = 420;

export async function waitForAppShellReady(): Promise<void> {
  await Promise.all([
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, PWA_SHELL_READY_DELAY_MS);
    }),
    document.fonts?.ready ?? Promise.resolve(),
  ]);
}
