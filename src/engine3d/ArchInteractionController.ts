import * as THREE from 'three';
import {
  type ElementKind,
  type FacadeElement,
  type FacadeSide,
  clampElementPosition,
  clampRecessDepthInches,
  computeDropPlacement,
  getDefaultRecessDepthInches,
  supportsRecessKind,
} from '../lib/elements';
import { formatInches } from '../lib/elevation';
import {
  IN,
  buildingDepthFt,
  elementDepthFt,
  leftOffsetFt,
  sideModelFor,
} from './archGeometryKernel';
import { ArchStudioEngine } from './ArchStudioEngine';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export type EditHandleKind = 'move' | 'resize-e' | 'resize-n' | 'push-pull' | 'recess';
export type EditHudKind = 'width' | 'height' | 'projection' | 'recess' | 'move';

export interface EditHudState {
  label: string;
  inches: number;
  kind: EditHudKind;
}

export interface LibraryDragInput {
  kind: ElementKind;
  clientX: number;
  clientY: number;
}

export interface ArchInteractionCallbacks {
  onSelectElement?: (id: string | null) => void;
  onMoveElement?: (id: string, xInches: number, yInches: number) => void;
  onUpdateElement?: (
    id: string,
    patch: Partial<FacadeElement>,
    options?: { skipHistory?: boolean }
  ) => void;
  onBeginHistoryBatch?: () => void;
  onLibraryGhost?: (placement: Omit<FacadeElement, 'id'> | null) => void;
  onPlaceElement?: (placement: Omit<FacadeElement, 'id'>) => void;
  onCancelArm?: () => void;
  onEditHudChange?: (hud: EditHudState | null) => void;
  onTapeLabelChange?: (label: string) => void;
  onSketchUpGroupSelect?: (groupName: string | null) => void;
  onAnyPointerDown?: () => void;
}

export interface ArchInteractionState {
  embedded: boolean;
  selectedId: string | null;
  armedKind: ElementKind | null;
  moveMode: boolean;
  tapeMode: boolean;
  sketchUpLook: boolean;
}

interface ActiveEditDrag {
  type: EditHandleKind;
  id: string;
  orig: FacadeElement;
  startXIn: number;
  startYIn: number;
  handleWorld: THREE.Vector3;
  normalWorld: THREE.Vector3;
  startT: number | null;
}

interface ActiveMoveDrag {
  id: string;
  startXIn: number;
  startYIn: number;
  origXIn: number;
  origYIn: number;
  group: THREE.Object3D;
  basePos: THREE.Vector3;
  nextXIn: number;
  nextYIn: number;
  moved: boolean;
}

