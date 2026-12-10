import { useEffect, useState } from 'react'
import { CalendarCheck, Code2, MessageSquare, Settings as Cog, Zap } from 'lucide-react'
import ChatView from './views/ChatView'
import PlannerView from './views/PlannerView'
import PromptsView from './views/PromptsView'
import SettingsView from './views/SettingsView'
import LockScreen from './components/LockScreen'
import SetPasscode from './components/SetPasscode'
import { isLocked, lock, useSettings } from './lib/settings'
import type { Mode } from './lib/db'

type Tab = 'chat' | 'dev' | 'planner' | 'prompts' | 'settings'

const TABS: { id: Tab; label: string; icon: typeof MessageSquare }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'dev', label: 'Dev', icon: Code2 },
  { id: 'planner', label: 'Planner', icon: CalendarCheck },
  { id: 'prompts', label: 'Prompts', icon: Zap },
  { id: 'settings', label: 'Settings', icon: Cog },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('chat')
  const [pending, setPending] = useState<{ mode: Mode; text: string } | null>(null)
  const goSettings = () => setTab('settings')
  const settings = useSettings()

  // Auto-lock when the app has been in the background for 5 minutes.
  useEffect(() => {
    let hiddenAt = 0
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) lock()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  if (isLocked(settings)) return <LockScreen />
  if (settings.apiKey && !settings.apiKeyEnc) return <SetPasscode />

  return (
    <div className="safe-top flex h-full flex-col">
      <main className="min-h-0 flex-1">
        {(tab === 'chat' || tab === 'dev') && (
          <ChatView
            key={tab}
            mode={tab}
            pending={pending?.mode === tab ? pending.text : null}
            onPendingConsumed={() => setPending(null)}
            goSettings={goSettings}
          />
        )}
        {tab === 'planner' && <PlannerView goSettings={goSettings} />}
        {tab === 'prompts' && (
          <PromptsView
            onRun={(mode, text) => {
              setPending({ mode, text })
              setTab(mode)
            }}
          />
        )}
        {tab === 'settings' && <SettingsView />}
      </main>

      <nav className="safe-bottom border-t border-line bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${tab === t.id ? 'text-brand' : 'text-mute'}`}
            >
              <t.icon size={20} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
