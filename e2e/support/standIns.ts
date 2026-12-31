import type { ElectronApplication, Page } from '@playwright/test'

/*
 * Stand-ins for what a person would do outside the app, shared by the e2e tests and the video recorder:
 * - Open/save dialogs are replaced in the main process; each stub records what the app asked for.
 * - shell.openPath is replaced so no program starts; the paths the app asked to open are recorded.
 * - shell.openExternal is replaced so no browser starts; the addresses are recorded.
 * All keep their state in globalThis.e2e in the app's main process.
 */

export interface DialogCall {
  kind: 'save' | 'open'
  title: string
  defaultPath: string
}

export interface E2eState {
  dialogs: DialogCall[]
  opened: string[]
  /** Addresses shell.openExternal was asked to open. */
  external?: string[]
}

export type WithE2e = typeof globalThis & { e2e: E2eState }

/** Replaces the open/save dialogs; null answers as if the dialog was cancelled. Clears the record of dialogs asked for. */
export async function stubDialogs(app: ElectronApplication, o: { save?: string | null; open?: string | null }): Promise<void> {
  await app.evaluate(({ dialog }, o) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], opened: [] }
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

/** Chooses in Settings how the tabs of My Work show what they can do. */
export async function workButtons(page: Page, choice: string): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('radio', { name: choice }).check()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
}

/** The dialogs the app asked for since the last stubDialogs. */
export function dialogsAsked(app: ElectronApplication): Promise<DialogCall[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.dialogs)
}

/** Replaces shell.openPath so no program starts; records the paths the app asked to open in globalThis.e2e.opened. */
export async function stubOpenPath(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], opened: [] }
    g.e2e.opened = []
    shell.openPath = async (path: string) => {
      g.e2e.opened.push(path)
      return ''
    }
  })
}

/** The paths the app asked to open since the last stubOpenPath. */
export function openedPaths(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.opened)
}

/** Replaces shell.openExternal so no browser starts; records the addresses in globalThis.e2e.external. */
export async function stubOpenExternal(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], opened: [] }
    g.e2e.external = []
    shell.openExternal = async (url: string) => {
      g.e2e.external!.push(url)
    }
  })
}

/** The addresses the app asked to open since the last stubOpenExternal. */
export function openedUrls(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.external ?? [])
}
