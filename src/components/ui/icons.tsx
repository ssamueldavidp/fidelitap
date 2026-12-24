// src/components/ui/icons.tsx
// Set de íconos de Fidelitap: Phosphor Icons (MIT) en peso "light", el mismo de la app.
// Expone los nombres que usaba la web con lucide-react para no tocar cada pantalla.
import type { ComponentType, CSSProperties } from 'react'
import type { IconProps as PhIconProps, IconWeight } from '@phosphor-icons/react'
import {
  ChartBar,
  Clock as PhClock,
  ArrowLeft as PhArrowLeft,
  ArrowsClockwise,
  Bell as PhBell,
  BellSlash,
  Broadcast,
  Buildings,
  CalendarBlank,
  Camera as PhCamera,
  CameraSlash,
  CaretDown,
  Cards,
  SquaresFour,
  Megaphone as PhMegaphone,
  SlidersHorizontal,
  TrendUp,
  Users as PhUsers,
  CaretUp,
  Check as PhCheck,
  CheckCircle,
  CircleNotch,
  DownloadSimple,
  Eye as PhEye,
  EyeSlash,
  Gift as PhGift,
  ImageSquare,
  Keyboard as PhKeyboard,
  List,
  LockSimple,
  MagnifyingGlass,
  MapPin as PhMapPin,
  Moon as PhMoon,
  Palette as PhPalette,
  Plus as PhPlus,
  Scan,
  ShieldCheck,
  SignOut,
  Sparkle,
  Stack,
  Sun as PhSun,
  Tag as PhTag,
  Trash,
  Warning,
  WarningCircle,
  X as PhX,
  XCircle as PhXCircle,
  Storefront,
  NavigationArrow,
  WhatsappLogo,
  InstagramLogo,
  ArrowRight as PhArrowRight,
  ArrowSquareOut,
  UserPlus as PhUserPlus,
} from '@phosphor-icons/react/dist/ssr'

export interface IconProps {
  size?: number | string
  className?: string
  style?: CSSProperties
  /** Compatibilidad con lucide: 2.5 o más se dibuja en peso "bold". */
  strokeWidth?: number
  color?: string
  weight?: IconWeight
  'aria-hidden'?: boolean
  'aria-label'?: string
}

export type AppIcon = ComponentType<IconProps>

function make(Ph: ComponentType<PhIconProps>, name: string): AppIcon {
  function Icon({ size = 24, strokeWidth, weight, ...rest }: IconProps) {
    const px = typeof size === 'number' ? size : parseFloat(size) || 24
    // Línea fina por defecto; en tamaños pequeños "regular" para que se lea bien.
    const w: IconWeight = weight ?? (strokeWidth && strokeWidth >= 2.5 ? 'bold' : px < 18 ? 'regular' : 'light')
    return <Ph size={size} weight={w} aria-hidden={rest['aria-label'] ? undefined : true} {...rest} />
  }
  Icon.displayName = name
  return Icon
}

export const AlertCircle = make(WarningCircle, 'AlertCircle')
export const AlertTriangle = make(Warning, 'AlertTriangle')
export const ArrowLeft = make(PhArrowLeft, 'ArrowLeft')
export const Bell = make(PhBell, 'Bell')
export const BellOff = make(BellSlash, 'BellOff')
export const Building2 = make(Buildings, 'Building2')
export const CalendarDays = make(CalendarBlank, 'CalendarDays')
export const Camera = make(PhCamera, 'Camera')
export const CameraOff = make(CameraSlash, 'CameraOff')
export const Check = make(PhCheck, 'Check')
export const CheckCircle2 = make(CheckCircle, 'CheckCircle2')
export const ChevronDown = make(CaretDown, 'ChevronDown')
export const ChevronUp = make(CaretUp, 'ChevronUp')
export const Download = make(DownloadSimple, 'Download')
export const Eye = make(PhEye, 'Eye')
export const EyeOff = make(EyeSlash, 'EyeOff')
export const Gift = make(PhGift, 'Gift')
export const Image = make(ImageSquare, 'Image')
export const Keyboard = make(PhKeyboard, 'Keyboard')
export const Layers = make(Stack, 'Layers')
export const Loader2 = make(CircleNotch, 'Loader2')
export const Lock = make(LockSimple, 'Lock')
export const LogOut = make(SignOut, 'LogOut')
export const MapPin = make(PhMapPin, 'MapPin')
export const Menu = make(List, 'Menu')
export const Moon = make(PhMoon, 'Moon')
export const Palette = make(PhPalette, 'Palette')
export const Plus = make(PhPlus, 'Plus')
export const Radio = make(Broadcast, 'Radio')
export const RefreshCw = make(ArrowsClockwise, 'RefreshCw')
export const ScanLine = make(Scan, 'ScanLine')
export const Search = make(MagnifyingGlass, 'Search')
export const Shield = make(ShieldCheck, 'Shield')
export const Sparkles = make(Sparkle, 'Sparkles')
export const Sun = make(PhSun, 'Sun')
export const Tag = make(PhTag, 'Tag')
export const Trash2 = make(Trash, 'Trash2')
export const X = make(PhX, 'X')
export const XCircle = make(PhXCircle, 'XCircle')
export const CreditCard = make(Cards, 'CreditCard')
export const LayoutDashboard = make(SquaresFour, 'LayoutDashboard')
export const Megaphone = make(PhMegaphone, 'Megaphone')
export const Settings = make(SlidersHorizontal, 'Settings')
export const TrendingUp = make(TrendUp, 'TrendingUp')
export const Users = make(PhUsers, 'Users')
export const BarChart3 = make(ChartBar, 'BarChart3')
export const Clock = make(PhClock, 'Clock')
export const Store = make(Storefront, 'Store')
export const Navigation = make(NavigationArrow, 'Navigation')
export const Whatsapp = make(WhatsappLogo, 'Whatsapp')
export const Instagram = make(InstagramLogo, 'Instagram')
export const ArrowRight = make(PhArrowRight, 'ArrowRight')
export const ExternalLink = make(ArrowSquareOut, 'ExternalLink')
export const UserPlus = make(PhUserPlus, 'UserPlus')
