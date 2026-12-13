/**
 * Sitenin tek ikon seti: Lucide (lucide-react). Hepsi 24 px ızgarada, aynı çizgi kalınlığında.
 * Eski isimler korunur (name="comment" vb.), böylece sitedeki tüm kullanımlar otomatik yeni sete geçer.
 * Lucide'de bulunmayan marka logoları (WhatsApp, LinkedIn…) aynı çizgi diliyle burada çizilir.
 *
 * Kullanım: <Icon name="heart" size={20} filled />  · filled: ikonun içini doldurur (aktif menü, beğeni, kaydet).
 */
import {
  Award, ArrowRight, ArrowLeft, ArrowUp, ArrowDown, Ban, Bell, BellOff, BellRing, BookOpen, Bookmark, BookmarkX, Briefcase,
  Building2, Calendar, CalendarDays, Camera, Captions, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  CircleAlert, CircleHelp, Clock, Command, Compass, Copy, CornerUpLeft, Download, Ellipsis, Eye, EyeOff, File, FileText,
  Flag, FlaskConical, Folder, Globe, GraduationCap, Hash, Heart, House, Image, ImagePlus, Info, Keyboard, Landmark, Layers,
  LayoutGrid, Library, Link2, ListFilter, Lock, LogOut, Mail, MapPin, Maximize2, Megaphone, Menu, MessageCircle,
  MessageCircleHeart, MessagesSquare, Mic, Minimize2, Minus, Monitor, Moon, Move, Palette, Paperclip, Pause, PenLine, Phone,
  Pin, Play, Plus, QrCode, Quote, Reply, RotateCw, Rocket, School, Search, Send, SendHorizontal, Settings, Share2, Shield,
  ShieldCheck, Shuffle, SlidersHorizontal, Smile, SmilePlus, Sparkles, Star, Sun, Target, Trash2, TrendingUp, TriangleAlert,
  Trophy, Undo2, Upload, User, UserCheck, UserPlus, Users, Video, Volume2, VolumeX, X, Zap, Crop, Expand, Shrink, Wand2,
  RefreshCw, Lightbulb, Coffee, Music, Leaf, Snowflake, PartyPopper, ArrowUpRight, Images, CircleCheck, Activity,
  NotebookPen, PanelLeftClose, PanelLeftOpen, Languages, Type, Eraser, Highlighter, Pen, LassoSelect, Hand, ZoomIn, ZoomOut,
  Redo2, Square, Circle, FileUp, FolderPlus, FolderOpen, HardDrive, Bot, Timer, BookMarked, AlignLeft, Grid3x3, Save,
  CloudOff, Cloud, LoaderCircle, History, Newspaper, Brain, BookOpenText, MousePointer2, Spline, Slash, Triangle, GripVertical,
  Contrast, Accessibility, KeyRound, ScrollText, CircleX, Feather, Columns2, CalendarClock, ListTodo, AudioLines, CircleStop,
  MessageSquareText, RotateCcw, Presentation, Sheet, Printer, SunMoon, Ruler, CaseSensitive, FilePlus2, FileImage, Pipette,
  Bold, Italic, Underline, Strikethrough, AlignCenter, AlignRight, AlignJustify, ListOrdered, List, IndentIncrease, IndentDecrease,
  Table, Heading1, Heading2, Heading3, Baseline, PinOff, ArrowDownWideNarrow, Calculator, Code, ExternalLink, ArchiveRestore,
  Highlighter as HighlighterPen, RemoveFormatting, Link as LinkIcon, Unlink, FileDown, LayoutList, PaintBucket,
} from 'lucide-react';

