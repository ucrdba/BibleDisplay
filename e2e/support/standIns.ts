import type { ElectronApplication } from '@playwright/test'

/*
 * Stand-ins for what a person would do outside the app, shared by the e2e tests and the video recorder:
 * - Open/save dialogs are replaced in the main process; each stub records what the app asked for.
 * - The clipboard is a fake kept in the main process (the app's clipboard IPC reads and writes it), so the
 *   user's own clipboard is left alone.
 * Both keep their state in globalThis.e2e in the app's main process.
 */

export interface DialogCall {
  kind: 'save' | 'open'
  title: string
  defaultPath: string
}

export interface E2eState {
  dialogs: DialogCall[]
  clip: string
}

export type WithE2e = typeof globalThis & { e2e: E2eState }

/** Replaces Electron's clipboard text methods with a fake kept in globalThis.e2e.clip. */
export async function installClipboardStandIn(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ clipboard }) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], clip: '' }
    // Async, as Electron's own clipboard methods are typed.
    clipboard.readText = async () => g.e2e.clip
    clipboard.writeText = async (text: string) => {
      g.e2e.clip = text
    }
  })
}

/** Replaces the open/save dialogs; null answers as if the dialog was cancelled. Clears the record of dialogs asked for. */
export async function stubDialogs(app: ElectronApplication, o: { save?: string | null; open?: string | null }): Promise<void> {
  await app.evaluate(({ dialog }, o) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], clip: '' }
    const e2e = g.e2e
    e2e.dialogs = []
    const opts = (args: unknown[]) => (args[args.length - 1] ?? {}) as { title?: string; defaultPath?: string }
    dialog.showSaveDialog = (async (...args: unknown[]) => {
      e2e.dialogs.push({ kind: 'save', title: opts(args).title ?? '', defaultPath: opts(args).defaultPath ?? '' })
      return o.save ? { canceled: false, filePath: o.save } : { canceled: true, filePath: '' }
    }) as typeof dialog.showSaveDialog
    dialog.showOpenDialog = (async (...args: unknown[]) => {
      e2e.dialogs.push({ kind: 'open', title: opts(args).title ?? '', defaultPath: opts(args).defaultPath ?? '' })
      return o.open ? { canceled: false, filePaths: [o.open] } : { canceled: true, filePaths: [] }
    }) as typeof dialog.showOpenDialog
  }, { save: o.save ?? null, open: o.open ?? null })
}

/** The dialogs the app asked for since the last stubDialogs. */
export function dialogsAsked(app: ElectronApplication): Promise<DialogCall[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.dialogs)
}

/** Puts text on the fake clipboard. */
export async function setClipboard(app: ElectronApplication, text: string): Promise<void> {
  await app.evaluate((_e, t) => {
    ;(globalThis as WithE2e).e2e.clip = t
  }, text)
}

/** The fake clipboard's text. */
export function getClipboard(app: ElectronApplication): Promise<string> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.clip)
}
