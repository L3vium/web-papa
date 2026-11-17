/**
 * Phase 4 — statistiques : thème et options ECharts (fonctions pures, sans React ni Firebase).
 */
import { formatTimecode, type MergedVideoStats } from "@shared/analytics";
import { WATCH_BUCKET_SEC } from "@shared/models";
import { fmtDay } from "../analytics";
import type { ChartOption } from "./Chart";

/** Couleurs alignées sur les jetons Tailwind (web/app/app.css). */
export const CHART_COLORS = {
  ink900: "#0d1e31",
  ink700: "#263f58",
  ink500: "#4b6a88",
  ink400: "#6f8ba6",
  ink200: "#c9d6e3",
  ink100: "#e6edf4",
  ink50: "#f4f7fa",
  brand600: "#07916d",
  brand500: "#12b386",
  brand100: "#d1faea",
  gold50: "#fbf5e6",
  gold300: "#f1d38f",
  gold500: "#d6a23f",
  gold600: "#b5832a",
} as const;

const C = CHART_COLORS;

/** Réglages communs : typographie, axes discrets, infobulle sobre. */
export const baseOption = {
  textStyle: { fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif", color: C.ink500 },
  animationDuration: 300,
  tooltip: {
    trigger: "axis",
    backgroundColor: "#ffffff",
    borderColor: C.ink100,
    borderWidth: 1,
    textStyle: { color: C.ink900, fontSize: 12 },
    extraCssText: "box-shadow: 0 4px 12px rgb(13 30 49 / 0.08); border-radius: 8px;",
  },
} as const;

export const axisStyle = {
  axisLine: { lineStyle: { color: C.ink200 } },
  axisTick: { show: false },
  axisLabel: { color: C.ink500, fontSize: 11 },
  splitLine: { lineStyle: { color: C.ink100 } },
} as const;


/** Courbe quotidienne mono-série (une seule échelle, pas de double axe). */
export function lineOption(data: [string, number][], color: string, unit: string): ChartOption {
  const fmt = (v: number) => (unit === "€" ? `${v.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €` : v.toLocaleString("fr-FR"));
  return {
    ...baseOption,
    tooltip: {
      ...baseOption.tooltip,
      valueFormatter: (v: unknown) => fmt(Number(v)),
    },
    grid: { left: 8, right: 12, top: 12, bottom: 4, containLabel: true },
    xAxis: {
      type: "category",
      data: data.map(([d]) => fmtDay(d)),
      boundaryGap: false,
      ...axisStyle,
      splitLine: { show: false },
      axisLabel: { ...axisStyle.axisLabel, hideOverlap: true },
    },
    yAxis: { type: "value", min: 0, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: (v: number) => fmt(v) } },
    series: [
      {
        type: "line",
        data: data.map(([, v]) => v),
        showSymbol: false,
        symbolSize: 8,
        lineStyle: { width: 2, color },
        itemStyle: { color },
        areaStyle: { color, opacity: 0.08 },
        smooth: false,
      },
    ],
  };
}

/** Interpolation linéaire entre deux couleurs hexadécimales (rampe séquentielle or). */
function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Deux grilles superposées partageant l'axe du temps (petits multiples, pas de double axe Y) :
 * courbe d'attention en haut, bandes de revisionnage en bas.
 */
export function attentionOption(m: MergedVideoStats, curve: number[], windows: { slide: number; start: number }[]): ChartOption {
  const labels = curve.map((_, i) => formatTimecode(i * WATCH_BUCKET_SEC));
  const maxRw = Math.max(1, ...m.rewatches);
  const slideAt = (i: number) => {
    const t = i * WATCH_BUCKET_SEC;
    let s: number | null = null;
    for (const w of windows) if (w.start <= t) s = w.slide;
    return s;
  };
  const xAxisBase = { type: "category", data: labels, boundaryGap: true, axisTick: { show: false }, axisLine: { lineStyle: { color: C.ink200 } } };
  return {
    ...baseOption,
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      ...baseOption.tooltip,
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as { dataIndex: number }[];
        const i = list[0]?.dataIndex ?? 0;
        const s = slideAt(i);
        return [
          `<strong>${labels[i]}</strong>`,
          `Spectateurs présents : ${curve[i].toLocaleString("fr-FR")} %`,
          `Revisionnages : ${m.rewatches[i].toLocaleString("fr-FR")}`,
          s !== null ? `Slide ${s + 1}` : "",
          `<span style="color:${C.ink500}">Clic : ouvrir la leçon ici</span>`,
        ]
          .filter(Boolean)
          .join("<br/>");
      },
    },
    grid: [
      { left: 48, right: 16, top: 28, height: "58%" },
      { left: 48, right: 16, bottom: 28, height: "16%" },
    ],
    xAxis: [
      { ...xAxisBase, gridIndex: 0, axisLabel: { show: false } },
      { ...xAxisBase, gridIndex: 1, axisLabel: { color: C.ink500, fontSize: 11, hideOverlap: true } },
    ],
    yAxis: [
      {
        type: "value",
        gridIndex: 0,
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: { color: C.ink500, fontSize: 11, formatter: "{value} %" },
        splitLine: { lineStyle: { color: C.ink100 } },
      },
      { type: "value", gridIndex: 1, min: 0, max: maxRw, axisLabel: { show: false }, splitLine: { show: false }, name: "Revus", nameLocation: "middle", nameGap: 12, nameTextStyle: { color: C.ink500, fontSize: 11 } },
    ],
    series: [
      {
        name: "Spectateurs présents",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: curve,
        showSymbol: false,
        symbolSize: 8,
        lineStyle: { width: 2, color: C.brand600 },
        itemStyle: { color: C.brand600 },
        areaStyle: { color: C.brand600, opacity: 0.08 },
        markLine: windows.length
          ? {
              silent: true,
              symbol: "none",
              animation: false,
              lineStyle: { color: C.ink400, type: "dashed", width: 1 },
              label: { position: "end", color: C.ink700, fontSize: 10, formatter: "{b}" },
              data: windows
                .filter((w) => w.start > 0)
                .map((w) => ({ name: `Slide ${w.slide + 1}`, xAxis: labels[Math.min(labels.length - 1, Math.floor(w.start / WATCH_BUCKET_SEC))] })),
            }
          : undefined,
      },
      {
        name: "Revisionnages",
        type: "bar",
        xAxisIndex: 1,
        yAxisIndex: 1,
        barCategoryGap: "8%",
        // Bande de chaleur : hauteur pleine, couleur or d'autant plus soutenue que la tranche est revue.
        data: m.rewatches.map((v) => ({
          value: maxRw,
          raw: v,
          itemStyle: { color: v > 0 ? mix(C.gold50, C.gold600, v / maxRw) : C.ink50, borderRadius: 1 },
        })),
      },
    ],
  };
}
