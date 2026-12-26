import { Component, type ReactNode } from "react";

/** Whatever breaks in here goes missing by itself, and the game goes on without it. */
export class Apart extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  override componentDidCatch(error: unknown) {
    console.error("The missions stopped:", error);
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}
