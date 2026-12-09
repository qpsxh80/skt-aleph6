"use client";

import { useMemo, useState } from "react";
import type { Region, Venue, VenueKind } from "@/types/driving";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CarFront,
  Clock,
  ExternalLink,
  Gift,
  MapPin,
  ParkingCircle,
  Snowflake,
} from "lucide-react";

const KIND_LABELS: Record<VenueKind | "all", string> = {
  all: "전체 스팟 (5)",
  driving_center: "드라이빙 센터 (4)",
  motorstudio: "현대 모터스튜디오 (1)",
};

interface VenueGuideProps {
  venues: Venue[];
}

export default function VenueGuide({ venues }: VenueGuideProps) {
  const [kind, setKind] = useState<VenueKind | "all">("all");
  const [region, setRegion] = useState<Region | "전체">("전체");

  const filtered = useMemo(() => {
    return venues.filter((v) => {
      if (kind !== "all" && v.kind !== kind) return false;
      if (region !== "전체" && v.region !== region) return false;
      return true;
    });
  }, [venues, kind, region]);

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:px-5">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(KIND_LABELS) as (VenueKind | "all")[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                kind === k
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          {(["전체", "서울", "경기", "인천", "충남", "강원"] as (Region | "전체")[]).map(
            (r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  region === r
                    ? "bg-rose-600 text-white"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {r}
              </button>
            )
          )}
        </div>
      </div>

      {/* Venue Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((venue) => (
          <Card
            key={venue.id}
            className="flex flex-col justify-between border-slate-200/90 bg-white"
          >
            <CardHeader className="space-y-2 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant="secondary"
                    className={
                      venue.kind === "driving_center"
                        ? "bg-blue-50 text-blue-700"
                        : "bg-emerald-50 text-emerald-700"
                    }
                  >
                    {venue.kind === "driving_center"
                      ? "드라이빙 센터"
                      : "모터스튜디오"}
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    {venue.region}
                  </Badge>
                </div>

                {venue.winterOpen ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700">
                    <Snowflake className="size-3" />
                    {venue.indoor ? "실내 · 사계절" : "겨울 운영"}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700">
                    동계 휴장 (4~11월)
                  </span>
                )}
              </div>

              <CardTitle className="text-base font-bold text-slate-950">
                {venue.name}
              </CardTitle>
            </CardHeader>

            <CardContent className="flex-1 space-y-3 text-xs">
              <div className="space-y-1.5 text-slate-600">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                  <span>{venue.address}</span>
                </p>
                <p className="flex items-start gap-2">
                  <Clock className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                  <span>
                    {venue.hours} <span className="text-slate-400">|</span> 휴무:{" "}
                    {venue.closedDays}
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <ParkingCircle className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                  <span>{venue.parking}</span>
                </p>
              </div>

              {/* Featured Vehicle Lineup */}
              {venue.featuredVehicles && venue.featuredVehicles.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                  <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                    <CarFront className="size-3.5 text-rose-500" />
                    대표 체험 차종
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {venue.featuredVehicles.map((car) => (
                      <span
                        key={car}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                      >
                        {car}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* No-reservation perk box */}
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-3">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
                  <Gift className="size-3.5" />
                  예약 없이 가볍게 즐기기
                </p>
                <p className="mt-1 leading-relaxed text-emerald-900/85">
                  {venue.noReservationPerks}
                </p>
              </div>

              <ul className="space-y-1 pt-0.5 text-slate-600">
                {venue.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-1.5">
                    <CarFront className="mt-0.5 size-3 shrink-0 text-rose-500" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </CardContent>

            <CardFooter className="flex gap-2 border-t border-slate-100 pt-3">
              <a
                href={`https://map.naver.com/p/search/${encodeURIComponent(venue.mapQuery)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "flex-1 text-xs",
                })}
              >
                네이버 지도
                <ExternalLink className="ml-1 size-3" />
              </a>
              <a
                href={venue.officialUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({
                  size: "sm",
                  className:
                    "flex-1 bg-slate-900 text-xs text-white hover:bg-rose-600",
                })}
              >
                공식 페이지
                <ExternalLink className="ml-1 size-3" />
              </a>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
