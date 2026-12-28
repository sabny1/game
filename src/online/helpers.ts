/** They only tell a browser its own address on the internet. */
export const HELPERS: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
