/**
 * Phase 4 — statistiques : enveloppe React minimale d'Apache ECharts (Apache-2.0).
 * Imports « tree-shaken » (cœur + séries/composants utilisés + rendu SVG) ; ce module n'est chargé
 * qu'à la demande via <Chart> (React.lazy) pour garder les chunks de l'admin légers.
 */
import { useEffect, useRef } from "react";
import { BarChart, LineChart } from "echarts/charts";
import { AxisPointerComponent, GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { init, use, type ECharts } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import type { ChartProps } from "./Chart";

use([LineChart, BarChart, GridComponent, TooltipComponent, AxisPointerComponent, MarkLineComponent, SVGRenderer]);

export default function EChart({ option, height = 280, ariaLabel, onAxisClick, className }: ChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts | null>(null);
  const clickRef = useRef(onAxisClick);
  clickRef.current = onAxisClick;

  useEffect(() => {
    if (!el.current) return;
    const c = init(el.current, undefined, { renderer: "svg" });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    // Clic n'importe où dans une zone de tracé → valeur de l'axe X (pas seulement sur un symbole).
    c.getZr().on("click", (e) => {
      const cb = clickRef.current;
      if (!cb) return;
      const px: [number, number] = [e.offsetX, e.offsetY];
      const grids = (c.getOption().grid as unknown[] | undefined)?.length ?? 1;
      for (let g = 0; g < grids; g++) {
        if (!c.containPixel({ gridIndex: g }, px)) continue;
        const v = c.convertFromPixel({ xAxisIndex: g }, px) as number | number[];
        cb(Array.isArray(v) ? v[0] : v);
        return;
      }
    });
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <div
      ref={el}
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{ height, width: "100%", cursor: onAxisClick ? "pointer" : undefined }}
    />
  );
}
