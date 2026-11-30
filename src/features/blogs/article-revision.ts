export function revisionHeaders(revision: number) {
  return { "If-Match": `"${revision}"` };
}
