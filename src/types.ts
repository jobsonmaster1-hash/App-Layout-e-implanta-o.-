export type BoardKey = 'pa' | 'pb' | 'bov' | 'sui' | 'ave';
export type SectionKey =
  | BoardKey
  | 'islands'
  | 'counter'
  | 'os'
  | 'cat'
  | 'list'
  | 'tech'
  | 'labels'
  | 'book'
  | 'completed';
export type EpsonPaperKey = 'a5' | 'b5' | 'a4' | 'b4' | 'tabloid' | 'a3';
export type FormatKey = EpsonPaperKey | 'a2' | 'a1' | '16x9' | 'master';
export type MosaicSheetsCount = 1 | 2 | 4 | 6 | 9 | 16;

export interface BoardSectionVisibility {
  showPhoto: boolean;
  showSummary: boolean;
  showGrid: boolean;
}

export interface BoardExtraFrame {
  id: string;
  title: string;
  subtitle: string;
  photo: PhotoState;
}

export interface StoreInfo {
  id: string;
  name: string;
  addr: string;
  osCode?: string;
  isCustom?: boolean;
}

export interface CatalogItem {
  c: string;
  n: string;
  t: string;
  p: string;
}

export interface ColDef {
  l: string;
  s: string;
  c: string;
  cm: number;
}

export interface RowDef {
  n: string;
  s: string;
  b?: number;
}

export type CellTuple = [string, string, string]; // [name, code, tray]

export interface BoardData {
  title: string;
  badge: string;
  theme: string;
  cols: ColDef[];
  rows: RowDef[];
  cells: CellTuple[][];
  info: [string, string, string, string][];
}

export type PhotoFitMode = 'cover' | 'contain' | 'fill';

export interface PhotoState {
  src: string | null;
  x: number;
  y: number;
  zoom: number;
  stretchX?: number;
  stretchY?: number;
  rot90: number;
  tilt: number;
  fit: PhotoFitMode;
  locked: boolean;
}

export interface OSMeta {
  num: string;
  date: string;
  beefDate?: string;
  startTime?: string;
  endTime?: string;
  shift: string;
  gerente: string;
  gerenteNivel?: 'G1' | 'G2';
  pereciveis: string;
  encarregado: string;
  acougueiro: string;
  obs: string;
}

export interface OSTask {
  id?: string;
  zone: string;
  code: string;
  name: string;
  tray: string;
  fronts: number;
  meta: string;
  beefDate?: string;
  producedQty?: string;
  resp: string;
  status: 'Em Aberto' | 'Ruptura' | 'Pendente' | 'Em Produção' | 'Abastecido' | 'Conferido';
  manual?: boolean;
}

export type LabelSourceMode = BoardKey | 'all' | 'boutique25';
export type LabelQuantityMode = 'fronts' | 'trays' | 'unique';
export type LabelLogoMode = 'boutique' | 'lion' | 'crest' | 'custom';
export type LabelOsFilterMode = 'all' | 'attention' | 'ruptura' | 'prod';

export interface DoorLabelsConfig {
  sourceMode: LabelSourceMode;
  quantityMode: LabelQuantityMode;
  trayCapacities: Record<string, number>;
  customOverrides?: Record<string, number>;
  prepOverrides?: Record<string, string>;
  logoMode: LabelLogoMode;
  customLogoSrc?: string | null;
  osFilterMode?: LabelOsFilterMode;
}

export type BookExtraCategory = 'Antes' | 'Depois' | 'Equipe' | 'Destaque';

export interface BookExtraPhoto {
  id: string;
  src: string;
  title: string;
  category: BookExtraCategory;
  caption: string;
  createdAt: string;
  x?: number;
  y?: number;
  zoom?: number;
  stretchX?: number;
  stretchY?: number;
  rot90?: number;
  tilt?: number;
  fit?: PhotoFitMode;
}

export type CutOrientation = 'vertical' | 'horizontal' | 'cubes' | 'ground' | 'piece' | 'medallions';
export type CutProtein = 'Bovinos' | 'Suínos' | 'Aves' | 'Peixes/Outros';

export interface CutSheetItem {
  id: string;
  code: string;
  name: string;
  protein: CutProtein;
  trayCode: string;
  trayBadgeLabel: string;
  unitSpecLabel: string;
  unitWeightG: number;
  pieceCount: number;
  pieceUnitLabel: string;
  netWeightG: number;
  tareG: number;
  grossWeightG: number;
  thickness?: string;
  orientation: CutOrientation;
  orientationManual?: boolean;
  photoSrc: string | null;
  photoX?: number;
  photoY?: number;
  photoZoom?: number;
  photoStretchX?: number;
  photoStretchY?: number;
  photoRot90?: number;
  photoTilt?: number;
  photoFit?: PhotoFitMode;
  sealTitle: string;
  sealPos: string;
  labelTitle: string;
  labelPos: string;
  filmInstruction: string;
  tareDetail: string;
  preparationNote?: string;
}

export interface StoreCompletionInfo {
  completed: boolean;
  completedAt: string;
  completedBy: string;
  notes: string;
}

export type IslandZoneKey =
  | 'lado_a'
  | 'lado_b'
  | 'cab_1'
  | 'cab_2'
  | 'aerea'
  | 'aerea_b'
  | 'pontas';

