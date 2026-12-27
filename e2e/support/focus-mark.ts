import { expect, type Locator, type Page } from "@playwright/test";

type Side = "top" | "right" | "bottom" | "left";

// The outline of forced colors is 2px wide, 2px away from its box; the inset
// one of a row lies on the box's own edge.
const OUTSIDE = 5;
const INSET = 2;

// A strip along each side where the outline is drawn. The middle of the box is
// left out: a border or a background that changes there is not the outline.
async function strips(
  page: Page,
  mark: Locator,
  inset: boolean,
): Promise<Map<Side, Buffer>> {
  const box = await mark.boundingBox();
  if (!box) throw new Error(`${mark} has no box`);
  const { x, y, width, height } = box;
  const depth = inset ? INSET : OUTSIDE;
  const out = inset ? 0 : depth;
  const clips: Record<Side, typeof box> = {
    top: { x, y: y - out, width, height: depth },
    bottom: { x, y: y + height + out - depth, width, height: depth },
    left: { x: x - out, y, width: depth, height },
    right: { x: x + width + out - depth, y, width: depth, height },
  };
  const images = new Map<Side, Buffer>();
  for (const [side, clip] of Object.entries(clips) as [Side, typeof box][]) {
    images.set(
      side,
      await page.screenshot({ animations: "disabled", caret: "hide", clip }),
    );
  }
  return images;
}

interface FocusMarkOptions {
  /** The box the outline is drawn around, when it is not the control. */
  mark?: Locator;
  /** The outline lies inside the box: rows that touch, a clipped frame. */
  inset?: boolean;
}

// In forced colors: the focus changes the pixels where the outline lies, on
// every side. So an outline that is there without the focus fails, and so does
// one that an ancestor clips on a side, or a border alone that changes.
export async function expectFocusMark(
  page: Page,
  control: Locator,
  { mark = control, inset = false }: FocusMarkOptions = {},
): Promise<void> {
  await control.scrollIntoViewIfNeeded();
  await control.evaluate((element: HTMLElement) => element.blur());
  const without = await strips(page, mark, inset);
  await control.evaluate((element: HTMLElement) =>
    element.focus({ focusVisible: true } as FocusOptions),
  );
  await expect(control).toBeFocused();
  const withFocus = await strips(page, mark, inset);
  const unmarked = [...without]
    .filter(([side, image]) => withFocus.get(side)?.equals(image))
    .map(([side]) => side);
  expect(unmarked, `sides of ${control} with no focus mark`).toEqual([]);
}
