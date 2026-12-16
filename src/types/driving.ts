export type ExperienceTag = "taxi" | "drift" | "track" | "free";

export type Region = "서울" | "경기" | "인천" | "충남" | "강원";

export type VenueKind = "driving_center" | "motorstudio";

export type BrandKey = "bmw" | "amg" | "hyundai" | "motorstudio";

export type EventCategory =
  | "booking_open"
  | "center_schedule"
  | "motorstudio";

export type VehicleFilterKey =
  | "all"
  | "bmw_m"
  | "ioniq_n"
  | "avante_n"
  | "amg"
  | "genesis_kia"
  | "mini"
  | "suv_offroad";

export interface VehicleOption {
  model: string;
  price?: string;
  note?: string;
}

export interface Venue {
  id: string;
  name: string;
  brand: BrandKey;
  kind: VenueKind;
  region: Region;
  address: string;
  hours: string;
  closedDays: string;
  parking: string;
  noReservationPerks: string;
  featuredVehicles: string[];
  highlights: string[];
  winterOpen: boolean;
  indoor: boolean;
  officialUrl: string;
  mapQuery: string;
}

export interface Program {
  id: string;
  venueId: string;
  title: string;
  brand: BrandKey;
  brandLabel: string;
  commonTag: ExperienceTag;
  region: Region;
  priceMin: number;
  priceMax: number;
  priceLabel: string;
  duration: string;
  licenseRequired: boolean;
  reservationRequired: boolean;
  winterAvailable: boolean;
  indoor: boolean;
  seasonNote: string;
  vehiclesOrGear: string[];
  vehiclePricing?: VehicleOption[];
  vehicleTags: Exclude<VehicleFilterKey, "all">[];
  summary: string;
  tips: string;
  bookingUrl: string;
  loginRequiredToCheckSeats: boolean;
  liveStatus?: "available" | "partial" | "sold_out" | "off_season";
  liveStatusLabel?: string;
  imageUrl?: string;
}

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  title: string;
  category: EventCategory;
  brand: BrandKey;
  region: Region;
  venueId: string;
  timeLabel?: string;
  vehicles?: string[];
  description: string;
  url: string;
  isVerifiedNotice?: boolean;
}
