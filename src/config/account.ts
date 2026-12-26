/**
 * Public name of this game at Privy, which runs the sign-in with Google. Not a secret:
 * every visitor's browser receives it. The app secret is another thing, and is not used.
 */
export const PRIVY_APP_ID: string = import.meta.env.VITE_PRIVY_APP_ID ?? "";
