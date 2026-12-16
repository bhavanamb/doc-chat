// General-purpose utility functions.

/** Joins class names, filtering out falsy values. */
export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
