/**
 * Phase 4 — statistiques : point d'entrée léger des graphiques. ECharts est chargé à la demande
 * (React.lazy) ; ce module n'importe que des types.
 *
 * Accessibilité : chaque graphique porte un résumé (aria-label, role="img") et les pages
 * proposent les mêmes données sous forme de tableau.
 */
import { lazy, Suspense } from "react";
import type { EChartsCoreOption } from "echarts/core";

export type ChartOption = EChartsCoreOption;

export interface ChartProps {
  option: ChartOption;
  /** Résumé textuel lu par les lecteurs d'écran. */
  ariaLabel: string;
  height?: number;
  className?: string;
  /** Clic dans la zone de tracé : valeur de l'axe X sous le pointeur. */
  onAxisClick?: (x: number) => void;
}

const EChart = lazy(() => import("./EChart"));

export function Chart(props: ChartProps) {
  const height = props.height ?? 280;
  return (
    <Suspense fallback={<div className="w-full animate-pulse rounded-lg bg-ink-50" style={{ height }} aria-hidden />}>
      <EChart {...props} />
    </Suspense>
  );
}
