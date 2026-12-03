import { Component, createContext, useContext, useLayoutEffect } from 'react';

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

export class StartupDestinationBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
  componentDidCatch(error, info) { this.setState({ where: String(info?.componentStack || '').trim().split('\n').slice(0, 6).join('\n') }); }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // The message helps when the console is out of reach, for example on a phone.
    return <StartupDestinationFailure>
      <details className="published-profile-details">
        <summary>Technical details</summary>
        <code>{String(error.name || 'Error')}: {String(error.message || '').slice(0, 300)}</code>
        <code style={{ whiteSpace: 'pre-wrap' }}>{String(error.stack || '').split('\n').slice(0, 6).join('\n')}</code>
        {this.state.where && <code style={{ whiteSpace: 'pre-wrap' }}>{this.state.where}</code>}
      </details>
    </StartupDestinationFailure>;
  }
}
