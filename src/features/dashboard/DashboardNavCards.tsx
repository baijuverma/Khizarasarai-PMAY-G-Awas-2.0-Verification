import { For, Show, createMemo, type JSX } from "solid-js";
import {
  BadgeCheck,
  CircleCheck,
  CirclePause,
  CircleX,
  Clock,
  FilePenLine,
  Landmark,
  LayoutDashboard,
  PlaneTakeoff,
  Send,
} from "lucide-solid";
import { portalMetrics, portalState, setPortalState, warmSummaryCache } from "@shared/db";

type CardTone = "emerald" | "amber" | "orange" | "purple" | "teal" | "rose" | "indigo" | "sky";

interface ToneStyle {
  bar: string;
  idleCard: string;
  idleTitle: string;
  idleIcon: string;
  idleValue: string;
  idleSub: string;
  activeCard: string;
  activeIcon: string;
  activeSub: string;
  focus: string;
}

const TONE_STYLES: Record<CardTone, ToneStyle> = {
  emerald: {
    bar: "bg-emerald-600",
    idleCard: "border-emerald-300 bg-emerald-50/70 hover:border-emerald-400 hover:bg-emerald-50",
    idleTitle: "text-emerald-950",
    idleIcon: "bg-emerald-200/80 text-emerald-900",
    idleValue: "text-emerald-950",
    idleSub: "text-emerald-800",
    activeCard: "border-emerald-950 bg-emerald-900 text-white shadow-md ring-2 ring-emerald-700/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-emerald-100",
    focus: "focus-visible:outline-emerald-700",
  },
  amber: {
    bar: "bg-amber-500",
    idleCard: "border-amber-300 bg-amber-50/70 hover:border-amber-400 hover:bg-amber-50",
    idleTitle: "text-amber-950",
    idleIcon: "bg-amber-200/80 text-amber-900",
    idleValue: "text-amber-950",
    idleSub: "text-amber-800",
    activeCard: "border-amber-900 bg-amber-700 text-white shadow-md ring-2 ring-amber-600/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-amber-100",
    focus: "focus-visible:outline-amber-700",
  },
  orange: {
    bar: "bg-orange-500",
    idleCard: "border-orange-300 bg-orange-50/70 hover:border-orange-400 hover:bg-orange-50",
    idleTitle: "text-orange-950",
    idleIcon: "bg-orange-200/80 text-orange-900",
    idleValue: "text-orange-950",
    idleSub: "text-orange-800",
    activeCard: "border-orange-900 bg-orange-700 text-white shadow-md ring-2 ring-orange-600/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-orange-100",
    focus: "focus-visible:outline-orange-700",
  },
  purple: {
    bar: "bg-purple-600",
    idleCard: "border-purple-300 bg-purple-50/70 hover:border-purple-400 hover:bg-purple-50",
    idleTitle: "text-purple-950",
    idleIcon: "bg-purple-200/80 text-purple-900",
    idleValue: "text-purple-950",
    idleSub: "text-purple-800",
    activeCard: "border-purple-950 bg-purple-800 text-white shadow-md ring-2 ring-purple-700/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-purple-100",
    focus: "focus-visible:outline-purple-700",
  },
  teal: {
    bar: "bg-teal-600",
    idleCard: "border-teal-300 bg-teal-50/70 hover:border-teal-400 hover:bg-teal-50",
    idleTitle: "text-teal-950",
    idleIcon: "bg-teal-200/80 text-teal-900",
    idleValue: "text-teal-950",
    idleSub: "text-teal-800",
    activeCard: "border-teal-950 bg-teal-800 text-white shadow-md ring-2 ring-teal-700/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-teal-100",
    focus: "focus-visible:outline-teal-700",
  },
  rose: {
    bar: "bg-rose-600",
    idleCard: "border-rose-300 bg-rose-50/70 hover:border-rose-400 hover:bg-rose-50",
    idleTitle: "text-rose-950",
    idleIcon: "bg-rose-200/80 text-rose-900",
    idleValue: "text-rose-950",
    idleSub: "text-rose-800",
    activeCard: "border-rose-900 bg-rose-700 text-white shadow-md ring-2 ring-rose-600/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-rose-100",
    focus: "focus-visible:outline-rose-700",
  },
  indigo: {
    bar: "bg-indigo-600",
    idleCard: "border-indigo-300 bg-indigo-50/70 hover:border-indigo-400 hover:bg-indigo-50",
    idleTitle: "text-indigo-950",
    idleIcon: "bg-indigo-200/80 text-indigo-900",
    idleValue: "text-indigo-950",
    idleSub: "text-indigo-800",
    activeCard: "border-indigo-950 bg-indigo-800 text-white shadow-md ring-2 ring-indigo-700/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-indigo-100",
    focus: "focus-visible:outline-indigo-700",
  },
  sky: {
    bar: "bg-sky-600",
    idleCard: "border-sky-300 bg-sky-50/70 hover:border-sky-400 hover:bg-sky-50",
    idleTitle: "text-sky-950",
    idleIcon: "bg-sky-200/80 text-sky-900",
    idleValue: "text-sky-950",
    idleSub: "text-sky-800",
    activeCard: "border-sky-900 bg-sky-700 text-white shadow-md ring-2 ring-sky-600/30",
    activeIcon: "bg-white/20 text-white",
    activeSub: "text-sky-100",
    focus: "focus-visible:outline-sky-700",
  },
};

