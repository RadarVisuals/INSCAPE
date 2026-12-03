import type { Dispatch, MutableRefObject, ReactNode, SetStateAction } from 'react';

/** Prefixes distinguish targets; existing runtime validators still check syntax/length. */
export type ProfileAddress = `0x${string}`;
export type CompositionId = `composition:${string}`;
export type ImageId = `image:${string}`;
export type ShapeId = `shape:${string}`;
export type TextId = `text:${string}`;
export type KeeperId = `companion:${string}`;
export type ModuleId = ImageId | ShapeId | TextId | KeeperId;
export type TextFrameId = `text-frame:${string}`;
export type SelectionId = ModuleId | TextFrameId | 'ui:camera-points';
export type WindowId = SelectionId;
/** Activation is a single module or no module; selection can contain several windows. */
export type ModuleActivation = ModuleId | null;
export type SpaceSelection = SelectionId[];
export interface Position {
  left: number;
  top: number;
}
export interface Frame extends Position {
  width: number;
  height: number;
}
export interface ImagePresentation {
  id: ImageId;
  open: boolean;
  position: Position;
}
export interface ShapePresentation {
  id: ShapeId;
  open: boolean;
  window: Frame;
}
export interface TextPresentation {
  id: TextId;
  open: boolean;
  window: Frame;
  frames?: { id: TextFrameId; window: Frame }[];
}
export interface CanvasLayout {
  lockedLayerIds?: string[];
  version: number;
  identity: { open: boolean; window: Position & { width: number; height?: number } };
  area?: { width: number; height: number };
  texts?: TextPresentation[];
  imageModules?: ImagePresentation[];
  shapes?: ShapePresentation[];
  companions?: { id: KeeperId; position: Position }[];
}
/** Module payloads remain validated by their own domains, not by this host contract. */
export interface WorkflowDraft {
  profileAddress: string;
  draftVersion: number;
  canvas?: CanvasLayout;
  identityPresentation: { alias: string; [field: string]: unknown };
  canvasGroups?: { memberIds: ModuleId[] }[];
  [domainField: string]: unknown;
}
export interface CompositionCollection {
  type: 'inscape-local-compositions';
  version: number;
  profileAddress: string;
  activeId: CompositionId | null;
  shared: unknown;
  compositions: {
    id: CompositionId;
    name: string;
    introduction?: string;
    thumbnailCrop?: ThumbnailCrop | null;
    content: unknown;
  }[];
}
export interface ThumbnailCrop {
  x: number;
  y: number;
  zoom: number;
}
export type StudioBackup = WorkflowDraft | CompositionCollection;
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}
export interface CommitOptions {
  expectedGeneration?: number;
  historyLabel?: string;
  recordHistory?: boolean;
  historyPresentation?: CanvasLayout;
  cellReconciliation?: { resizeContents?: boolean; preserveMemberAnchors?: boolean; moveContents?: boolean };
}
export interface RestoreOptions {
  expectedGeneration?: number;
  expectedFingerprint?: string;
}
export type SaveResult = boolean;
export type Release = () => void;
export type TransitionGuard = () => string | null;
export interface RecordState {
  status: 'absent' | 'valid' | 'corrupt' | 'unavailable';
  reason?: string;
  fingerprint?: string;
  issues?: unknown[];
}
/** Current unreadable snapshots throw. An old scope created without a draft can retain null. */
export interface CompositionScope {
  whenCommitted?(): boolean | Promise<boolean>;
  hasWriteAccess(): boolean;
  isCurrent(): boolean;
  release?(): void;
  getProfileAddress(): string;
  getCompositionId(): CompositionId;
  getSnapshot(): WorkflowDraft | null;
  getDraft(): WorkflowDraft | null;
  getGeneration(): number;
  getHistory(): { undo: string | null; redo: string | null };
  getRecordState(): RecordState;
  getLastCommitFailure(): string | null;
  isCollection(): boolean;
  listCompositions(): { id: CompositionId; name: string }[];
  getBackupSnapshot(draft?: WorkflowDraft): StudioBackup | null;
  subscribe(listener: () => void): Release;
  guardSpaceTransition(check: TransitionGuard): Release;
  beginHistoryGroup(): void | false;
  endHistoryGroup(): void | false;
  undo(): SaveResult;
  redo(): SaveResult;
  commitCompletedOperation(candidate: WorkflowDraft, options?: CommitOptions): SaveResult;
  /** Composition capability: new native layers and their cell membership commit together. Does not change editing focus. */
  commitInCell?(cellId: ShapeId, candidate: WorkflowDraft, options?: CommitOptions): SaveResult;
  retryCompletedOperation(
    createCandidate: (draft: WorkflowDraft) => WorkflowDraft | null | false,
    options?: CommitOptions
  ): SaveResult;
  restoreBackup(candidate: StudioBackup, options?: RestoreOptions): SaveResult;
  createComposition(
    name: string,
    options?: { canvas?: CanvasLayout; layout?: 'canvas' | 'bento'; generateId?: () => string }
  ): CompositionId | false;
  deleteComposition(id: CompositionId): CompositionId | null | false;
  switchComposition(id: CompositionId, options?: { canvas?: CanvasLayout }): SaveResult;
  renameComposition(name: string, options?: { canvas?: CanvasLayout }): SaveResult;
  leaveSpace(
    value?: undefined,
    options?: { canvas?: CanvasLayout; retainEditor?: boolean }
  ): SaveResult;
}
/** Mounted editor/visitor windows are reached only after the readable-draft boundary. */
export interface MountedSpaceStore extends CompositionScope {
  getSnapshot(): WorkflowDraft;
  getDraft(): WorkflowDraft;
}
interface ArtworkMenuEntry {
  id: string;
  label: string;
  disabled?: boolean;
  reason?: string;
}
export interface ArtworkMenuCommand extends ArtworkMenuEntry {
  run: () => void;
  children?: never;
}
export interface ArtworkMenuGroup extends ArtworkMenuEntry {
  children: ArtworkMenuCommand[];
  run?: never;
}
export type ArtworkMenuAction = ArtworkMenuCommand | ArtworkMenuGroup;
export interface ToolSource {
  cellFill?: ReactNode;
  color?: ReactNode;
  shape?: (tools: {
    section: (name: string, children: ReactNode, title?: string, open?: boolean) => ReactNode;
    transform: ReactNode;
    position: ReactNode;
    information: ReactNode;
  }) => ReactNode;
  image?: (tools: { transform: ReactNode; position: ReactNode; information: ReactNode }) => ReactNode;
  text?: (tools: {
    transform: ReactNode;
    color: ReactNode;
    position: ReactNode;
    information: ReactNode;
  }) => ReactNode;
  cell?: (tools: {
    section: (name: string, children: ReactNode, title?: string, open?: boolean) => ReactNode;
    requestedSection?: string;
    request?: number;
    historyBlocked?: string | null;
  }) => ReactNode;
  actions?: {
    disabled?: boolean;
    duplicate: { disabled?: boolean; reason?: string; run: () => void };
    items?: ArtworkMenuAction[];
  };
}
export interface ViewTransform {
  scale: number;
  x: number;
  y: number;
  frame?: Frame;
  gridScale?: number;
  cellRadius?: number;
}
export type ResizeLayoutKey = 'texts' | 'imageModules' | 'shapes';
/** The registration hook and operation adapters use the same complete capability. */
export type ResizeTarget = SpaceResizeTarget;
export interface SpaceActionsValue {
  registerArtworkOpener?(id: ModuleId, action: MutableRefObject<() => void>): Release;
  registerInspection?(
    id: ModuleId,
    action: MutableRefObject<(source?: HTMLElement) => boolean | void>
  ): Release;
}
export interface SpaceViewGeometry {
  scale: number;
  transforms: Partial<Record<WindowId, ViewTransform>>;
  presentationTransforms?: Partial<Record<WindowId, ViewTransform>>;
  entries: Map<WindowId, HTMLElement>;
}
/** The sole mounted provider supplies these registries and callbacks together. */
export interface MountedSpaceViewValue extends SpaceViewGeometry {
  store?: MountedSpaceStore;
  groupDrop?: MutableRefObject<{
    preview(pointer: Pick<PointerEvent, 'clientX' | 'clientY'>, ids: WindowId[]): void;
    commit(pointer: Pick<PointerEvent, 'clientX' | 'clientY'>, ids: WindowId[]): boolean;
    cancel(): void;
  } | null>;
  toolSources: Map<ModuleId, MutableRefObject<ToolSource>>;
  toolsChanged: () => void;
  frames: Map<WindowId, MutableRefObject<Frame | null> & { move?: ((position: Position) => void) | null }>;
  resizeTargets: Map<WindowId, MutableRefObject<ResizeTarget | null>>;
  register: (id: WindowId, node: HTMLElement | null) => void;
  changed: () => void;
}
/** Standalone windows have geometry only, without a partial live registry. */
export interface StandaloneSpaceViewValue extends SpaceViewGeometry {
  store?: undefined;
  groupDrop?: undefined;
  toolSources?: undefined;
  toolsChanged?: undefined;
  frames?: undefined;
  resizeTargets?: undefined;
  register?: undefined;
  changed?: undefined;
}
export type SpaceViewValue = MountedSpaceViewValue | StandaloneSpaceViewValue;
export interface CapturePresentationInput {
  layout: CanvasLayout;
  identityOpen: boolean;
  texts?: { id: TextId }[];
  imageModules?: { id: ImageId }[];
  shapes?: { id: ShapeId }[];
  textPresentations?: Partial<Record<TextId, TextPresentation>>;
  imagePresentations?: Partial<Record<ImageId, ImagePresentation>>;
  shapePresentations?: Partial<Record<ShapeId, ShapePresentation>>;
  savedImagePresentations?: ImagePresentation[];
  savedShapePresentations?: ShapePresentation[];
}
export type CapturePresentationResult =
  { value: CanvasLayout; error: null } | { value: null; error: string };

