/** Watches which monitor the study window is on. A drag counts only once it has settled. */
export class HomeMonitor {
  private id: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly current: () => number,
    private readonly onChange: () => void,
    private readonly settleMs = 250,
  ) {}

  /** The display has been placed for the monitor the study window is on now. */
  seen(): void {
    this.id = this.current()
  }

  moved(): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      if (this.current() !== this.id) this.onChange()
    }, this.settleMs)
  }

  stop(): void {
    clearTimeout(this.timer)
  }
}
