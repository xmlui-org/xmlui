import { describe, expect, it } from "vitest";
import { nextShouldRender } from "../../../src/components/NestedApp/lazyVisibility";

const visible = { isIntersecting: true };
const hidden = { isIntersecting: false };

describe("nextShouldRender", () => {
  it("mounts a hibernated playground that comes into view", () => {
    expect(nextShouldRender([visible], false, false)).toBe(true);
  });

  it("hibernates a mounted, uninteracted playground that scrolls away", () => {
    expect(nextShouldRender([hidden], true, false)).toBe(false);
  });

  it("keeps an interacted playground mounted when it scrolls away", () => {
    expect(nextShouldRender([hidden], true, true)).toBe(true);
  });

  // The bug (#3967): the browser delivers the queued records oldest first. A far-away
  // placeholder's initial `false` and the `true` from a jump scroll arrive together.
  it("mounts a hibernated playground when the newest of several entries is intersecting", () => {
    expect(nextShouldRender([hidden, visible], false, false)).toBe(true);
  });

  it("keeps a mounted playground mounted when the newest of several entries is intersecting", () => {
    expect(nextShouldRender([hidden, visible], true, false)).toBe(true);
  });

  it("leaves a hibernated playground hibernated when it was scrolled through without stopping", () => {
    expect(nextShouldRender([visible, hidden], false, false)).toBe(false);
  });

  it("returns the current state when no entries arrive", () => {
    expect(nextShouldRender([], false, false)).toBe(false);
    expect(nextShouldRender([], true, true)).toBe(true);
  });
});