export interface IslandItem {
  id: string;
  zone: IslandZoneKey;
  bayIndex?: number;
  name: string;
  code: string;
  tray: string;
  qty?: string;
}

export interface IslandUnit {
  id: string;
  number?: number;
  title: string;
  subtitle: string;
  color: string;
  baysPerSide?: number;
  baySizeM?: number;
  hasHead1?: boolean;
  hasHead2?: boolean;
  hasAerial?: boolean;
  head1Label?: string;
  head2Label?: string;
  notes?: string;
  items: IslandItem[];
}

export interface StoreState {
  boards: Record<BoardKey, BoardData>;
  bovSyncWithPb?: boolean;
  summarySyncWithBoard?: boolean;
  photos: Record<BoardKey, PhotoState>;
  boardFrames?: Partial<Record<BoardKey, BoardExtraFrame[]>>;
  boardLayout?: Partial<Record<BoardKey, BoardSectionVisibility>>;
  osMeta: OSMeta;
  osTasks: OSTask[];
  osSource?: BoardKey | 'atm';
  osChecks?: Record<string, boolean>;
  doorLabels?: DoorLabelsConfig;
  bookTitle?: string;
  bookNotes?: Partial<Record<BoardKey, string>>;
  bookExtras?: BookExtraPhoto[];
  cutSheets?: CutSheetItem[];
  islands?: IslandUnit[];
  butcherCounter?: ButcherCounterData;
  completion?: StoreCompletionInfo;
}

export type ButcherCounterPresetKey = '36_4x3x3' | '25_5x5';
export type ButcherCounterZoneKey =
  | 'tray'
  | 'aerial_hook'
  | 'aerial_base'
  | 'acrylic_left'
  | 'acrylic_right'
  | 'acrylic_section'
  | 'corner_hook'
  | 'corner_base'
  | 'corner_cuba'
  | 'lateral_hook'
  | 'lateral_base'
  | 'lateral_acrylic';

export interface ButcherCounterItem {
  id: string;
  name: string;
  code: string;
  packaging: string;
  color: string;
  qty?: string;
  notes?: string;
}

export interface ButcherCounterModule {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  cols: number;
  rows: number;
  /** Indexed by `${row}_${col}` (0-based) */
  trays: Record<string, ButcherCounterItem>;
}

export interface ButcherCounterAerialBay {
  id: string;
  title: string;
  hooks: ButcherCounterItem[];
  baseItems: ButcherCounterItem[];
}

export type ButcherCounterLateralSide = 'left' | 'right';

export interface ButcherCounterAcrylicSection {
  id: string;
  title: string;
  color: string;
  /** Physical width of each narrow acrylic column in cm (15–20 cm, default 18 cm) */
  widthCm?: number;
  items: ButcherCounterItem[];
}

export interface ButcherCounterLowerAcrylic {
  enabled: boolean;
  leftTitle: string;
  rightTitle: string;
  leftItems: ButcherCounterItem[];
  rightItems: ButcherCounterItem[];
  sections?: ButcherCounterAcrylicSection[];
}

export interface ButcherCounterLateralModule {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  /** Lateral mounting side relative to the central counter vitrine */
  side?: ButcherCounterLateralSide;
  hooks: ButcherCounterItem[];
  baseItems: ButcherCounterItem[];
  acrylicSections: ButcherCounterAcrylicSection[];
}

export interface ButcherCounterCorner {
  enabled: boolean;
  title: string;
  hasTicketPanel: boolean;
  /** Lateral mounting side for Porta 1 (defaults to 'right') */
  side?: ButcherCounterLateralSide;
  hooks: ButcherCounterItem[];
  baseItems?: ButcherCounterItem[];
  cubas: ButcherCounterItem[];
  sideModules?: ButcherCounterLateralModule[];
}

export interface ButcherCounterData {
  preset: ButcherCounterPresetKey;
  title: string;
  subtitle: string;
  scalesCount: number;
  hasTicketDispenser: boolean;
  hasAerial: boolean;
  aerialBays: ButcherCounterAerialBay[];
  modules: ButcherCounterModule[];
  lowerAcrylic?: ButcherCounterLowerAcrylic;
  corner: ButcherCounterCorner;
  notes?: string;
}

export interface CompletedStoreMetrics {
  totalFronts: number;
  totalMetersStr: string;
  occupancyPercent: number;
  occupiedCells: number;
  totalCells: number;
  photoCount: number;
  boardPhotoCount?: number;
  extraPhotoCount: number;
  cutSheetCount?: number;
  osDoneCount: number;
  osTotalCount: number;
  alignedWithPb: boolean;
}

export interface CompletedStoreRecord {
  id: string;
  storeId: string;
  storeName: string;
  storeAddr: string;
  completedAt: string;
  completedBy: string;
  notes: string;
  gerente: string;
  pereciveis: string;
  encarregado: string;
  acougueiro: string;
  metrics: CompletedStoreMetrics;
  snapshot?: StoreState;
}

export interface FormatConfig {
  label: string;
  css: string;
  pZoom: number;
  boxW: string;
  boxH: string;
  w: number;
  h: number;
  wide: boolean;
}