export interface Vector {
  x: number;
  y: number;
}
export interface SpaceBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';
export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
export type SpaceTransforms = Partial<Record<WindowId, ViewTransform>>;
export type SetSpaceTransforms = Dispatch<SetStateAction<SpaceTransforms>>;
export type FrameRegistration = MutableRefObject<Frame | null> & {
  move?: ((position: Position) => void) | null;
};
/** Visitor inputs cannot carry an authored writer, including through a wider object. */
export interface VisitorOperationOrigin {
  kind: 'visitor';
  isCurrent(): boolean;
  store?: never;
  profileAddress?: never;
  getPresentation?: never;
}
export interface OwnerOperationOrigin {
  kind: 'owner';
  isCurrent(): boolean;
  store: MountedSpaceStore;
  profileAddress: string;
  getPresentation(): CanvasLayout;
}
export type SpaceOperationOrigin = VisitorOperationOrigin | OwnerOperationOrigin;
export interface OperationGeometry {
  scale: number;
  rectangle(nodes: readonly HTMLElement[]): Frame | null;
  bounds(): SpaceBounds;
}
export interface MoveOperationInput {
  origin: SpaceOperationOrigin;
  selection: {
    authoredPositions?: boolean;
    ids: readonly WindowId[];
    selectedIds: readonly WindowId[];
    content: WorkflowDraft;
    layers: readonly (ModuleId | { children: ModuleId[] })[];
  };
  registry: { entries: ReadonlyMap<WindowId, HTMLElement>; frames: ReadonlyMap<WindowId, FrameRegistration> };
  geometry: OperationGeometry & {
    snap(candidate: Frame, nodes: readonly HTMLElement[], scale: number, bypass: boolean): Partial<Position>;
  };
  transforms: SpaceTransforms;
  setTransforms: SetSpaceTransforms;
  reportError(message: string): void;
}
export interface SpaceMoveOperation {
  ids: WindowId[];
  nodes: HTMLElement[];
  mode: 'visitor' | 'presentation' | 'authored';
  beforeTransforms: SpaceTransforms;
  valid(): boolean;
  preview(delta: Vector, bypass?: boolean): SpaceTransforms | null;
  commit(): boolean;
}
export type ResizeContentExpectation = { layoutKey: ResizeLayoutKey; expected: unknown };
/** Module data is deliberately opaque to the host; only module preparers interpret it. */
export interface SelectionResizeCandidate extends Frame {
  id: WindowId;
  store: MountedSpaceStore;
  profileAddress: string;
  parentTextId?: TextId;
  gridScale?: number;
  getPresentation?: () => CanvasLayout;
  prepare(draft: WorkflowDraft, change: SelectionResizeChange): WorkflowDraft;
  applyFrame(frame: Frame): void;
  reportError?: (message: string) => void;
}
export type SelectionResizeChange = SelectionResizeCandidate & ResizeContentExpectation;
export type SelectionResizeCommit = (changes: SelectionResizeChange[]) => boolean;
export interface ResizeTargetCapabilities {
  enabled: boolean;
  store?: MountedSpaceStore;
  profileAddress: string;
  parentTextId?: TextId;
  prepare: SelectionResizeChange['prepare'];
  commit: SelectionResizeCommit;
  /** Image history restores position only; other targets restore their full frame. */
  applyFrame(frame: Position | Frame): void;
  reportError?: (message: string) => void;
  reflow?: boolean;
  continuousGeometry?: boolean;
  maximumWidth: number;
  maximumHeight: number;
  minimumScale?: number;
  maximumScale?: number;
  groupScaleLimits?: { minimum: number; maximum: number };
  resizeStep?: number;
  resizeCorner?: (frame: Frame, corner: ResizeCorner, delta: Vector, bypass: boolean) => Frame;
  constrainFrame?: (frame: Frame, options: { edge: ResizeCorner; bounds: SpaceBounds }) => Frame;
}
export type SpaceResizeTarget = ResizeTargetCapabilities &
  ResizeContentExpectation &
  (
    | { minimumSize: number; minimumWidth?: number; minimumHeight?: number }
    | { minimumSize?: number; minimumWidth: number; minimumHeight: number }
  );
