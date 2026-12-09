"use client";

import { useMemo, useState } from "react";
import type {
  BrandKey,
  ExperienceTag,
  Program,
  Region,
  VehicleFilterKey,
  Venue,
} from "@/types/driving";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Car,
  Clock,
  ExternalLink,
  Info,
  Lock,
  MapPin,
  Search,
  Snowflake,
  Sparkles,
  Unlock,
} from "lucide-react";

const TAG_META: Record<
  ExperienceTag | "all",
  { label: string; emoji: string; pillClass: string }
> = {
  all: {
    label: "전체 보기",
    emoji: "🏁",
    pillClass: "bg-slate-900 text-white border-slate-900",
  },
  taxi: {
    label: "프로 옆자리 (택시)",
    emoji: "🚕",
    pillClass: "bg-rose-600 text-white border-rose-600",
  },
  drift: {
    label: "드리프트",
    emoji: "💨",
    pillClass: "bg-blue-600 text-white border-blue-600",
  },
  track: {
    label: "서킷 입문 · 트랙",
    emoji: "🏎️",
    pillClass: "bg-slate-800 text-white border-slate-800",
  },
  free: {
    label: "예약 없이 · 무료",
    emoji: "🎁",
    pillClass: "bg-emerald-600 text-white border-emerald-600",
  },
};

