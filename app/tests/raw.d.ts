// Vite `?raw` imports (used to load the real seed file in tests).
declare module "*?raw" {
  const content: string;
  export default content;
}
