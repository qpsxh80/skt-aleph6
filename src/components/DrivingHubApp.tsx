"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type {
  CalendarEvent,
  ExperienceTag,
  Program,
  Venue,
} from "@/types/driving";
import ProgramExplorer from "@/components/ProgramExplorer";
import IntegratedCalendar from "@/components/IntegratedCalendar";
import VenueGuide from "@/components/VenueGuide";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CalendarDays,
  Compass,
  FileJson,
  Flag,
  MapPin,
} from "lucide-react";

const CircuitHero3D = dynamic(() => import("@/components/CircuitHero3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-400">
      3D 서킷 WebGL 뷰어 불러오는 중...
    </div>
  ),
});

interface DrivingHubAppProps {
  venues: Venue[];
  programs: Program[];
  events: CalendarEvent[];
}

export default function DrivingHubApp({
  venues,
  programs,
  events,
}: DrivingHubAppProps) {
  const [activeTab, setActiveTab] = useState("programs");
  const [selectedTag, setSelectedTag] = useState<ExperienceTag | "all">("all");
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8F9FB]">
      {/* Sticky Minimal Light Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-xl bg-slate-950 text-white shadow-xs">
              <Flag className="size-4 text-rose-400" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-heading text-base font-extrabold tracking-tight text-slate-950">
                  PIT-IN
                </span>
                <Badge
                  variant="secondary"
                  className="bg-rose-50 px-1.5 py-0 font-mono text-[10px] font-bold text-rose-600"
                >
                  KOREA
                </Badge>
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                국내 드라이빙 센터 · 현대 모터스튜디오 통합 캘린더
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setGuideOpen(true)}
            >
              <FileJson className="size-3.5 text-rose-600" />
              <span className="hidden sm:inline">데이터 업데이트 방식</span>
              <span className="sm:hidden">JSON 안내</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {/* Three.js WebGL 3D Interactive Circuit Hero */}
        <CircuitHero3D />

        {/* Core Navigation Tabs (shadcn/ui Tabs) */}
        <section id="main-tabs" className="scroll-mt-20">
          <Tabs
            value={activeTab}
            onValueChange={(val) => setActiveTab(String(val))}
            className="space-y-6"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <TabsList className="h-11 w-full rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs sm:w-auto">
                <TabsTrigger
                  value="programs"
                  className={`h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold sm:text-sm ${
                    activeTab === "programs"
                      ? "!bg-slate-950 !text-white hover:!text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <Compass className="size-4" />
                  체험 모아보기
                  <span className="ml-0.5 font-mono text-[11px] opacity-75">
                    {programs.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="calendar"
                  className={`h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold sm:text-sm ${
                    activeTab === "calendar"
                      ? "!bg-slate-950 !text-white hover:!text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <CalendarDays className="size-4" />
                  통합 캘린더
                  <span className="ml-0.5 font-mono text-[11px] opacity-75">
                    {events.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="venues"
                  className={`h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold sm:text-sm ${
                    activeTab === "venues"
                      ? "!bg-slate-950 !text-white hover:!text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <MapPin className="size-4" />
                  장소 · 스팟 가이드
                  <span className="ml-0.5 font-mono text-[11px] opacity-75">
                    {venues.length}
                  </span>
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="programs" className="mt-0">
              <ProgramExplorer
                programs={programs}
                venues={venues}
                selectedTag={selectedTag}
                onChangeTag={setSelectedTag}
              />
            </TabsContent>

            <TabsContent value="calendar" className="mt-0">
              <IntegratedCalendar events={events} />
            </TabsContent>

            <TabsContent value="venues" className="mt-0">
              <VenueGuide venues={venues} />
            </TabsContent>
          </Tabs>
        </section>
      </main>

      {/* Clean Editorial Footer */}
      <footer className="mt-14 border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="font-semibold text-slate-800">
              PIT-IN KOREA · 국내 드라이빙 센터 · 모터스튜디오 통합 캘린더
            </p>
            <p className="mt-0.5">
              각 브랜드 공식 홈페이지 및 공개 안내 기준이며, 최종 예약·잔여석은
              공식 사이트에서 확인해 주세요.
            </p>
          </div>
          <p className="font-mono text-[11px] text-slate-400">
            Built with Next.js · shadcn/ui · Three.js · JSON Data
          </p>
        </div>
      </footer>

      {/* JSON & Vibe-Coding Workflow Info Modal */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-950">
              비개발자도 쉬운 JSON 데이터 업데이트 구조
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-slate-600">
              복잡한 서버나 데이터베이스 없이, 프로젝트 안의 JSON 파일 3개만
              수정하면 웹사이트 내용이 바로 바뀝니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="font-mono font-bold text-slate-900">
                src/data/programs.json
              </p>
              <p className="mt-0.5 text-slate-600">
                체험 프로그램 이름, 가격, 소요시간, 차량, 공식 예약 링크 관리
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="font-mono font-bold text-slate-900">
                src/data/events.json
              </p>
              <p className="mt-0.5 text-slate-600">
                월간 캘린더에 표시되는 티켓 오픈일, 운영일, 정기 휴관일
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="font-mono font-bold text-slate-900">
                src/data/venues.json
              </p>
              <p className="mt-0.5 text-slate-600">
                드라이빙 센터·모터스튜디오 주소, 운영시간, 주차, 무예약 즐길 거리
              </p>
            </div>
            <p className="rounded-xl bg-rose-50 p-3 text-rose-900">
              💡 <strong>추천 운영 흐름:</strong> PC에서 <code>browser-use</code>{" "}
              나 <code>ego-browser</code>로 새 일정/가격을 뽑아 JSON에 붙인 뒤
              GitHub에 올리면 <strong>Vercel이 자동으로 배포</strong>합니다!
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