// Shared overlay primitives (never disposed while controller module is loaded)
const OVERLAY_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const OVERLAY_UNIT_EDGES = new THREE.EdgesGeometry(OVERLAY_UNIT_BOX);
const OVERLAY_SPHERE = new THREE.SphereGeometry(0.22, 14, 10);
const PROTECTED_OVERLAY_GEOS = new Set<THREE.BufferGeometry>([
  OVERLAY_UNIT_BOX,
  OVERLAY_UNIT_EDGES,
  OVERLAY_SPHERE,
]);

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export class ArchInteractionController {
  private readonly engine: ArchStudioEngine;
  private callbacks: ArchInteractionCallbacks;
  private state: ArchInteractionState = {
    embedded: false,
    selectedId: null,
    armedKind: null,
    moveMode: false,
    tapeMode: false,
    sketchUpLook: false,
  };

  private overlayGroup: THREE.Group | null = null;
  private tapeGroup: THREE.Group | null = null;
  private tapePoints: THREE.Vector3[] = [];

  private pointerDownPos: { x: number; y: number } | null = null;
  private lastTap: { time: number; x: number; y: number } | null = null;
  private activeEditDrag: ActiveEditDrag | null = null;
  private activeMoveDrag: ActiveMoveDrag | null = null;
  private armedPlacement: Omit<FacadeElement, 'id'> | null = null;
  private activeLibraryDrag: LibraryDragInput | null = null;
  private currentHudKind: EditHudKind | null = null;

  constructor(engine: ArchStudioEngine, callbacks: ArchInteractionCallbacks = {}) {
    this.engine = engine;
    this.callbacks = callbacks;
  }

  setCallbacks(callbacks: ArchInteractionCallbacks): void {
    this.callbacks = callbacks;
  }

  syncState(next: Partial<ArchInteractionState>): void {
    const prevSelected = this.state.selectedId;
    const prevMoveMode = this.state.moveMode;
    const prevTapeMode = this.state.tapeMode;
    this.state = { ...this.state, ...next };

    if (prevMoveMode !== this.state.moveMode && !this.activeEditDrag && !this.activeMoveDrag) {
      this.engine.controls.enabled = !this.state.moveMode;
    }

    if (prevTapeMode && !this.state.tapeMode) {
      this.clearTape();
    }

    if (prevSelected !== this.state.selectedId) {
      this.refreshSelectionOverlay();
    }
  }

  /** Re-syncs the blue selection BoxHelper + 3D edit handles after scene rebuilds. */
  refreshSelectionOverlay(): void {
    if (this.state.embedded || this.activeMoveDrag || this.activeLibraryDrag) return;
    const selId = this.state.selectedId;
    if (!selId) {
      if (!this.state.armedKind) {
        this.clearOverlay();
        this.emitHud(null);
      }
      return;
    }

    const input = this.engine.getSceneInput();
    if (!input) return;

    const group = this.findElementGroup(selId);
    if (!group) {
      this.clearOverlay();
      return;
    }

    const overlay = this.ensureOverlay();
    this.clearOverlay();

    const helper = new THREE.BoxHelper(group, 0x1d6feb);
    (helper.material as THREE.Material).depthTest = false;
    helper.renderOrder = 39;
    overlay.add(helper);

    const el = input.elements.find((o) => o.id === selId);
    if (el && this.callbacks.onUpdateElement) {
      group.updateMatrixWorld(true);
      const box3 = new THREE.Box3().setFromObject(group);
      const centre = box3.getCenter(new THREE.Vector3());
      const q = group.getWorldQuaternion(new THREE.Quaternion());
      const xDir = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const zDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const wFt = el.widthInches * IN;
      const hFt = el.heightInches * IN;

      const addHandle = (
        type: EditHandleKind,
        pos: THREE.Vector3,
        color: number,
        size = 0.65
      ) => {
        const mesh = new THREE.Mesh(
          OVERLAY_UNIT_BOX,
          new THREE.MeshBasicMaterial({
            color,
            depthTest: false,
            transparent: true,
            opacity: 0.95,
          })
        );
        mesh.scale.setScalar(size);
        mesh.position.copy(pos);
        mesh.renderOrder = 50;
        mesh.userData.editHandle = type;
        mesh.name = `EditHandle-${type}`;
        overlay.add(mesh);
      };

      // Green = wall-plane X/Y move
      addHandle('move', centre.clone().addScaledVector(zDir, 0.35), 0x16a34a, 0.65);
      // Blue = east width & north height resize
      addHandle(
        'resize-e',
        centre.clone().addScaledVector(xDir, wFt / 2).addScaledVector(zDir, 0.35),
        0x2563eb,
        0.65
      );
      addHandle(
        'resize-n',
        centre.clone().add(new THREE.Vector3(0, hFt / 2, 0)).addScaledVector(zDir, 0.35),
        0x2563eb,
        0.65
      );
      // Pink = push-pull outward projectionInches
      const pushDist = Math.max(0.95, elementDepthFt(el) / 2 + 0.8);
      addHandle('push-pull', centre.clone().addScaledVector(zDir, pushDist), 0xe11d9e, 0.72);

      // Cyan = inward/outward recessDepthInches on recess-capable openings
      if (supportsRecessKind(el.kind)) {
        addHandle(
          'recess',
          centre
            .clone()
            .addScaledVector(xDir, -Math.min(1.1, wFt * 0.28))
            .addScaledVector(zDir, 0.45),
          0x0891b2,
          0.62
        );
      }
    }

    this.engine.requestRender(3);
  }

  /** Updates the 3D ghost preview while dragging an element from the 2D library. */
  updateLibraryDrag(drag: LibraryDragInput | null): void {
    this.activeLibraryDrag = drag;
    if (!drag) {
      if (!this.state.armedKind && !this.activeMoveDrag) {
        this.clearOverlay();
        this.refreshSelectionOverlay();
      }
      this.callbacks.onLibraryGhost?.(null);
      return;
    }

    const result = this.placementAt(drag.kind, drag.clientX, drag.clientY);
    if (!result) {
      this.clearOverlay();
      this.callbacks.onLibraryGhost?.(null);
      return;
    }

    const p = result.placement;
    this.drawGhost(
      p.xInches,
      p.yInches,
      p.widthInches,
      p.heightInches,
      result.guideX,
      result.guideY,
      1.2,
      p.side ?? 'front'
    );
    this.callbacks.onLibraryGhost?.(p);
  }

  /** Applies an exact typed dimension (e.g. `4'-6"`, `54`, `3.5ft`) to the active handle axis. */
  applyTypedDimension(rawText: string): boolean {
    const sel = this.state.selectedId;
    const kind = this.currentHudKind;
    if (!sel || !kind || kind === 'move') return false;

    const text = rawText.trim();
    let inches: number | null = null;
    const ftIn = text.match(/^(\d+(?:\.\d+)?)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/);
    const ftOnly = text.match(/^(\d+(?:\.\d+)?)\s*ft$/i);
    const plain = text.match(/^(\d+(?:\.\d+)?)\s*"?$/);

    if (ftIn) inches = Number(ftIn[1]) * 12 + Number(ftIn[2] ?? 0);
    else if (ftOnly) inches = Number(ftOnly[1]) * 12;
    else if (plain) inches = Number(plain[1]);

    if (inches === null || !Number.isFinite(inches)) return false;

    const rounded = Math.round(inches);
    let patch: Partial<FacadeElement>;
    let label: string;
    let clampedVal: number;

    if (kind === 'width') {
      clampedVal = Math.max(6, rounded);
      patch = { widthInches: clampedVal };
      label = 'Width';
    } else if (kind === 'height') {
      clampedVal = Math.max(6, rounded);
      patch = { heightInches: clampedVal };
      label = 'Height';
    } else if (kind === 'recess') {
      clampedVal = clampRecessDepthInches(rounded);
      patch = { recessDepthInches: clampedVal };
      label = 'Recess';
    } else {
      clampedVal = Math.max(0, Math.min(144, rounded));
      patch = { projectionInches: clampedVal };
      label = 'Projection';
    }

    this.callbacks.onUpdateElement?.(sel, patch);
    this.emitHud({ label, inches: clampedVal, kind });
    return true;
  }

  clearTape(): void {
    this.tapePoints = [];
    this.callbacks.onTapeLabelChange?.('');
    if (this.tapeGroup) {
      this.disposeOverlayChildren(this.tapeGroup);
      this.engine.requestRender(2);
    }
  }

  /** Handles Escape key for cancelling arming, tape measure, or active drags. */
  handleEscape(): boolean {
    if (this.activeEditDrag || this.activeMoveDrag) {
      this.handlePointerCancel();
      return true;
    }
    if (this.state.armedKind) {
      this.armedPlacement = null;
      this.clearOverlay();
      this.callbacks.onCancelArm?.();
      return true;
    }
    if (this.state.tapeMode) {
      this.clearTape();
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Pointer Event Handlers (Bound to Viewport Container)
  // -------------------------------------------------------------------------

  handlePointerDown(clientX: number, clientY: number, button: number): void {
    this.callbacks.onAnyPointerDown?.();
    this.pointerDownPos = { x: clientX, y: clientY };

    if (this.state.embedded || button !== 0) return;
    if (this.state.armedKind) return; // click-to-place fires on pointer-up
    if (this.state.tapeMode) {
      this.handleTapeClick(clientX, clientY);
      return;
    }

    const input = this.engine.getSceneInput();
    if (!input) return;

    // 1. Check 3D edit handles first (move / resize / push-pull / recess)
    if (this.state.selectedId && this.overlayGroup) {
      const ray = this.rayFromClient(clientX, clientY);
      const handleHits = ray
        ? ray
            .intersectObjects(this.overlayGroup.children, false)
            .filter((h) => Boolean(h.object.userData.editHandle))
        : [];

      if (handleHits.length > 0) {
        const el = input.elements.find((o) => o.id === this.state.selectedId);
        if (el) {
          const type = handleHits[0].object.userData.editHandle as EditHandleKind;
          const pt = this.facadePoint(clientX, clientY, el.side ?? 'front');
          const group = this.findElementGroup(el.id);
          const q = group?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
          const normalWorld = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
          const handleWorld = handleHits[0].object.position.clone();

          this.callbacks.onBeginHistoryBatch?.();
          this.activeEditDrag = {
            type,
            id: el.id,
            orig: { ...el },
            startXIn: pt?.xInches ?? el.xInches,
            startYIn: pt?.yInches ?? el.yInches,
            handleWorld,
            normalWorld,
            startT: null,
          };
          this.engine.controls.enabled = false;

          if (type === 'resize-e') {
            this.emitHud({ label: 'Width', inches: Math.round(el.widthInches), kind: 'width' });
          } else if (type === 'resize-n') {
            this.emitHud({ label: 'Height', inches: Math.round(el.heightInches), kind: 'height' });
          } else if (type === 'recess') {
            const recIn = clampRecessDepthInches(
              el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind)
            );
            this.emitHud({ label: 'Recess', inches: recIn, kind: 'recess' });
          } else if (type === 'push-pull') {
            const projIn = Math.round(el.projectionInches ?? elementDepthFt(el) * 12);
            this.emitHud({ label: 'Projection', inches: projIn, kind: 'projection' });
          } else {
            this.emitHud({ label: 'Move', inches: Math.round(el.xInches), kind: 'move' });
          }
          return;
        }
      }
    }

    // 2. Direct element drag on wall plane (when already selected or in Move mode)
    const hitId = this.hitElementId(clientX, clientY);
    if (!hitId) return;
    if (!this.state.moveMode && hitId !== this.state.selectedId) return;

    const el = input.elements.find((o) => o.id === hitId);
    const pt = el ? this.facadePoint(clientX, clientY, el.side ?? 'front') : null;
    const group = this.findElementGroup(hitId);
    if (!el || !pt || !group) return;

    this.activeMoveDrag = {
      id: hitId,
      startXIn: pt.xInches,
      startYIn: pt.yInches,
      origXIn: el.xInches,
      origYIn: el.yInches,
      group,
      basePos: group.position.clone(),
      nextXIn: el.xInches,
      nextYIn: el.yInches,
      moved: false,
    };
    this.engine.controls.enabled = false;
  }

  handlePointerMove(clientX: number, clientY: number): void {
    if (this.state.embedded) return;

    const input = this.engine.getSceneInput();
    if (!input) return;

    if (this.activeEditDrag || this.activeMoveDrag) {
      this.engine.markShadowsDirty();
    }

    // 1. Active gizmo handle drag
    const edit = this.activeEditDrag;
    if (edit) {
      const el = input.elements.find((o) => o.id === edit.id) ?? edit.orig;
      const side = el.side ?? 'front';

      if (edit.type === 'push-pull' || edit.type === 'recess') {
        const ray = this.rayFromClient(clientX, clientY);
        if (!ray) return;

        // Closest parameter t along the handle's outward normal line
        const P0 = edit.handleWorld;
        const N = edit.normalWorld;
        const O = ray.ray.origin;
        const Dd = ray.ray.direction;
        const w0 = P0.clone().sub(O);
        const a = N.dot(N);
        const b = N.dot(Dd);
        const c = Dd.dot(Dd);
        const d = N.dot(w0);
        const ee = Dd.dot(w0);
        const denom = a * c - b * b;
        const t = denom > 1e-6 ? (b * ee - c * d) / denom : 0;
        if (edit.startT === null) edit.startT = t;
        const deltaIn = (t - edit.startT) * 12;

        if (edit.type === 'recess') {
          // Pushing inward (-N) increases recess depth; pulling outward (+N) decreases it
          const origRec = clampRecessDepthInches(
            edit.orig.recessDepthInches ?? getDefaultRecessDepthInches(edit.orig.kind)
          );
          let nextRec = origRec - deltaIn;
          const snapTargets = [0, 6, 9, 12, 18, 24, 30, 36, 48, 60, 72];
          nextRec = clampRecessDepthInches(this.snapScalar(nextRec, snapTargets, 2).value);
          this.callbacks.onUpdateElement?.(edit.id, { recessDepthInches: nextRec }, { skipHistory: true });
          this.emitHud({ label: 'Recess', inches: nextRec, kind: 'recess' });
        } else {
          const origProj = edit.orig.projectionInches ?? elementDepthFt(edit.orig) * 12;
          let nextProj = origProj + deltaIn;
          const snapTargets = [
            0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 72, 84, 96,
            ...input.elements
              .filter((o) => o.id !== edit.id && o.projectionInches !== undefined)
              .map((o) => o.projectionInches as number),
          ];
          nextProj = Math.max(
            0,
            Math.min(144, Math.round(this.snapScalar(nextProj, snapTargets, 2).value))
          );
          this.callbacks.onUpdateElement?.(edit.id, { projectionInches: nextProj }, { skipHistory: true });
          this.emitHud({ label: 'Projection', inches: nextProj, kind: 'projection' });
        }
        return;
      }

      const pt = this.facadePoint(clientX, clientY, side);
      if (!pt) return;
      const { xT, yT, sideWidthIn } = this.inferenceTargets(side, edit.id);

      if (edit.type === 'resize-e') {
        let width = Math.max(6, Math.min(sideWidthIn - edit.orig.xInches, pt.xInches - edit.orig.xInches));
        const snapped = this.snapScalar(edit.orig.xInches + width, xT);
        width = Math.max(6, Math.round(snapped.value - edit.orig.xInches));
        this.callbacks.onUpdateElement?.(edit.id, { widthInches: width }, { skipHistory: true });
        this.emitHud({ label: 'Width', inches: width, kind: 'width' });
        this.drawGhost(
          edit.orig.xInches,
          edit.orig.yInches,
          width,
          el.heightInches,
          snapped.guide !== null ? [snapped.guide] : [],
          [],
          0.4,
          side
        );
      } else if (edit.type === 'resize-n') {
        let height = Math.max(6, pt.yInches - edit.orig.yInches);
        const snapped = this.snapScalar(edit.orig.yInches + height, yT);
        height = Math.max(6, Math.round(snapped.value - edit.orig.yInches));
        this.callbacks.onUpdateElement?.(edit.id, { heightInches: height }, { skipHistory: true });
        this.emitHud({ label: 'Height', inches: height, kind: 'height' });
        this.drawGhost(
          edit.orig.xInches,
          edit.orig.yInches,
          el.widthInches,
          height,
          [],
          snapped.guide !== null ? [snapped.guide] : [],
          0.4,
          side
        );
      } else {
        // Green 'move' handle
        const rawX = edit.orig.xInches + (pt.xInches - edit.startXIn);
        const rawY = edit.orig.yInches + (pt.yInches - edit.startYIn);
        const snapped = this.snapToGuides(
          Math.round(rawX / 3) * 3,
          Math.round(rawY / 3) * 3,
          el.widthInches,
          el.heightInches,
          edit.id,
          side
        );
        const elModel = this.modelForSide(side);
        const clamped = clampElementPosition(
          snapped.xInches,
          snapped.yInches,
          el.widthInches,
          el.heightInches,
          elModel,
          el.kind
        );
        this.callbacks.onUpdateElement?.(
          edit.id,
          { xInches: clamped.xInches, yInches: clamped.yInches },
          { skipHistory: true }
        );
        this.emitHud({ label: 'Move', inches: clamped.xInches, kind: 'move' });
        this.drawGhost(
          clamped.xInches,
          clamped.yInches,
          el.widthInches,
          el.heightInches,
          snapped.guideX,
          snapped.guideY,
          0.4,
          side
        );
      }
      return;
    }

    // 2. Direct wall-plane element drag (zero-rebuilding smooth translation)
    const drag = this.activeMoveDrag;
    if (drag) {
      const el = input.elements.find((o) => o.id === drag.id);
      if (!el) return;
      const side = el.side ?? 'front';
      const pt = this.facadePoint(clientX, clientY, side);
      if (!pt) return;

      const rawX = drag.origXIn + (pt.xInches - drag.startXIn);
      const rawY = drag.origYIn + (pt.yInches - drag.startYIn);
      const snapped = this.snapToGuides(
        Math.round(rawX / 3) * 3,
        Math.round(rawY / 3) * 3,
        el.widthInches,
        el.heightInches,
        drag.id,
        side
      );
      const elModel = this.modelForSide(side);
      const clamped = clampElementPosition(
        snapped.xInches,
        snapped.yInches,
        el.widthInches,
        el.heightInches,
        elModel,
        el.kind
      );

      drag.nextXIn = clamped.xInches;
      drag.nextYIn = clamped.yInches;
      drag.moved =
        drag.moved ||
        Math.abs(clamped.xInches - drag.origXIn) > 1 ||
        Math.abs(clamped.yInches - drag.origYIn) > 1;

      // Proper side rotations: local +X is always design +X on Front/Left/Right/Rear
      drag.group.position.set(
        drag.basePos.x + (clamped.xInches - drag.origXIn) * IN,
        drag.basePos.y + (clamped.yInches - drag.origYIn) * IN,
        drag.basePos.z
      );

      this.drawGhost(
        clamped.xInches,
        clamped.yInches,
        el.widthInches,
        el.heightInches,
        snapped.guideX,
        snapped.guideY,
        0.4,
        side
      );
      return;
    }

    // 3. Armed click-to-place ghost preview
    if (this.state.armedKind) {
      const result = this.placementAt(this.state.armedKind, clientX, clientY);
      if (!result) {
        this.armedPlacement = null;
        this.clearOverlay();
        return;
      }
      this.armedPlacement = result.placement;
      const p = result.placement;
      this.drawGhost(
        p.xInches,
        p.yInches,
        p.widthInches,
        p.heightInches,
        result.guideX,
        result.guideY,
        1.2,
        p.side ?? 'front'
      );
    }
  }

  handlePointerUp(clientX: number, clientY: number, pointerType: string): void {
    if (this.activeEditDrag) {
      this.activeEditDrag = null;
      this.engine.controls.enabled = !this.state.moveMode;
      this.pointerDownPos = null;
      this.refreshSelectionOverlay();
      return;
    }

    const down = this.pointerDownPos;
    const drag = this.activeMoveDrag;
    if (drag) {
      this.activeMoveDrag = null;
      this.engine.controls.enabled = !this.state.moveMode;
      this.clearOverlay();
      if (drag.moved) {
        this.callbacks.onMoveElement?.(drag.id, drag.nextXIn, drag.nextYIn);
      } else {
        drag.group.position.copy(drag.basePos);
        this.callbacks.onSelectElement?.(drag.id);
      }
      this.pointerDownPos = null;
      this.engine.markShadowsDirty();
      return;
    }

    this.pointerDownPos = null;
    if (!down || Math.hypot(clientX - down.x, clientY - down.y) > 5) return;

    // Double-tap touch zoom
    if (pointerType !== 'mouse' && !this.state.armedKind && !this.state.tapeMode) {
      const now = performance.now();
      if (
        this.lastTap &&
        now - this.lastTap.time < 350 &&
        Math.hypot(clientX - this.lastTap.x, clientY - this.lastTap.y) < 48
      ) {
        this.lastTap = null;
        this.engine.zoomStep(1);
        return;
      }
      this.lastTap = { time: now, x: clientX, y: clientY };
    }

    if (this.state.armedKind) {
      const result = this.placementAt(this.state.armedKind, clientX, clientY);
      const placement = result?.placement ?? this.armedPlacement;
      if (placement) {
        this.clearOverlay();
        this.armedPlacement = null;
        this.callbacks.onPlaceElement?.(placement);
      }
      return;
    }

    if (this.state.tapeMode) return;

    // Plain click: select FacadeElement (and SketchUp named group if active)
    if (!this.state.embedded && this.callbacks.onSelectElement) {
      const hitId = this.hitElementId(clientX, clientY);
      this.callbacks.onSelectElement(hitId);
    }
    if (this.state.sketchUpLook) {
      const groupName = this.engine.selectSketchUpGroupAt(clientX, clientY);
      this.callbacks.onSketchUpGroupSelect?.(groupName);
    }
  }

  handlePointerCancel(): void {
    if (this.activeMoveDrag) {
      this.activeMoveDrag.group.position.copy(this.activeMoveDrag.basePos);
      this.activeMoveDrag = null;
    }
    this.activeEditDrag = null;
    this.clearOverlay();
    this.engine.controls.enabled = !this.state.moveMode;
    this.pointerDownPos = null;
    this.engine.markShadowsDirty();
    this.refreshSelectionOverlay();
  }

  // -------------------------------------------------------------------------
  // Raycasting, 4-Side Wall Plane Math & Inference Snapping
  // -------------------------------------------------------------------------

  private rayFromClient(clientX: number, clientY: number): THREE.Raycaster | null {
    const rect = this.engine.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.engine.getActiveCamera());
    return ray;
  }

  private hitElementId(clientX: number, clientY: number): string | null {
    const ray = this.rayFromClient(clientX, clientY);
    if (!ray) return null;

    const hits = ray
      .intersectObjects(this.engine.content.children, true)
      .filter((hit) => (hit.object as THREE.Mesh).isMesh && hit.object.name !== 'SiteGround');

    const ids: string[] = [];
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== this.engine.content) {
        if (node.userData.elementId) {
          ids.push(node.userData.elementId as string);
          break;
        }
        node = node.parent;
      }
    }

    if (this.state.selectedId && ids.includes(this.state.selectedId)) {
      return this.state.selectedId;
    }
    return ids[0] ?? null;
  }

  private findElementGroup(id: string): THREE.Object3D | undefined {
    let found: THREE.Object3D | undefined;
    this.engine.content.traverse((c) => {
      if (!found && c.userData.elementId === id) found = c;
    });
    return found;
  }

  private facadePoint(
    clientX: number,
    clientY: number,
    forceSide?: FacadeSide
  ): { xInches: number; yInches: number; depthFt: number; side: FacadeSide } | null {
    const rect = this.engine.container.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const input = this.engine.getSceneInput();
    const ray = this.rayFromClient(clientX, clientY);
    if (!input || !ray) return null;

    const cam = this.engine.getActiveCamera();
    const { W, H, D } = this.engine.getSceneDims();

    type PlaneHit = {
      xInches: number;
      yInches: number;
      depthFt: number;
      side: FacadeSide;
      dist: number;
    };
    const hits: PlaneHit[] = [];

    const tryPlane = (
      normal: THREE.Vector3,
      constant: number,
      side: FacadeSide,
      toLocal: (h: THREE.Vector3) => { u: number; ok: boolean }
    ) => {
      const pt = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane(normal, constant), pt)) return;
      const { u, ok } = toLocal(pt);
      if (!ok || pt.y < -2 || pt.y > H + 4) return;
      hits.push({
        xInches: u * 12,
        yInches: pt.y * 12,
        depthFt: D,
        side,
        dist: cam.position.distanceTo(pt),
      });
    };

    if (!forceSide || forceSide === 'front') {
      tryPlane(new THREE.Vector3(0, 0, 1), -D, 'front', (h) => ({
        u: h.x,
        ok: h.x >= -3 && h.x <= W + 3,
      }));
    }
    if (!forceSide || forceSide === 'rear') {
      tryPlane(new THREE.Vector3(0, 0, 1), 0, 'rear', (h) => ({
        u: W - h.x,
        ok: h.x >= -3 && h.x <= W + 3,
      }));
    }
    for (const side of ['left', 'right'] as const) {
      if (forceSide && forceSide !== side) continue;
      const planeX = side === 'left' ? 0 : W;
      const off =
        side === 'left' ? leftOffsetFt(W, input.sideWidthsFeet, input.cornerSide) : 0;
      tryPlane(new THREE.Vector3(1, 0, 0), -planeX, side, (h) => ({
        u: side === 'left' ? h.z - off : D - h.z,
        ok: h.z >= -3 && h.z <= D + 3,
      }));
    }

    if (hits.length === 0) return null;
    hits.sort((a, b) => a.dist - b.dist);
    const { dist: _dist, ...best } = hits[0];
    return best;
  }

  private modelForSide(side: FacadeSide) {
    const input = this.engine.getSceneInput()!;
    if (side === 'front' || side === 'rear') return input.model;
    const widthFt =
      input.sideWidthsFeet?.[side] ??
      buildingDepthFt(input.model.plotWidthInches * IN, input.sideWidthsFeet, input.cornerSide);
    return sideModelFor(input.model, widthFt);
  }

  private inferenceTargets(side: FacadeSide, excludeId?: string) {
    const input = this.engine.getSceneInput()!;
    const m = input.model;
    const sideWidthIn =
      side === 'front' || side === 'rear'
        ? m.plotWidthInches
        : (input.sideWidthsFeet?.[side] ??
            buildingDepthFt(m.plotWidthInches * IN, input.sideWidthsFeet, input.cornerSide)) * 12;

    const xT: number[] = [0, sideWidthIn / 2, sideWidthIn];
    const yT: number[] = [0, m.plinthTopInches, m.terraceLevelInches, m.parapetTopInches];
    for (const f of m.floors) {
      yT.push(
        f.floorLevelInches,
        f.ceilingLevelInches,
        f.slabTopInches,
        f.floorLevelInches + 84
      );
    }
    for (const o of input.elements) {
      if ((o.side ?? 'front') !== side || o.id === excludeId) continue;
      xT.push(o.xInches, o.xInches + o.widthInches / 2, o.xInches + o.widthInches);
      yT.push(o.yInches, o.yInches + o.heightInches / 2, o.yInches + o.heightInches);
    }
    return { xT, yT, sideWidthIn };
  }

  private snapScalar(value: number, targets: number[], tol = 6): { value: number; guide: number | null } {
    let best = value;
    let guide: number | null = null;
    let bestD = tol + 1;
    for (const t of targets) {
      const d = Math.abs(value - t);
      if (d < bestD) {
        bestD = d;
        best = t;
        guide = t;
      }
    }
    return bestD <= tol ? { value: best, guide } : { value, guide: null };
  }

  private snapToGuides(
    xIn: number,
    yIn: number,
    wIn: number,
    hIn: number,
    excludeId?: string,
    side: FacadeSide = 'front'
  ): { xInches: number; yInches: number; guideX: number[]; guideY: number[] } {
    const { xT, yT } = this.inferenceTargets(side, excludeId);
    const SNAP = 6;

    let bestX = xIn;
    let guideX: number[] = [];
    let bestDx = SNAP + 1;
    for (const anchor of [xIn, xIn + wIn / 2, xIn + wIn]) {
      for (const t of xT) {
        const d = Math.abs(anchor - t);
        if (d < bestDx) {
          bestDx = d;
          bestX = xIn + (t - anchor);
          guideX = [t];
        }
      }
    }
    if (bestDx > SNAP) {
      bestX = xIn;
      guideX = [];
    }

    let bestY = yIn;
    let guideY: number[] = [];
    let bestDy = SNAP + 1;
    for (const anchor of [yIn, yIn + hIn / 2, yIn + hIn]) {
      for (const t of yT) {
        const d = Math.abs(anchor - t);
        if (d < bestDy) {
          bestDy = d;
          bestY = yIn + (t - anchor);
          guideY = [t];
        }
      }
    }
    if (bestDy > SNAP) {
      bestY = yIn;
      guideY = [];
    }

    return {
      xInches: Math.round(bestX),
      yInches: Math.round(bestY),
      guideX,
      guideY,
    };
  }

  private placementAt(kind: ElementKind, clientX: number, clientY: number) {
    const pt = this.facadePoint(clientX, clientY);
    if (!pt) return null;
    const m = this.modelForSide(pt.side);
    const placed = computeDropPlacement(kind, pt.xInches, pt.yInches, m, true);
    const snapped = this.snapToGuides(
      placed.xInches,
      placed.yInches,
      placed.widthInches,
      placed.heightInches,
      undefined,
      pt.side
    );
    const clamped = clampElementPosition(
      snapped.xInches,
      snapped.yInches,
      placed.widthInches,
      placed.heightInches,
      m,
      kind
    );
    return {
      placement: {
        ...placed,
        side: pt.side,
        xInches: clamped.xInches,
        yInches: clamped.yInches,
      },
      guideX: snapped.guideX,
      guideY: snapped.guideY,
    };
  }

  // -------------------------------------------------------------------------
  // Overlays: Ghost Preview, Magenta Snap Guides & 3D Tape Measure
  // -------------------------------------------------------------------------

  private ensureOverlay(): THREE.Group {
    if (!this.overlayGroup || this.overlayGroup.parent !== this.engine.scene) {
      const g = new THREE.Group();
      g.name = 'ArchInteractionOverlay';
      this.engine.scene.add(g);
      this.overlayGroup = g;
    }
    return this.overlayGroup;
  }

  private clearOverlay(): void {
    if (!this.overlayGroup) return;
    this.disposeOverlayChildren(this.overlayGroup);
    this.engine.requestRender(2);
  }

  private disposeOverlayChildren(group: THREE.Group): void {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !PROTECTED_OVERLAY_GEOS.has(mesh.geometry)) {
        mesh.geometry.dispose();
      }
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
      else m?.dispose();
    });
    group.clear();
  }

  private drawGhost(
    xIn: number,
    yIn: number,
    wIn: number,
    hIn: number,
    guideX: number[],
    guideY: number[],
    depthFt: number,
    side: FacadeSide = 'front'
  ): void {
    const input = this.engine.getSceneInput();
    if (!input) return;
    const overlay = this.ensureOverlay();
    this.clearOverlay();

    const { W, H, D } = this.engine.getSceneDims();
    const leftOff = leftOffsetFt(W, input.sideWidthsFeet, input.cornerSide);
    const gd = Math.max(0.3, depthFt);

    const ghost = new THREE.Mesh(
      OVERLAY_UNIT_BOX,
      new THREE.MeshBasicMaterial({
        color: 0x1d6feb,
        transparent: true,
        opacity: 0.3,
        depthTest: false,
      })
    );
    if (side === 'front') {
      ghost.scale.set(Math.max(0.2, wIn * IN), Math.max(0.2, hIn * IN), gd);
      ghost.position.set((xIn + wIn / 2) * IN, (yIn + hIn / 2) * IN, D + gd / 2 + 0.06);
    } else if (side === 'rear') {
      ghost.scale.set(Math.max(0.2, wIn * IN), Math.max(0.2, hIn * IN), gd);
      ghost.position.set(W - (xIn + wIn / 2) * IN, (yIn + hIn / 2) * IN, -gd / 2 - 0.06);
    } else {
      ghost.scale.set(gd, Math.max(0.2, hIn * IN), Math.max(0.2, wIn * IN));
      ghost.position.set(
        side === 'left' ? -gd / 2 - 0.06 : W + gd / 2 + 0.06,
        (yIn + hIn / 2) * IN,
        side === 'left' ? leftOff + (xIn + wIn / 2) * IN : D - (xIn + wIn / 2) * IN
      );
    }
    ghost.renderOrder = 40;
    ghost.name = 'DropGhost';
    overlay.add(ghost);

    const edges = new THREE.LineSegments(
      OVERLAY_UNIT_EDGES,
      new THREE.LineBasicMaterial({ color: 0x1d6feb, depthTest: false })
    );
    edges.scale.copy(ghost.scale);
    edges.position.copy(ghost.position);
    edges.renderOrder = 41;
    overlay.add(edges);

    const guideMat = new THREE.LineBasicMaterial({ color: 0xe11d9e, depthTest: false });
    for (const gx of guideX) {
      const pts =
        side === 'front'
          ? [new THREE.Vector3(gx * IN, -1, D + 0.4), new THREE.Vector3(gx * IN, H + 2, D + 0.4)]
          : side === 'rear'
            ? [
                new THREE.Vector3(W - gx * IN, -1, -0.4),
                new THREE.Vector3(W - gx * IN, H + 2, -0.4),
              ]
            : [
                new THREE.Vector3(
                  side === 'left' ? -0.4 : W + 0.4,
                  -1,
                  side === 'left' ? leftOff + gx * IN : D - gx * IN
                ),
                new THREE.Vector3(
                  side === 'left' ? -0.4 : W + 0.4,
                  H + 2,
                  side === 'left' ? leftOff + gx * IN : D - gx * IN
                ),
              ];
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideMat);
      line.renderOrder = 42;
      overlay.add(line);
    }

    for (const gy of guideY) {
      const pts =
        side === 'front'
          ? [new THREE.Vector3(-2, gy * IN, D + 0.4), new THREE.Vector3(W + 2, gy * IN, D + 0.4)]
          : side === 'rear'
            ? [new THREE.Vector3(-2, gy * IN, -0.4), new THREE.Vector3(W + 2, gy * IN, -0.4)]
            : [
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, gy * IN, -2),
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, gy * IN, D + 2),
              ];
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideMat);
      line.renderOrder = 42;
      overlay.add(line);
    }

    this.engine.requestRender(3);
  }

  private handleTapeClick(clientX: number, clientY: number): void {
    const ray = this.rayFromClient(clientX, clientY);
    if (!ray) return;

    const hits = ray
      .intersectObjects(this.engine.content.children, true)
      .filter((h) => (h.object as THREE.Mesh).isMesh && h.object.name !== 'SiteGround');

    let pt: THREE.Vector3 | null = hits[0]?.point ?? null;
    if (!pt) {
      const ground = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ground)) {
        pt = ground;
      }
    }
    if (!pt) return;

    if (this.tapePoints.length >= 2) this.tapePoints = [];
    this.tapePoints.push(pt.clone());
    this.redrawTape();
  }

  private redrawTape(): void {
    if (!this.tapeGroup || this.tapeGroup.parent !== this.engine.scene) {
      const g = new THREE.Group();
      g.name = 'ArchTapeMeasureOverlay';
      this.engine.scene.add(g);
      this.tapeGroup = g;
    }
    this.disposeOverlayChildren(this.tapeGroup);

    for (const pt of this.tapePoints) {
      const marker = new THREE.Mesh(
        OVERLAY_SPHERE,
        new THREE.MeshBasicMaterial({ color: 0xe11d9e, depthTest: false })
      );
      marker.position.copy(pt);
      marker.renderOrder = 60;
      this.tapeGroup.add(marker);
    }

    if (this.tapePoints.length === 2) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(this.tapePoints),
        new THREE.LineBasicMaterial({ color: 0xe11d9e, depthTest: false })
      );
      line.renderOrder = 60;
      this.tapeGroup.add(line);
      const distIn = Math.round(this.tapePoints[0].distanceTo(this.tapePoints[1]) * 12);
      this.callbacks.onTapeLabelChange?.(
        `Tape: ${formatInches(distIn)} (${distIn} in) — click again for a new measure`
      );
    } else if (this.tapePoints.length === 1) {
      this.callbacks.onTapeLabelChange?.('Tape: first point set — click the second point');
    }

    this.engine.requestRender(3);
  }

  private emitHud(hud: EditHudState | null): void {
    this.currentHudKind = hud?.kind ?? null;
    this.callbacks.onEditHudChange?.(hud);
  }

  dispose(): void {
    if (this.overlayGroup) {
      this.engine.scene.remove(this.overlayGroup);
      this.disposeOverlayChildren(this.overlayGroup);
      this.overlayGroup = null;
    }
    if (this.tapeGroup) {
      this.engine.scene.remove(this.tapeGroup);
      this.disposeOverlayChildren(this.tapeGroup);
      this.tapeGroup = null;
    }
    this.tapePoints = [];
    this.activeEditDrag = null;
    this.activeMoveDrag = null;
  }
}