/**
 * Web-safe replacement for react-native-share during Vite bundling.
 * Invoice sharing on web is handled by the browser-specific services.
 */
const Share = {
  open: async (): Promise<void> => {
    // Kept intentionally empty: browser sharing/download flows are handled
    // by their web-specific callers.
  },
};

export default Share;
