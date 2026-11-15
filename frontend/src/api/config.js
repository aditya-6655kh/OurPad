export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || "http://localhost:5000").replace(/\/$/, "");
export const WS_URL = SERVER_URL.replace(/^http/, "ws");