const MAP = {
  home: House, compass: Compass, user: User, users: Users, plus: Plus, heart: Heart, comment: MessageCircle,
  messages: MessagesSquare, bookmark: Bookmark, bookmarkOff: BookmarkX, search: Search, bell: Bell, bellOff: BellOff,
  bellRing: BellRing, logout: LogOut, mail: Mail, lock: Lock, shield: ShieldCheck, shieldPlain: Shield, check: Check,
  checkCheck: CheckCheck, x: X, send: SendHorizontal, sendUp: Send, sparkles: Sparkles, share: Share2, alert: TriangleAlert,
  alertCircle: CircleAlert, graduation: GraduationCap, eye: Eye, eyeOff: EyeOff, menu: Menu, trendingUp: TrendingUp,
  filter: ListFilter, sliders: SlidersHorizontal, link: Link2, edit: PenLine, calendar: CalendarDays, calendarPlain: Calendar,
  target: Target, trash: Trash2, camera: Camera, image: Image, imagePlus: ImagePlus, images: Images, file: FileText,
  fileBlank: File, upload: Upload, download: Download, shuffle: Shuffle, chevronLeft: ChevronLeft, chevronRight: ChevronRight,
  chevronDown: ChevronDown, chevronUp: ChevronUp, more: Ellipsis, phone: Phone, copy: Copy, mapPin: MapPin, clock: Clock,
  ban: Ban, flag: Flag, building: Building2, landmark: Landmark, play: Play, pause: Pause, arrowRight: ArrowRight,
  arrowLeft: ArrowLeft, arrowUp: ArrowUp, arrowDown: ArrowDown, arrowUpRight: ArrowUpRight, globe: Globe, sun: Sun,
  moon: Moon, monitor: Monitor, qr: QrCode, award: Award, trophy: Trophy, paperclip: Paperclip, userPlus: UserPlus,
  userCheck: UserCheck, star: Star, minus: Minus, video: Video, move: Move, smile: Smile, smilePlus: SmilePlus,
  layers: Layers, rotateCw: RotateCw, refresh: RefreshCw, undo: Undo2, volume: Volume2, volumeOff: VolumeX,
  maximize: Maximize2, minimize: Minimize2, grid: LayoutGrid, cc: Captions, folder: Folder, briefcase: Briefcase,
  reply: Reply, replyCorner: CornerUpLeft, quote: Quote, pin: Pin, mic: Mic, command: Command, keyboard: Keyboard,
  megaphone: Megaphone, library: Library, school: School, book: BookOpen, flask: FlaskConical, palette: Palette,
  rocket: Rocket, zap: Zap, settings: Settings, help: CircleHelp, info: Info, hash: Hash, crop: Crop, expand: Expand,
  shrink: Shrink, wand: Wand2, lightbulb: Lightbulb, coffee: Coffee, music: Music, leaf: Leaf, snowflake: Snowflake,
  party: PartyPopper, circleCheck: CircleCheck, activity: Activity, feedback: MessageCircleHeart,
  notebook: NotebookPen, panelClose: PanelLeftClose, panelOpen: PanelLeftOpen, languages: Languages, type: Type, eraser: Eraser,
  highlighter: Highlighter, pen: Pen, lasso: LassoSelect, hand: Hand, zoomIn: ZoomIn, zoomOut: ZoomOut, redo: Redo2,
  square: Square, circle: Circle, fileUp: FileUp, folderPlus: FolderPlus, folderOpen: FolderOpen, hardDrive: HardDrive, bot: Bot,
  timer: Timer, bookMarked: BookMarked, alignLeft: AlignLeft, grid3: Grid3x3, save: Save, cloudOff: CloudOff, cloud: Cloud,
  loader: LoaderCircle, history: History, newspaper: Newspaper, brain: Brain, bookText: BookOpenText, pointer: MousePointer2,
  spline: Spline, slash: Slash, triangle: Triangle, grip: GripVertical, contrast: Contrast, accessibility: Accessibility,
  key: KeyRound, scroll: ScrollText, circleX: CircleX, feather: Feather, columns: Columns2, calendarClock: CalendarClock,
  todo: ListTodo, audio: AudioLines, stop: CircleStop, chat: MessageSquareText, rotateCcw: RotateCcw, slides: Presentation,
  sheet: Sheet, printer: Printer, sunMoon: SunMoon, ruler: Ruler, textSize: CaseSensitive, filePlus: FilePlus2,
  fileImage: FileImage, pipette: Pipette,
  bold: Bold, italic: Italic, underline: Underline, strikethrough: Strikethrough, alignCenter: AlignCenter, alignRight: AlignRight,
  alignJustify: AlignJustify, listOrdered: ListOrdered, list: List, listTodo: ListTodo, indent: IndentIncrease, outdent: IndentDecrease,
  table: Table, heading1: Heading1, heading2: Heading2, heading3: Heading3, baseline: Baseline, pinOff: PinOff, sortDesc: ArrowDownWideNarrow,
  calculator: Calculator, code: Code, externalLink: ExternalLink, restore: ArchiveRestore, highlighterPen: HighlighterPen,
  clearFormat: RemoveFormatting, link2: LinkIcon, unlink: Unlink, fileDown: FileDown, layoutList: LayoutList, paintBucket: PaintBucket, fileText: FileText
};

/* Lucide'de olmayan marka logoları — aynı 24 px ızgara ve çizgi dili */
const BRANDS = {
  whatsapp: (
    <>
      <path d="M4 20l1.2-4.2A8.2 8.2 0 1 1 8.3 18.9z" />
      <path d="M9.2 8.8c.3 2.6 2.4 4.9 5.3 6 .6-.2 1.3-.8 1.3-1.3l-1.8-.9-.8.8c-1-.4-2-1.3-2.4-2.4l.7-.8-.8-1.8c-.5 0-1.2.6-1.5 1.4z" />
    </>
  ),
  linkedin: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
      <path d="M8 10.5V16M8 7.8v.1M11.5 16v-3.2c0-1.5 1-2.3 2.2-2.3s1.8.8 1.8 2.2V16M11.5 10.5V16" />
    </>
  ),
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17" cy="7" r=".8" fill="currentColor" />
    </>
  ),
  xsocial: <path d="m5 4.5 14 15M19 4.5l-14 15" />,
  telegram: <path d="M20.5 4.5 3.5 11l5.5 2 1.5 5.5 3-3.5 4.5 3.5z" />,
  facebook: <path d="M14 8.5h2.5V5H14a3.5 3.5 0 0 0-3.5 3.5V11H8v3.5h2.5V21H14v-6.5h2.5L17 11h-3V8.8c0-.2.1-.3.3-.3z" />,
};

export const ICON_STROKE = 1.85;

export default function Icon({ name, size = 20, filled = false, className = '', strokeWidth = ICON_STROKE, ...rest }) {
  const Cmp = MAP[name];
  const cls = `ico ${filled ? 'ico--filled' : ''} ${className}`.trim();
  if (Cmp) {
    return (
      <Cmp
        size={size}
        strokeWidth={strokeWidth}
        fill={filled ? 'currentColor' : 'none'}
        aria-hidden="true"
        focusable="false"
        className={cls}
        {...rest}
      />
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cls}
      {...rest}
    >
      {BRANDS[name] || null}
    </svg>
  );
}