interface NavCardDef {
  id: string;
  title: string;
  tone: CardTone;
  icon: () => JSX.Element;
  value: () => number;
  suffix?: () => string;
  sub: () => string;
  isActive: () => boolean;
  onClick: () => void;
}

/** Unified big-card navigation strip replacing both the small tab bar and duplicate dashboard KPI strip. */
export function DashboardNavCards(): JSX.Element {
  const warm = () => (portalState.records.length === 0 ? warmSummaryCache() : null);
  const stats = createMemo(() => warm()?.kpi ?? portalMetrics().kpi);
  const counts = createMemo(() => warm()?.tabCounts ?? portalMetrics().tabCounts);

  const openVerified = (subfilter: "all" | "eligible" | "ineligible" | "migrated") => {
    setPortalState("verifiedSubfilter", subfilter);
    setPortalState("pages", "verified", 1);
    setPortalState("activeTab", "verified");
  };

  const cards: NavCardDef[] = [
    {
      id: "dashboard",
      title: "कुल सर्वे",
      tone: "emerald",
      icon: () => <LayoutDashboard size={14} />,
      value: () => stats().total,
      sub: () => "डैशबोर्ड • प्रगति देखें →",
      isActive: () => portalState.activeTab === "dashboard",
      onClick: () => setPortalState("activeTab", "dashboard"),
    },
    {
      id: "pending",
      title: "लंबित (Pending)",
      tone: "amber",
      icon: () => <Clock size={14} />,
      value: () => counts().pending,
      sub: () => "सत्यापन बाकी →",
      isActive: () => portalState.activeTab === "pending",
      onClick: () => setPortalState("activeTab", "pending"),
    },
    {
      id: "verified",
      title: "सत्यापित सूची",
      tone: "emerald",
      icon: () => <CircleCheck size={14} />,
      value: () => counts().verified,
      sub: () => `कुल सत्यापित: ${stats().verified} (${stats().pct}%)`,
      isActive: () =>
        portalState.activeTab === "verified" &&
        portalState.verifiedSubfilter !== "eligible" &&
        portalState.verifiedSubfilter !== "ineligible" &&
        portalState.verifiedSubfilter !== "migrated",
      onClick: () => openVerified("all"),
    },
    {
      id: "eligible",
      title: "योग्य (Eligible)",
      tone: "teal",
      icon: () => <BadgeCheck size={14} />,
      value: () => stats().nonDrdaEligible,
      sub: () => "DRDA हेतु योग्य →",
      isActive: () =>
        portalState.activeTab === "verified" && portalState.verifiedSubfilter === "eligible",
      onClick: () => openVerified("eligible"),
    },
    {
      id: "ineligible",
      title: "अयोग्य (Ineligible)",
      tone: "rose",
      icon: () => <CircleX size={14} />,
      value: () => stats().ineligible,
      sub: () => "अयोग्य सूची देखें →",
      isActive: () =>
        portalState.activeTab === "verified" && portalState.verifiedSubfilter === "ineligible",
      onClick: () => openVerified("ineligible"),
    },
    {
      id: "noKhata",
      title: "बिना खाता/खेसरा के",
      tone: "sky",
      icon: () => <FilePenLine size={14} />,
      value: () => counts().noKhata ?? 0,
      sub: () => "खाता/खेसरा बाकी →",
      isActive: () => portalState.activeTab === "noKhata",
      onClick: () => {
        setPortalState("noKhataSubfilter", "all");
        setPortalState("pages", "noKhata", 1);
        setPortalState("activeTab", "noKhata");
      },
    },
    {
      id: "migrated",
      title: "अस्थाई पलायन",
      tone: "indigo",
      icon: () => <PlaneTakeoff size={14} />,
      value: () => stats().migrated,
      sub: () => "पलायन सूची देखें →",
      isActive: () =>
        portalState.activeTab === "verified" && portalState.verifiedSubfilter === "migrated",
      onClick: () => openVerified("migrated"),
    },
    {
      id: "hold",
      title: "Hold / रोका गया",
      tone: "orange",
      icon: () => <CirclePause size={14} />,
      value: () => counts().hold,
      sub: () => "रोकी गई सूची →",
      isActive: () => portalState.activeTab === "hold",
      onClick: () => setPortalState("activeTab", "hold"),
    },
    {
      id: "drda",
      title: "Sent to DRDA",
      tone: "purple",
      icon: () => <Send size={14} />,
      value: () => counts().drda,
      sub: () => "DRDA सूची देखें →",
      isActive: () => portalState.activeTab === "drda",
      onClick: () => setPortalState("activeTab", "drda"),
    },
    {
      id: "sanctioned",
      title: "जिला से स्वीकृत",
      tone: "emerald",
      icon: () => <Landmark size={14} />,
      value: () => counts().sanctioned,
      sub: () => "जिला स्वीकृत सूची →",
      isActive: () => portalState.activeTab === "sanctioned",
      onClick: () => setPortalState("activeTab", "sanctioned"),
    },
  ];

  return (
    <nav aria-label="मुख्य सूची टैब" class="grid grid-cols-2 gap-2.5 md:grid-cols-5">
      <For each={cards}>
        {(card) => {
          const s = TONE_STYLES[card.tone];
          const active = () => card.isActive();
          return (
            <button
              type="button"
              aria-current={active() ? "page" : undefined}
              onClick={() => card.onClick()}
              class={`group relative flex min-h-11 min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border-2 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 ${s.focus} ${
                active() ? s.activeCard : `${s.idleCard} shadow-sm`
              }`}
            >
              <Show when={!active()}>
                <span aria-hidden="true" class={`absolute inset-x-0 top-0 h-1 ${s.bar}`} />
              </Show>
              <div class="flex items-start justify-between gap-2">
                <span
                  class={`min-w-0 truncate text-xs font-extrabold leading-snug ${
                    active() ? "text-white" : s.idleTitle
                  }`}
                >
                  {card.title}
                </span>
                <span
                  aria-hidden="true"
                  class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                    active() ? s.activeIcon : s.idleIcon
                  }`}
                >
                  {card.icon()}
                </span>
              </div>
              <div
                class={`tabular-metrics mt-1.5 flex items-baseline gap-1 text-xl font-extrabold tracking-tight sm:text-2xl ${
                  active() ? "text-white" : s.idleValue
                }`}
              >
                <span>{card.value()}</span>
                <Show when={card.suffix}>
                  {(sfx) => (
                    <span
                      class={`text-xs font-bold ${active() ? "text-white/80" : "text-stone-600"}`}
                    >
                      {sfx()()}
                    </span>
                  )}
                </Show>
              </div>
              <div
                class={`mt-1 truncate text-[11px] font-extrabold ${
                  active() ? s.activeSub : s.idleSub
                }`}
              >
                {card.sub()}
              </div>
            </button>
          );
        }}
      </For>
    </nav>
  );
}
