// Type declarations for CSS imports. The bundler handles the files at build time (web only).
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}

declare module '*.css';
