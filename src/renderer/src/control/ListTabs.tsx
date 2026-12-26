export type ListTab = 'lesson' | 'recent' | 'plan' | 'memory'

const TABS: { id: ListTab; label: string }[] = [
  { id: 'lesson', label: 'Lesson' },
  { id: 'recent', label: 'Recent' },
  { id: 'plan', label: 'Plan' },
  { id: 'memory', label: 'Memory' },
]

interface Props {
  active: ListTab
  onChange(tab: ListTab): void
}

export function ListTabs({ active, onChange }: Props) {
  return (
    <div className="list-tabs" role="tablist">
      {TABS.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          className={t.id === active ? 'list-tab is-active' : 'list-tab'}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
