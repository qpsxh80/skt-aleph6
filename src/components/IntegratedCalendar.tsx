"use client";

import { useMemo, useState } from "react";
import type { CalendarEvent, EventCategory } from "@/types/driving";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
} from "lucide-react";

const CATEGORY_META: Record<
  EventCategory,
  { label: string; dot: string; pill: string; ring: string }
> = {
  booking_open: {
    label: "예약 오픈일",
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 border-rose-200",
    ring: "ring-rose-200",
  },
  center_schedule: {
    label: "드라이빙 센터 시즌·운영",
    dot: "bg-blue-500",
    pill: "bg-blue-50 text-blue-700 border-blue-200",
    ring: "ring-blue-200",
  },
  motorstudio: {
    label: "현대 모터스튜디오",
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    ring: "ring-emerald-200",
  },
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

interface IntegratedCalendarProps {
  events: CalendarEvent[];
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export default function IntegratedCalendar({
  events,
}: IntegratedCalendarProps) {
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(11); // 0-indexed: 11 = December 2026
  const [selectedDate, setSelectedDate] = useState("2026-12-09");
  const [activeCategories, setActiveCategories] = useState<EventCategory[]>([
    "booking_open",
    "center_schedule",
    "motorstudio",
  ]);

  const toggleCategory = (cat: EventCategory) => {
    setActiveCategories((prev) =>
      prev.includes(cat)
        ? prev.length > 1
          ? prev.filter((c) => c !== cat)
          : prev
        : [...prev, cat]
    );
  };

  const filteredEvents = useMemo(
    () => events.filter((e) => activeCategories.includes(e.category)),
    [events, activeCategories]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    filteredEvents.forEach((evt) => {
      const list = map.get(evt.date) ?? [];
      list.push(evt);
      map.set(evt.date, list);
    });
    return map;
  }, [filteredEvents]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: { dateStr: string | null; day: number | null; weekday: number }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, day: null, weekday: i });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      cells.push({
        dateStr,
        day: d,
        weekday: (startWeekday + d - 1) % 7,
      });
    }
    return cells;
  }, [year, month]);

  const monthPrefix = `${year}-${pad2(month + 1)}`;
  const monthEvents = useMemo(
    () =>
      filteredEvents
        .filter((e) => e.date.startsWith(monthPrefix))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [filteredEvents, monthPrefix]
  );

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];

  const goPrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5">
      {/* Category Legend & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(CATEGORY_META) as EventCategory[]).map((cat) => {
            const meta = CATEGORY_META[cat];
            const isOn = activeCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isOn
                    ? meta.pill
                    : "border-slate-200 bg-slate-50 text-slate-400 line-through"
                }`}
              >
                <span
                  className={`size-2 rounded-full ${isOn ? meta.dot : "bg-slate-300"}`}
                />
                {meta.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500">
          티켓 <strong className="text-slate-800">오픈일 · 운영일 · 휴관일</strong>을
          한눈에 챙기세요
        </p>
      </div>

      {/* Main Split View: Calendar + Day Agenda */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        {/* Left: Monthly Calendar Grid */}
        <Card className="border-slate-200/90 bg-white md:col-span-7 xl:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="size-5 text-rose-600" />
              <CardTitle className="font-sans text-lg font-bold tracking-tight text-slate-950 tabular-nums">
                {year}년 {month + 1}월
              </CardTitle>
              <Badge variant="secondary" className="text-xs">
                {monthEvents.length}개 일정
              </Badge>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  setYear(2026);
                  setMonth(11);
                  setSelectedDate("2026-12-09");
                }}
              >
                오늘 (12/9)
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={goPrevMonth}
                aria-label="이전 달"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={goNextMonth}
                aria-label="다음 달"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            {/* Weekday headers */}
            <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold">
              {WEEKDAYS.map((w, idx) => (
                <div
                  key={w}
                  className={`py-1.5 ${
                    idx === 0
                      ? "text-rose-500"
                      : idx === 6
                        ? "text-blue-600"
                        : "text-slate-400"
                  }`}
                >
                  {w}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.dateStr || cell.day === null) {
                  return <div key={`empty-${idx}`} className="min-h-[76px]" />;
                }
                const dayEvts = eventsByDate.get(cell.dateStr) ?? [];
                const isSelected = selectedDate === cell.dateStr;
                const isToday = cell.dateStr === "2026-12-09";
                const isMonday = cell.weekday === 1;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr!)}
                    className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[88px] sm:p-2 ${
                      isSelected
                        ? "border-slate-900 bg-slate-900/[0.03] ring-2 ring-slate-900/15"
                        : "border-slate-100 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`inline-flex size-6 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                          isToday
                            ? "bg-rose-600 text-white"
                            : cell.weekday === 0
                              ? "text-rose-600"
                              : cell.weekday === 6
                                ? "text-blue-600"
                                : "text-slate-700"
                        }`}
                      >
                        {cell.day}
                      </span>
                      {isMonday && (
                        <span className="hidden text-[9px] text-slate-400 sm:inline">
                          BMW휴무
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex w-full flex-col gap-1">
                      {dayEvts.slice(0, 2).map((evt) => (
                        <div
                          key={evt.id}
                          className={`truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_META[evt.category].pill}`}
                        >
                          {evt.title}
                        </div>
                      ))}
                      {dayEvts.length > 2 && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          +{dayEvts.length - 2}건 더보기
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Right: Selected Day Details + Monthly Timeline */}
        <div className="space-y-4 md:col-span-5 xl:col-span-4">
          <Card className="border-slate-200/90 bg-white">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="font-sans text-base font-bold tracking-tight text-slate-950 tabular-nums">
                  {selectedDate} 일정
                </CardTitle>
                <Badge variant="secondary" className="text-xs">
                  {selectedDayEvents.length}건
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  선택한 날짜에 등록된 특별 일정이 없습니다.
                  <br />
                  아래 이번 달 주요 일정을 눌러 확인해 보세요!
                </div>
              ) : (
                selectedDayEvents.map((evt) => {
                  const meta = CATEGORY_META[evt.category];
                  return (
                    <div
                      key={evt.id}
                      className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.pill}`}
                        >
                          <span className={`size-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                        {evt.isVerifiedNotice ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="size-3" />
                            공식 안내 기준
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            정기/예시 일정
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm font-bold text-slate-900">
                        {evt.title}
                      </h4>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {evt.region}
                        </span>
                        {evt.timeLabel && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {evt.timeLabel}
                          </span>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">
                        {evt.description}
                      </p>

                      {evt.vehicles && evt.vehicles.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <Car className="mr-0.5 size-3 text-slate-400" />
                          {evt.vehicles.map((v) => (
                            <span
                              key={v}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                            >
                              {v}
                            </span>
                          ))}
                        </div>
                      )}

                      <a
                        href={evt.url}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "mt-1 w-full bg-white text-xs",
                        })}
                      >
                        관련 공식 페이지 · 지도 보기
                        <ExternalLink className="ml-1.5 size-3" />
                      </a>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Compact Monthly List */}
          <Card className="border-slate-200/90 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-slate-900">
                {year}년 {month + 1}월 전체 일정 한눈에 보기
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {monthEvents.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  이 달에는 아직 등록된 일정이 없습니다.
                </p>
              ) : (
                monthEvents.map((evt) => {
                  const meta = CATEGORY_META[evt.category];
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => setSelectedDate(evt.date)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        selectedDate === evt.date
                          ? "border-slate-900 bg-slate-50"
                          : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/70"
                      }`}
                    >
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${meta.dot}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            {evt.date.slice(5)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {evt.region}
                          </span>
                        </div>
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {evt.title}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