const BRAND_STYLE: Record<BrandKey, { dot: string; badge: string }> = {
  bmw: {
    dot: "bg-blue-600",
    badge: "border-blue-200 bg-blue-50 text-blue-700",
  },
  amg: {
    dot: "bg-rose-600",
    badge: "border-rose-200 bg-rose-50 text-rose-700",
  },
  hyundai: {
    dot: "bg-sky-600",
    badge: "border-sky-200 bg-sky-50 text-sky-700",
  },
  motorstudio: {
    dot: "bg-emerald-600",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
};

const REGIONS: (Region | "전체")[] = [
  "전체",
  "서울",
  "경기",
  "인천",
  "충남",
  "강원",
];

const VEHICLE_FILTERS: { key: VehicleFilterKey; label: string }[] = [
  { key: "all", label: "전체 차종" },
  { key: "bmw_m", label: "BMW M (M2~M5)" },
  { key: "ioniq_n", label: "아이오닉 5 N · 6 N" },
  { key: "avante_n", label: "아반떼 N" },
  { key: "amg", label: "AMG GT · SL" },
  { key: "genesis_kia", label: "제네시스 · EV6 GT" },
  { key: "mini", label: "MINI · JCW" },
  { key: "suv_offroad", label: "SUV · 오프로드" },
];

type BudgetFilter = "all" | "under50" | "50to300" | "over300";

interface ProgramExplorerProps {
  programs: Program[];
  venues: Venue[];
  selectedTag: ExperienceTag | "all";
  onChangeTag: (tag: ExperienceTag | "all") => void;
}

export default function ProgramExplorer({
  programs,
  venues,
  selectedTag,
  onChangeTag,
}: ProgramExplorerProps) {
  const [selectedRegion, setSelectedRegion] = useState<Region | "전체">("전체");
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleFilterKey>("all");
  const [budget, setBudget] = useState<BudgetFilter>("all");
  const [query, setQuery] = useState("");
  const [activeProgram, setActiveProgram] = useState<Program | null>(null);

  const venueMap = useMemo(() => {
    const map = new Map<string, Venue>();
    venues.forEach((v) => map.set(v.id, v));
    return map;
  }, [venues]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return programs.filter((p) => {
      if (selectedTag !== "all" && p.commonTag !== selectedTag) return false;
      if (selectedRegion !== "전체" && p.region !== selectedRegion) return false;
      if (
        selectedVehicle !== "all" &&
        !p.vehicleTags.includes(selectedVehicle)
      )
        return false;
      if (budget === "under50" && p.priceMin > 50000) return false;
      if (budget === "50to300" && (p.priceMin < 50000 || p.priceMin > 300000))
        return false;
      if (budget === "over300" && p.priceMin < 300000) return false;
      if (q) {
        const hay = [
          p.title,
          p.brandLabel,
          p.region,
          p.summary,
          ...p.vehiclesOrGear,
          ...(p.vehiclePricing?.map((v) => `${v.model} ${v.price ?? ""}`) ?? []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [programs, selectedTag, selectedRegion, selectedVehicle, budget, query]);

  const activeVenue = activeProgram ? venueMap.get(activeProgram.venueId) : null;

  return (
    <div className="space-y-6">
      {/* Brand Translation Banner + Filter Panel */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                브랜드 이름 번역 필터
              </h2>
              <p className="text-xs text-slate-500">
                회사마다 다른 프로그램 이름을 실제 경험 기준으로 묶어서 비교하세요.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="예: M 택시, 아이오닉, AMG, 무료 시승..."
                className="h-9 bg-slate-50 pl-9 text-sm"
              />
            </div>
          </div>

          {/* Unified Tag Pills */}
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TAG_META) as (ExperienceTag | "all")[]).map((key) => {
              const meta = TAG_META[key];
              const active = selectedTag === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeTag(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? `${meta.pillClass} shadow-xs`
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span>{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <Separator className="bg-slate-100" />

          {/* Vehicle Model Quick Filter Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Car className="size-3.5 text-rose-500" />
              차종
            </span>
            {VEHICLE_FILTERS.map((vf) => (
              <button
                key={vf.key}
                type="button"
                onClick={() => setSelectedVehicle(vf.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  selectedVehicle === vf.key
                    ? "border-rose-600 bg-rose-600 text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {vf.label}
              </button>
            ))}
          </div>

          <Separator className="bg-slate-100" />

          {/* Secondary Filters: Region + Budget */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-400">
                지역
              </span>
              {REGIONS.map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setSelectedRegion(reg)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    selectedRegion === reg
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    ["all", "전체 예산"],
                    ["under50", "~5만 원"],
                    ["50to300", "5~30만"],
                    ["over300", "30만+"],
                  ] as [BudgetFilter, string][]
                ).map(([bKey, label]) => (
                  <button
                    key={bKey}
                    type="button"
                    onClick={() => setBudget(bKey)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      budget === bKey
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between px-1">
        <p className="text-sm text-slate-600">
          총 <strong className="font-bold text-slate-950">{filtered.length}</strong>
          개의 드라이빙 · 모터스튜디오 프로그램
        </p>
        {(selectedTag !== "all" ||
          selectedRegion !== "전체" ||
          selectedVehicle !== "all" ||
          budget !== "all" ||
          query) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChangeTag("all");
              setSelectedRegion("전체");
              setSelectedVehicle("all");
              setBudget("all");
              setQuery("");
            }}
            className="text-xs text-slate-500"
          >
            필터 초기화
          </Button>
        )}
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <p className="text-sm font-semibold text-slate-700">
            조건에 맞는 프로그램이 아직 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            필터를 조금 넓히거나 다른 지역을 선택해 보세요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((program) => {
            const bStyle = BRAND_STYLE[program.brand];
            const tagMeta = TAG_META[program.commonTag];
            return (
              <Card
                key={program.id}
                className="group flex flex-col justify-between border-slate-200/90 bg-white transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              >
                <CardHeader className="space-y-2.5 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${bStyle.badge}`}
                    >
                      <span className={`size-1.5 rounded-full ${bStyle.dot}`} />
                      {program.brandLabel}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="secondary"
                        className="bg-slate-100 text-[11px] font-medium text-slate-600"
                      >
                        {tagMeta.emoji} {tagMeta.label}
                      </Badge>
                    </div>
                  </div>

                  <CardTitle className="text-base leading-snug font-bold text-slate-950 transition group-hover:text-rose-600">
                    {program.title}
                  </CardTitle>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-slate-400" />
                      {program.region}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5 text-slate-400" />
                      {program.duration}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {program.winterAvailable ? (
                        <>
                          <Snowflake className="size-3.5 text-sky-500" />
                          <span className="text-sky-700">겨울 가능</span>
                        </>
                      ) : (
                        <span className="text-amber-700">4~11월 시즌제</span>
                      )}
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="flex-1 space-y-3 pb-4">
                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {program.summary}
                  </p>

                  {program.liveStatus && program.liveStatusLabel && (
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        program.liveStatus === "available"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : program.liveStatus === "partial"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : program.liveStatus === "sold_out"
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          program.liveStatus === "available"
                            ? "bg-emerald-500"
                            : program.liveStatus === "partial"
                              ? "bg-amber-500"
                              : program.liveStatus === "sold_out"
                                ? "bg-rose-500"
                                : "bg-slate-400"
                        }`}
                      />
                      {program.liveStatusLabel}
                    </div>
                  )}

                  {/* Price & Key Condition Strip */}
                  <div className="flex items-baseline justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                    <div>
                      <span className="block text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                        이용 요금
                      </span>
                      <span className="text-sm font-bold text-slate-950 tabular-nums">
                        {program.priceLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          program.licenseRequired
                            ? "border-slate-200 text-slate-600"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {program.licenseRequired ? "면허 필요" : "면허 불필요"}
                      </Badge>
                      {!program.reservationRequired && (
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700"
                        >
                          예약 불필요
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Prominent Vehicle Lineup Box */}
                  <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                    <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold tracking-wide text-slate-500">
                      <Car className="size-3 text-slate-400" />
                      체험 가능 차종
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {program.vehiclesOrGear.map((item) => (
                        <span
                          key={item}
                          className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() => setActiveProgram(program)}
                  >
                    <Info className="mr-1 size-3.5" />
                    상세 · 꿀팁 보기
                  </Button>
                  <a
                    href={program.bookingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonVariants({
                      size: "sm",
                      className:
                        "flex-1 bg-slate-900 text-xs text-white hover:bg-rose-600",
                    })}
                  >
                    공식 사이트
                    <ExternalLink className="ml-1 size-3.5" />
                  </a>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Program Detail Modal (shadcn Dialog) */}
      <Dialog
        open={Boolean(activeProgram)}
        onOpenChange={(open) => {
          if (!open) setActiveProgram(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto bg-white sm:max-w-lg">
          {activeProgram && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${BRAND_STYLE[activeProgram.brand].badge}`}
                  >
                    {activeProgram.brandLabel}
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    {TAG_META[activeProgram.commonTag].emoji}{" "}
                    {TAG_META[activeProgram.commonTag].label}
                  </Badge>
                </div>
                <DialogTitle className="pt-1 text-lg font-bold text-slate-950">
                  {activeProgram.title}
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed text-slate-600">
                  {activeProgram.summary}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-1 text-xs">
                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400">
                      가격
                    </span>
                    <p className="mt-0.5 text-sm font-bold text-slate-950 tabular-nums">
                      {activeProgram.priceLabel}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400">
                      소요 시간
                    </span>
                    <p className="mt-0.5 font-semibold text-slate-800">
                      {activeProgram.duration}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400">
                      운영 시기
                    </span>
                    <p className="mt-0.5 font-medium text-slate-700">
                      {activeProgram.seasonNote}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400">
                      실시간 잔여석 확인
                    </span>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-slate-700">
                      {activeProgram.loginRequiredToCheckSeats ? (
                        <>
                          <Lock className="size-3 text-amber-600" />
                          공식 로그인 필요
                        </>
                      ) : (
                        <>
                          <Unlock className="size-3 text-emerald-600" />
                          비로그인 확인 가능
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                    <Car className="size-3.5 text-rose-500" />
                    체험 차종 및 차종별 가격
                  </h4>
                  {activeProgram.vehiclePricing &&
                  activeProgram.vehiclePricing.length > 0 ? (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-white">
                      {activeProgram.vehiclePricing.map((vp) => (
                        <div
                          key={vp.model}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {vp.model}
                            </p>
                            {vp.note && (
                              <p className="text-[11px] text-slate-500">
                                {vp.note}
                              </p>
                            )}
                          </div>
                          {vp.price && (
                            <span className="shrink-0 font-bold text-slate-950 tabular-nums">
                              {vp.price}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeProgram.vehiclesOrGear.map((v) => (
                        <Badge key={v} variant="outline" className="bg-white">
                          {v}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 p-3.5">
                  <h4 className="mb-1 flex items-center gap-1.5 font-semibold text-rose-800">
                    <Sparkles className="size-3.5" />
                    이용 꿀팁
                  </h4>
                  <p className="leading-relaxed text-rose-900/90">
                    {activeProgram.tips}
                  </p>
                </div>

                {activeVenue && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <h4 className="font-semibold text-slate-900">
                      📍 {activeVenue.name}
                    </h4>
                    <p className="mt-1 text-slate-600">{activeVenue.address}</p>
                    <p className="mt-0.5 text-slate-500">
                      운영: {activeVenue.hours} · 휴무: {activeVenue.closedDays}
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveProgram(null)}
                >
                  닫기
                </Button>
                <a
                  href={activeProgram.bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({
                    size: "sm",
                    className: "bg-slate-900 text-white hover:bg-rose-600",
                  })}
                >
                  공식 예약 · 안내 바로가기
                  <ExternalLink className="ml-1.5 size-3.5" />
                </a>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