/** The adapter checks enabled, writer identity and profile before using this refinement. */
export type AuthoredResizeTarget = SpaceResizeTarget & { store: MountedSpaceStore };
export interface ResizeOperationInput {
  origin: SpaceOperationOrigin;
  ids: WindowId[];
  registry: {
    entries: ReadonlyMap<WindowId, HTMLElement>;
    resizeTargets: ReadonlyMap<WindowId, MutableRefObject<SpaceResizeTarget | null>>;
  };
  geometry: OperationGeometry & {
    cameraOffset: Vector;
    moduleScale(id: WindowId): number;
    areaBounds(): SpaceBounds;
    snapResize(
      rectangle: Frame,
      anchor: Vector,
      corner: ResizeCorner,
      factor: number,
      nodes: readonly HTMLElement[],
      scale: number,
      minimum: number,
      maximum: number,
      bypass: boolean
    ): number;
  };
  transforms: SpaceTransforms;
  corner: ResizeCorner;
  setTransforms: SetSpaceTransforms;
}
export interface SpaceResizeOperation {
  ids: WindowId[];
  nodes: HTMLElement[];
  mode: 'visitor' | 'authored';
  beforeTransforms: SpaceTransforms;
  valid(): boolean;
  preview(delta: Vector, bypass?: boolean): boolean;
  previewByKey(key: ArrowKey, shift?: boolean, bypass?: boolean): boolean;
  commit(): boolean;
}
export type GestureStartEvent = Pick<PointerEvent, 'button' | 'pointerId' | 'clientX' | 'clientY'>;
export interface GestureMoveInput {
  captureTarget?: HTMLElement;
  /** Native focus owner, distinct from pointer capture; restored only on valid Escape cancellation. */
  focusTarget?: HTMLElement;
  nodes: readonly HTMLElement[];
  beforeTransforms: SpaceTransforms;
  valid?: () => boolean;
  preview(delta: Vector, bypass: boolean): SpaceTransforms | null;
  commit(transforms: SpaceTransforms): boolean;
  previewDrop(event: PointerEvent): void;
  commitDrop(event: PointerEvent): boolean;
}
export type GestureResizeInput = Pick<SpaceResizeOperation, 'beforeTransforms' | 'valid'> & {
  commit(pointer: PointerEvent): boolean;
  preview(delta: Vector, bypass?: boolean, push?: boolean): void;
  onFinish?(): void;
};
export interface GestureMarqueeInput<Selection> {
  beforeSelection: Selection;
  previousSelection: WindowId[];
  hits(rectangle: Frame): WindowId[];
}
export interface SpaceGestureInput<Selection> {
  getHost(): HTMLElement | null;
  restoreTransforms(transforms: SpaceTransforms): void;
  replaceSelection?(ids: WindowId[]): void;
  restoreSelection?(selection: Selection): void;
  previewMarquee?(rectangle: Frame | null): void;
  finishSnap?(): void;
  cancelDrop?(): void;
  events?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  visibility?: Document;
}
export interface SpaceGestures<Selection> {
  isActive(): boolean;
  ownsPointer(pointerId: number): boolean;
  cancel(rollback?: boolean): void;
  releaseAbandoned(): number | null;
  beginMove(event: GestureStartEvent, operation: GestureMoveInput): boolean;
  beginResize(event: GestureStartEvent, operation: GestureResizeInput): boolean;
  beginMarquee(event: GestureStartEvent, operation: GestureMarqueeInput<Selection>): boolean;
}

