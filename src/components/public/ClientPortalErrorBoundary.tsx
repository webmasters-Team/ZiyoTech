import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  failed: boolean;
}

export class ClientPortalErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Client portal rendering failed.', error);
  }

  render() {
    if (this.state.failed) {
      return (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" role="alert">
          <div className="rounded-3xl border border-slate-800 bg-[#080e17] p-6 text-center sm:p-8">
            <p className="text-sm font-semibold text-slate-200">The client portal could not be displayed.</p>
            <p className="mt-2 text-xs text-slate-400">Please sign out and access the project again.</p>
            <button
              type="button"
              className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-300/50"
              onClick={() => window.location.reload()}
            >
              Reload portal
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}
