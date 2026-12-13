import { computed } from 'vue'
import { useThemeStore } from '@/stores/theme'
import { readThemeColor } from '@/utils/appearance'

export function useChartAppearance() {
  const themeStore = useThemeStore()
  return computed(() => {
    // Depend on the resolved appearance; its sync watcher updates CSS before this read.
    const dark = themeStore.resolvedMode === 'dark'
    const color = readThemeColor
    const line1 = color('chart-line-1') || (dark ? '#69a6ff' : '#1677ff')
    const line2 = color('chart-line-2') || (dark ? '#36cfc9' : '#13a8a8')
    return {
      dark,
      text: color('chart-text') || (dark ? '#a8b2c1' : '#667085'),
      textPrimary: color('text-primary') || (dark ? '#e6eaf0' : '#1f2328'),
      axis: color('chart-axis') || (dark ? '#475569' : '#d9dee7'),
      grid: color('chart-grid') || (dark ? '#2c3543' : '#eef0f4'),
      surface: color('surface') || (dark ? '#191f28' : '#ffffff'),
      border: color('border') || (dark ? '#2c3543' : '#f0f0f0'),
      line1,
      line2,
      line1Fill: color('chart-line-1-fill') || (dark ? 'rgba(105, 166, 255, 0.18)' : 'rgba(22, 119, 255, 0.14)'),
      line2Fill: color('chart-line-2-fill') || (dark ? 'rgba(54, 207, 201, 0.16)' : 'rgba(19, 168, 168, 0.14)'),
      compare: color('chart-compare') || (dark ? '#64748b' : '#98a2b3'),
      primary: color('link') || line1,
      pointer: color('chart-pointer') || (dark ? 'rgba(168,178,193,0.12)' : 'rgba(22, 119, 255, 0.08)'),
      seriesColors: dark
        ? [line1, line2, '#85a5ff', '#b37feb', '#ffc069', '#64748b']
        : [line1, line2, '#597ef7', '#722ed1', '#fa8c16', '#98a2b3'],
      tooltip: {
        backgroundColor: color('elevated') || (dark ? '#202733' : '#ffffff'),
        borderColor: color('chart-tooltip-border') || (dark ? '#63738a' : '#dfe3ea'),
        textStyle: { color: color('chart-tooltip-text') || (dark ? '#e6eaf0' : '#1f2328') },
      },
    }
  })
}
