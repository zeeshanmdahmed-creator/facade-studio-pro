import { ElevationModel, findElementFloor } from './elevation';
import {
  FacadeElement,
  clampElementPosition,
  createElementId,
} from './elements';

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'bottom' | 'middle';
export type ZOrderMode = 'forward' | 'backward' | 'front' | 'back';

const clampTo = (
  el: FacadeElement,
  x: number,
  y: number,
  model: ElevationModel,
  w = el.widthInches,
  h = el.heightInches
): FacadeElement => {
  const c = clampElementPosition(x, y, w, h, model, el.kind);
  return { ...el, xInches: c.xInches, yInches: c.yInches, widthInches: w, heightInches: h };
};

export function alignElements(
  elements: FacadeElement[],
  selectedIds: readonly string[],
  mode: AlignMode,
  model: ElevationModel
): FacadeElement[] {
  const sel = elements.filter((e) => selectedIds.includes(e.id));
  if (sel.length < 2) return elements;
  const minX = Math.min(...sel.map((e) => e.xInches));
  const maxX = Math.max(...sel.map((e) => e.xInches + e.widthInches));
  const minY = Math.min(...sel.map((e) => e.yInches));
  const maxY = Math.max(...sel.map((e) => e.yInches + e.heightInches));
  return elements.map((el) => {
    if (!selectedIds.includes(el.id)) return el;
    let { xInches: x, yInches: y } = el;
    if (mode === 'left') x = minX;
    if (mode === 'right') x = maxX - el.widthInches;
    if (mode === 'center') x = (minX + maxX) / 2 - el.widthInches / 2;
    if (mode === 'bottom') y = minY;
    if (mode === 'top') y = maxY - el.heightInches;
    if (mode === 'middle') y = (minY + maxY) / 2 - el.heightInches / 2;
    return clampTo(el, Math.round(x), Math.round(y), model);
  });
}

export function distributeElements(
  elements: FacadeElement[],
  selectedIds: readonly string[],
  axis: 'horizontal' | 'vertical',
  model: ElevationModel
): FacadeElement[] {
  const sel = elements
    .filter((e) => selectedIds.includes(e.id))
    .sort((a, b) =>
      axis === 'horizontal' ? a.xInches - b.xInches : a.yInches - b.yInches
    );
  if (sel.length < 3) return elements;
  const first = sel[0];
  const last = sel[sel.length - 1];
  const start = axis === 'horizontal' ? first.xInches : first.yInches;
  const end =
    axis === 'horizontal'
      ? last.xInches + last.widthInches
      : last.yInches + last.heightInches;
  const totalSize = sel.reduce(
    (sum, e) => sum + (axis === 'horizontal' ? e.widthInches : e.heightInches),
    0
  );
  const gap = (end - start - totalSize) / (sel.length - 1);
  const pos = new Map<string, number>();
  let cursor = start;
  for (const el of sel) {
    pos.set(el.id, Math.round(cursor));
    cursor += (axis === 'horizontal' ? el.widthInches : el.heightInches) + gap;
  }
  return elements.map((el) => {
    const p = pos.get(el.id);
    if (p === undefined) return el;
    return axis === 'horizontal'
      ? clampTo(el, p, el.yInches, model)
      : clampTo(el, el.xInches, p, model);
  });
}

export function matchElementSize(
  elements: FacadeElement[],
  selectedIds: readonly string[],
  dimension: 'width' | 'height' | 'both',
  model: ElevationModel
): FacadeElement[] {
  const sel = elements.filter((e) => selectedIds.includes(e.id));
  if (sel.length < 2) return elements;
  const ref = sel[sel.length - 1];
  return elements.map((el) => {
    if (!selectedIds.includes(el.id) || el.id === ref.id) return el;
    const w = dimension === 'height' ? el.widthInches : ref.widthInches;
    const h = dimension === 'width' ? el.heightInches : ref.heightInches;
    return clampTo(el, el.xInches, el.yInches, model, w, h);
  });
}

export function reorderZ(
  elements: FacadeElement[],
  selectedIds: readonly string[],
  mode: ZOrderMode
): FacadeElement[] {
  const sel = elements.filter((e) => selectedIds.includes(e.id));
  if (sel.length === 0) return elements;
  if (mode === 'front')
    return [...elements.filter((e) => !selectedIds.includes(e.id)), ...sel];
  if (mode === 'back')
    return [...sel, ...elements.filter((e) => !selectedIds.includes(e.id))];
  const next = [...elements];
  const indices = sel
    .map((e) => next.findIndex((x) => x.id === e.id))
    .sort((a, b) => (mode === 'forward' ? b - a : a - b));
  for (const idx of indices) {
    const dest = mode === 'forward' ? idx + 1 : idx - 1;
    if (dest < 0 || dest >= next.length) continue;
    if (selectedIds.includes(next[dest].id)) continue;
    [next[idx], next[dest]] = [next[dest], next[idx]];
  }
  return next;
}

export function stackToFloors(
  elements: FacadeElement[],
  selectedIds: readonly string[],
  model: ElevationModel
): { elements: FacadeElement[]; addedIds: string[] } {
  const sel = elements.filter((e) => selectedIds.includes(e.id));
  const added: FacadeElement[] = [];
  for (const el of sel) {
    const srcFloor = findElementFloor(model, el.yInches, el.heightInches);
    const offsetY = el.yInches - srcFloor.floorLevelInches;
    for (const floor of model.floors) {
      if (floor.index === srcFloor.index) continue;
      const targetY = floor.floorLevelInches + offsetY;
      const exists = [...elements, ...added].some(
        (e) =>
          e.kind === el.kind &&
          (e.side ?? 'front') === (el.side ?? 'front') &&
          Math.abs(e.xInches - el.xInches) < 3 &&
          Math.abs(e.yInches - targetY) < 3
      );
      if (exists) continue;
      const copy: FacadeElement = {
        ...el,
        id: createElementId(),
        groupId: undefined,
        sharedCornerId: undefined,
      };
      added.push(clampTo(copy, el.xInches, targetY, model));
    }
  }
  return {
    elements: [...elements, ...added],
    addedIds: added.map((e) => e.id),
  };
}

export function marqueeSelectIds(
  elements: readonly FacadeElement[],
  rect: { x1: number; y1: number; x2: number; y2: number }
): string[] {
  const left = Math.min(rect.x1, rect.x2);
  const right = Math.max(rect.x1, rect.x2);
  const bottom = Math.min(rect.y1, rect.y2);
  const top = Math.max(rect.y1, rect.y2);
  return elements
    .filter(
      (el) =>
        el.xInches < right &&
        el.xInches + el.widthInches > left &&
        el.yInches < top &&
        el.yInches + el.heightInches > bottom
    )
    .map((el) => el.id);
}

export function expandGroupSelection(
  elements: readonly FacadeElement[],
  ids: readonly string[]
): string[] {
  const groups = new Set(
    elements
      .filter((e) => ids.includes(e.id) && e.groupId)
      .map((e) => e.groupId as string)
  );
  if (groups.size === 0) return [...ids];
  const out = new Set(ids);
  for (const el of elements)
    if (el.groupId && groups.has(el.groupId)) out.add(el.id);
  return [...out];
}
