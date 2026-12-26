import { Component, type ReactNode } from "react";

/** Shown instead of a blank page when something breaks while drawing. */
export class Fallback extends Component<{ children: ReactNode }, { message: string | null }> {
  override state = { message: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  override render() {
    const { message } = this.state;
    if (message === null) return this.props.children;
    return (
      <main className="broken">
        <h1>Something broke on this page</h1>
        <p>Your order is safe: it lives in the contract, and your pickup code is saved in this browser.</p>
        <button type="button" className="main" onClick={() => location.reload()}>
          Reload
        </button>
        <p className="fine">
          {/webgl/i.test(message) ? "This browser could not start 3D graphics (WebGL). Try another browser or turn on hardware acceleration." : message}
        </p>
      </main>
    );
  }
}
