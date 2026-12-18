import { mkdirSync, rmSync } from 'node:fs'
import { userInfo } from 'node:os'
import { join } from 'node:path'

/**
 * Returns the path, or throws when it holds the Windows user name: videos show some folders on screen (08, 11, 14), and a
 * user name must never appear in a video. They are safe only while the repo is somewhere like D:\Source.
 */
export function assertShowable(path: string, user = userInfo().username): string {
  if (user !== '' && path.toLowerCase().includes(user.toLowerCase())) {
    throw new Error(
      `The folder ${path} would be shown in a video, but it holds the Windows user name "${user}". ` +
        'Move the repo to a folder outside your user folder (such as D:\\Source) and record again.',
    )
  }
  return path
}

/** A fresh, empty, git-ignored folder under videos/recordings for files a video shows on screen. */
export function workFolder(root: string, parts: string[], user = userInfo().username): string {
  const dir = assertShowable(join(root, 'videos', 'recordings', ...parts), user)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  return dir
}
