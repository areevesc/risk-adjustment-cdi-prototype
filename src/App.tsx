import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Shell } from './ui/Shell'
const ReviewPage = lazy(() => import('./features/Review').then((m) => ({ default: m.ReviewPage })))
import { Queue } from './features/Queue'
const CdiQueue = lazy(() => import('./features/CdiReview').then((m) => ({ default: m.CdiQueue })))
const CdiReview = lazy(() => import('./features/CdiReview').then((m) => ({ default: m.CdiReview })))
const FollowUp = lazy(() => import('./features/FollowUp').then((m) => ({ default: m.FollowUp })))
const Exports = lazy(() => import('./features/Exports').then((m) => ({ default: m.Exports })))
const Imports = lazy(() => import('./features/Imports').then((m) => ({ default: m.Imports })))
const Help = lazy(() => import('./features/Help').then((m) => ({ default: m.Help })))
const Settings = lazy(() => import('./features/Settings').then((m) => ({ default: m.Settings })))
const Insights = lazy(() => import('./features/Insights').then((m) => ({ default: m.Insights })))
const Audits = lazy(() => import('./features/Audits').then((m) => ({ default: m.Audits })))
import { Button, Empty } from './ui/primitives'
import { useWorkspace, WorkspaceProvider, allowed } from './session'

function Content() {
  const { actor, year, scope, screen, switcher, go } = useWorkspace()
  function page() {
    if (!allowed(screen.page, actor))
      return (
        <Empty title="Manager access required">
          <p>Use a manager or administrator account to open this area.</p>
          <Button onClick={() => (scope ? go('queue') : switcher(screen.page))}>
            {scope ? 'Work queue' : 'Switch role'}
          </Button>
        </Empty>
      )
    switch (screen.page) {
      case 'cdi':
        return <CdiQueue key={screen.id} />
      case 'review':
        if (screen.from === 'cdi' && screen.timing)
          return <CdiReview key={String(screen.id) + screen.timing} timing={screen.timing} />
        return <ReviewPage />
      case 'follow-up':
        return <FollowUp />
      case 'imports':
        return <Imports />
      case 'help':
        return <Help />
      case 'settings':
        return <Settings />
      case 'exports':
        return <Exports />
      case 'team':
        return <Insights team />
      case 'stats':
        return <Insights />
      case 'audits':
        return <Audits />
      default:
        return <Queue key={screen.id} />
    }
  }
  return (
    <Shell>
      <Suspense
        fallback={
          <div className="loading" role="status">
            Opening workspace…
          </div>
        }
      >
        <div key={scope + actor.id + year}>{page()}</div>
      </Suspense>
    </Shell>
  )
}
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <div className="splash">
          <h2>Unable to open this view</h2>
          <p className="muted">Check your connection and allow browser storage, then reload the workspace.</p>
          <Button
            variant="primary"
            onClick={() => {
              window.location.hash = '#/queue'
              window.location.reload()
            }}
          >
            Reload workspace
          </Button>
        </div>
      )
    return this.props.children
  }
}
export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <Content />
      </WorkspaceProvider>
    </ErrorBoundary>
  )
}
