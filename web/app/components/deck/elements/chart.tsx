/**
 * Graphique (bar, line, area, pie, stacked-bar) alimenté par labels/séries, rendu par ECharts chargé à la demande.
 * Une table de données masquée visuellement accompagne le graphique pour les lecteurs d'écran.
 */
import { BarChart3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DeckTheme } from "@shared/deck";
import { useDeckContext } from "../context";
import type { El } from "./basic";

type ECharts = typeof import("./echarts-setup")["echarts"];
let loader: Promise<ECharts> | null = null;
const loadEcharts = () => (loader ??= import("./echarts-setup").then((m) => m.echarts));

function palette(theme: DeckTheme): string[] {
  return [theme.accent, theme.primary, "#d6a23f", "#4b6a88", "#34cd9f", "#b5832a", "#9fb4c9", "#0b5c49"];
}

function buildOption(el: El<"chart">, theme: DeckTheme) {
  const unit = el.unit ? ` ${el.unit}` : "";
  const text = { color: theme.text, fontFamily: "Inter Variable, sans-serif" };
  const base = {
    color: palette(theme),
    animationDuration: 600,
    textStyle: { ...text, fontSize: 22 },
    title: el.title ? { text: el.title, left: "center", top: 0, textStyle: { ...text, fontSize: 30, fontWeight: 600 } } : undefined,
    tooltip: { trigger: el.chartType === "pie" ? "item" : "axis", textStyle: { fontSize: 18 }, valueFormatter: (v: unknown) => `${v}${unit}` },
    legend: el.series.length > 1 || el.chartType === "pie" ? { bottom: 0, textStyle: { ...text, fontSize: 20 }, itemWidth: 22, itemHeight: 14 } : undefined,
  };
  if (el.chartType === "pie") {
    const s = el.series[0]!;
    return {
      ...base,
      series: [
        {
          type: "pie",
          radius: ["38%", "68%"],
          center: ["50%", el.title ? "52%" : "46%"],
          label: { fontSize: 22, color: theme.text, formatter: `{b} : {c}${unit}` },
          data: el.labels.map((name, i) => ({ name, value: s.values[i] ?? 0 })),
        },
      ],
    };
  }
  const stacked = el.chartType === "stacked-bar";
  const isLine = el.chartType === "line" || el.chartType === "area";
  return {
    ...base,
    grid: { left: 24, right: 24, top: el.title ? 80 : 30, bottom: base.legend ? 70 : 24, containLabel: true },
    xAxis: { type: "category", data: el.labels, axisLabel: { fontSize: 22, color: theme.text }, axisLine: { lineStyle: { color: `${theme.text}55` } } },
    yAxis: {
      type: "value",
      axisLabel: { fontSize: 20, color: `${theme.text}aa`, formatter: `{value}${unit}` },
      splitLine: { lineStyle: { color: `${theme.text}1a` } },
    },
    series: el.series.map((s) => ({
      name: s.name,
      type: isLine ? "line" : "bar",
      data: s.values,
      stack: stacked ? "total" : undefined,
      smooth: isLine,
      symbolSize: 10,
      lineStyle: isLine ? { width: 4 } : undefined,
      areaStyle: el.chartType === "area" ? { opacity: 0.18 } : undefined,
      barMaxWidth: 90,
      itemStyle: isLine ? undefined : { borderRadius: stacked ? 0 : [8, 8, 0, 0] },
      label: !isLine && !stacked && el.series.length === 1 ? { show: true, position: "top", fontSize: 22, color: theme.text, formatter: `{c}${unit}` } : undefined,
    })),
  };
}

export function ChartElement({ el }: { el: El<"chart"> }) {
  const { mode, theme } = useDeckContext();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (mode === "thumb") return;
    const node = ref.current;
    if (!node) return;
    let disposed = false;
    let chart: ReturnType<ECharts["init"]> | null = null;
    loadEcharts()
      .then((echarts) => {
        if (disposed) return;
        chart = echarts.init(node, undefined, { renderer: "svg", width: el.w, height: el.h });
        chart.setOption(buildOption(el, theme) as never);
      })
      .catch(() => !disposed && setFailed(true));
    return () => {
      disposed = true;
      chart?.dispose();
    };
  }, [el, theme, mode]);

  const unit = el.unit ? ` ${el.unit}` : "";
  return (
    <figure className="relative m-0 size-full">
      {mode === "thumb" || failed ? (
        <div className="flex size-full flex-col items-center justify-center rounded-[12px] bg-ink-50 text-ink-400" style={{ gap: 12 }}>
          <BarChart3 style={{ width: 120, height: 120 }} aria-hidden />
          {el.title && <span style={{ fontSize: 30 }}>{el.title}</span>}
        </div>
      ) : (
        <div ref={ref} className="size-full" aria-hidden />
      )}
      <figcaption className="sr-only">
        {el.title ?? "Graphique"}
        <table>
          <thead>
            <tr>
              <th scope="col">Catégorie</th>
              {el.series.map((s) => (
                <th key={s.name} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {el.labels.map((l, i) => (
              <tr key={l + i}>
                <th scope="row">{l}</th>
                {el.series.map((s) => (
                  <td key={s.name}>
                    {s.values[i] ?? ""}
                    {unit}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
