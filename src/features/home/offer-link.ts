/**
 * Only a page on this site: the API already checks, and so do we. A
 * backslash is refused too, since browsers read `/\host` as `//host`.
 */
export const isInternal = (path: string) =>
  path.startsWith("/") && !path.startsWith("//") && !path.includes("\\");
