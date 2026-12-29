import { Component, createContext, useContext, useLayoutEffect } from 'react';
import '../profile/publishedProfileStatus.css';

export const StartupDestinationContext = createContext(null);

// Report the first mounted, laid-out destination, not its optional media loads.
// Outside application startup (for example Preview) this is intentionally inert.
export function useStartupDestinationReady(ready = true) {
  const onReady = useContext(StartupDestinationContext);
  useLayoutEffect(() => {
    if (ready) onReady?.();
  }, [ready, onReady]);
}

export function StartupDestinationReady() {
  useStartupDestinationReady();
  return null;
}

export function StartupReloadButton() {
  return <button className="published-profile-retry" type="button" onClick={() => window.location.reload()}>Reload</button>;
}

export function StartupDestinationFailure({ title = 'Inscape could not be opened', children }) {
  return <main className="published-profile-status" data-published-focus-fallback tabIndex={-1}
    data-menu-surface  aria-label={title}>
    <StartupDestinationReady />
    <section className="published-profile-status__card" role="alert">
      <header><h1>{title}</h1></header>
      <div className="published-profile-status__body">
        <p>Something went wrong while loading. Reloading usually fixes it.</p>
        <div className="published-profile-actions"><StartupReloadButton /></div>
        {children}
      </div>
    </section>
  </main>;
}

// Around something extra, such as the guide: when it breaks, only it disappears.
export class OptionalBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export class StartupDestinationBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // The message helps when the console is out of reach, for example on a phone.
    return <StartupDestinationFailure>
      <details className="published-profile-details">
        <summary>Technical details</summary>
        <code>{String(error.name || 'Error')}: {String(error.message || '').slice(0, 300)}</code>
      </details>
    </StartupDestinationFailure>;
  }
}
