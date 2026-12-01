/**
 * Decides whether a lazy nested app (a doc playground) should be mounted after its
 * `IntersectionObserver` fires.
 *
 * The browser queues one record per rendering update that changes the target's intersection
 * state and delivers the whole queue to the callback in one task, oldest first. When the main
 * thread is busy (hydration, other playgrounds mounting) a far-away placeholder's initial
 * `isIntersecting: false` and the `true` from a jump scroll arrive together. Only the newest
 * record describes the element now; acting on the oldest leaves a fully visible playground
 * hibernated (or unmounts a mounted one) with no further record ever arriving to correct it.
 */
export function nextShouldRender(
  entries: ReadonlyArray<Pick<IntersectionObserverEntry, "isIntersecting">>,
  shouldRender: boolean,
  hasInteracted: boolean,
): boolean {
  if (entries.length === 0) {
    return shouldRender;
  }
  const newest = entries[entries.length - 1];
  if (newest.isIntersecting) {
    return true;
  }
  // --- Scrolled away: hibernate a mounted playground nobody has interacted with. An interacted
  // --- one keeps its state; a hibernated one stays hibernated.
  if (shouldRender && !hasInteracted) {
    return false;
  }
  return shouldRender;
}