/** Host input sees selection intent and geometry, never a draft writer. */
export type ArtworkGroupId = `composition:${string}`;
export interface ArtworkLayerGroup {
  id: ArtworkGroupId;
  children: ModuleId[];
  stackPosition?: Position;
}
export type ArtworkLayer = ModuleId | ArtworkLayerGroup;
export interface SelectionSnapshot {
  ids: WindowId[];
  mode?: string;
  blockId?: ArtworkGroupId | null;
}
export interface SpaceSelectionView extends SpaceViewGeometry {
  content: WorkflowDraft;
  layers: ArtworkLayer[];
  selection: WindowId[];
  selectionMode: string;
  moduleSelectionBounds: boolean;
  editingBlockId: ArtworkGroupId | null;
  interactionTool: string;
  presentationTransforms: SpaceTransforms;
  setSelection: Dispatch<SetStateAction<WindowId[]>>;
  selectArtwork(id: WindowId): void;
  selectLayers(ids: WindowId[], additive?: boolean, blockId?: ArtworkGroupId): void;
  focusModule(id: WindowId): void;
  enterBlock(id: ArtworkGroupId): void;
  leaveBlock(select?: boolean): void;
  captureSelection(): SelectionSnapshot;
  inspections: Map<WindowId, MutableRefObject<((source?: HTMLElement) => boolean | void) | null>>;
}
export interface SelectionInputView extends SpaceSelectionView {
  /** Only presence is inspected by input routing; commits go through commands. */
  store?: Pick<MountedSpaceStore, 'isCurrent'>;
}
export interface SpaceCell {
  id: ShapeId;
  members: ModuleId[];
}
export interface SpaceCellSelection {
  cells: SpaceCell[];
  editingCellId: ShapeId | null;
  enterCell(id: ShapeId): void;
  leaveCell(select?: boolean): void;
}
export interface TransformCellStore extends MountedSpaceStore {
  duplicateLayers(
    ids: WindowId[],
    delta: Vector,
    destination: ShapeId | null | undefined,
    expectedGeneration: number,
    presentation: CanvasLayout
  ): WindowId[];
  setEditingCell(id: ShapeId | null): boolean;
}
export interface TransformCellContext extends SpaceCellSelection {
  store: TransformCellStore;
  moveLayers(
    ids: WindowId[],
    target: ShapeId | null,
    generation: number,
    presentation: CanvasLayout,
    options: { offsets: Partial<Record<WindowId, Vector>> }
  ): void;
}
export interface TransformCommandView extends SpaceViewGeometry {
  store?: MountedSpaceStore;
  profileAddress: string;
  content: WorkflowDraft;
  layers: ArtworkLayer[];
  selection: WindowId[];
  editingBlockId: ArtworkGroupId | null;
  frames: Map<WindowId, FrameRegistration>;
  resizeTargets: Map<WindowId, MutableRefObject<SpaceResizeTarget | null>>;
  hiddenModuleIds: WindowId[];
  editorHiddenIds: WindowId[];
  getPresentation(): CanvasLayout;
  setTransforms: SetSpaceTransforms;
  selectLayers(ids: WindowId[]): void;
  groupDrop: NonNullable<MountedSpaceViewValue['groupDrop']>;
}
export interface SpaceInputNavigation {
  canGoBack: boolean;
  goBack(): boolean;
  isPanning(): boolean;
  hasCapturedPointer(): boolean;
}
export interface SpaceTransformNavigation {
  getCamera(): { scale: number; offset: Vector };
  isPanning(): boolean;
}
export interface SpaceMovementSnap {
  (candidate: Frame, nodes: readonly HTMLElement[], scale: number, bypass: boolean): Partial<Position>;
  begin(event: PointerEvent | KeyboardEvent, nodes: readonly HTMLElement[]): void;
  rectangle(nodes: readonly HTMLElement[]): Frame | null;
  resize: ResizeOperationInput['geometry']['snapResize'];
}
export interface SpaceTransformCommands {
  beginDuplicate(event: PointerEvent): boolean;
  beginMove(event: PointerEvent, ids?: WindowId[]): void;
  moveByKey(event: KeyboardEvent, current: TransformCommandView, ids: WindowId[], step: number): void;
  beginResize(event: PointerEvent, corner: ResizeCorner): void;
  resizeByKey(event: KeyboardEvent, corner: ResizeCorner): void;
}
export interface SpaceTransformCommandInput {
  readView(): TransformCommandView;
  readCells(): TransformCellContext | null;
  getHost(): HTMLElement | null;
  gestures: SpaceGestures<SelectionSnapshot>;
  navigation: SpaceTransformNavigation;
  snap: SpaceMovementSnap;
  workspaceBounds(): SpaceBounds;
  areaBounds(): SpaceBounds;
  canvasArea(): Frame;
  selectionBounds(): Frame | null;
  selectedIds(): WindowId[];
  dropTarget: MutableRefObject<HTMLElement | null>;
  reportError(message: string): void;
  previewMarquee(frame: Frame | null): void;
}
export interface SpaceSelectionInputCommands extends Pick<
  SpaceTransformCommands,
  'beginDuplicate' | 'beginMove'
> {
  navigation: SpaceInputNavigation;
  moveByKey(event: KeyboardEvent, ids: WindowId[], step: number): void;
  pick(event: PointerEvent): boolean;
}
export interface SpaceSelectionInput {
  host: HTMLElement;
  events?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  readView(): SelectionInputView;
  readCells(): SpaceCellSelection | null;
  readCommands(): SpaceSelectionInputCommands;
  gestures: SpaceGestures<SelectionSnapshot>;
  locked: boolean;
  focusModules(ids: WindowId[], toggle?: boolean): boolean;
  inspectionTarget: MutableRefObject<WindowId | null>;
  clusterDrag: MutableRefObject<((event: PointerEvent, cellId: ShapeId) => void) | null>;
}
