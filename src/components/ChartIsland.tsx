import React, { useMemo, useState } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
  Brush,
  ReferenceLine
} from 'recharts'
import { format } from 'date-fns'
import { I18nCtx } from './i18n/LanguageProvider'
import { getSpO2Color, getSleepStageColor, formatTime, filterSpO2DuringSleep, filterDataByTimeRange } from '../lib/utils'

interface SpO2Reading {
  timestamp: Date
  value: number
  source?: string
}

interface SleepStage {
  startTime: Date
  endTime: Date
  stage: 'inBed' | 'asleep' | 'asleepCore' | 'asleepDeep' | 'asleepREM'
}

interface ChartData {
  timestamp: number
  time: string
  spo2: number
  sleepStage?: string
}

interface ChartIslandProps {
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
  showSleepStages?: boolean
  onShowSleepStagesChange?: (show: boolean) => void
  onDataSelect?: (data: any) => void
  // Filter controls
  selectedTimeRange: number | null
  onTimeRangeChange: (days: number | null) => void
  showOnlySleepSpO2: boolean
  onSleepFilterChange: (enabled: boolean) => void
}

// Time range options (labels via i18n)
const TIME_RANGES = [
  { key: 'd7', days: 7 },
  { key: 'd14', days: 14 },
  { key: 'd30', days: 30 },
  { key: 'd90', days: 90 },
  { key: 'd365', days: 365 },
  { key: 'all', days: null }
] as const

// map stage key to i18n legend key
function sleepStageLabel(t: (k:string)=>string, key: SleepStage['stage']): string {
  switch (key) {
    case 'asleepCore': return t('chart.legend.core')
    case 'asleepDeep': return t('chart.legend.deep')
    case 'asleepREM': return t('chart.legend.rem')
    case 'asleep': return t('chart.legend.core') // fallback
    case 'inBed': return t('chart.legend.inBed')
    default: return String(key)
  }
}

export default function ChartIsland({
  spo2Readings,
  sleepStages,
  showSleepStages = true,
  onShowSleepStagesChange,
  onDataSelect,
  selectedTimeRange,
  onTimeRangeChange,
  showOnlySleepSpO2,
  onSleepFilterChange
}: ChartIslandProps) {
  const { t, locale, lang } = React.useContext(I18nCtx)

  // Get current sleep stage for a timestamp (optimized)
  const getCurrentSleepStage = useMemo(() => {
    // Create a sorted array of sleep stages for faster lookup
    const sortedStages = [...sleepStages].sort((a, b) => a.startTime.getTime() - b.startTime.getTime())

    return (timestamp: Date): SleepStage['stage'] | undefined => {
      const stage = sortedStages.find(s => timestamp >= s.startTime && timestamp <= s.endTime)
      return stage ? stage.stage : undefined
    }
  }, [sleepStages])

  // Prepare chart data (data is already filtered by parent component)
  const chartData = useMemo(() => {
    if (!spo2Readings.length) return []

    return spo2Readings.map(reading => {
      const timestamp = reading.timestamp.getTime()
      return {
        timestamp,
        spo2: reading.value,
        sleepStage: getCurrentSleepStage(reading.timestamp)
      }
    })
  }, [spo2Readings, getCurrentSleepStage])

  // Prepare sleep stage areas for background (optimized)
  const sleepAreas = useMemo(() => {
    if (!showSleepStages || !sleepStages.length || !spo2Readings.length) return []

    // Use spo2Readings directly instead of chartData to avoid dependency
    const firstTimestamp = spo2Readings[0].timestamp.getTime()
    const lastTimestamp = spo2Readings[spo2Readings.length - 1].timestamp.getTime()

    return sleepStages
      .filter(stage =>
        stage.endTime.getTime() >= firstTimestamp &&
        stage.startTime.getTime() <= lastTimestamp
      )
      .map(stage => ({
        x1: Math.max(stage.startTime.getTime(), firstTimestamp),
        x2: Math.min(stage.endTime.getTime(), lastTimestamp),
        stage: stage.stage,
        color: getSleepStageColor(stage.stage)
      }))
  }, [sleepStages, spo2Readings, showSleepStages])

  // Custom tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null

    const data = payload[0].payload
    const timestamp = new Date(data.timestamp)
    
    return (
      <div className="bg-card border rounded-lg shadow-lg p-3 text-sm">
        <p className="font-medium">
          {format(timestamp, lang==='zh' ? 'yyyy/MM/dd HH:mm' : 'MM/dd/yyyy HH:mm', { locale })}
        </p>
        <div className="flex items-center space-x-2 mt-1">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: getSpO2Color(data.spo2) }}
          />
          <span>SpO₂: {data.spo2.toFixed(1)}%</span>
        </div>
        {data.sleepStage && (
          <p className="text-muted-foreground mt-1">
            {t('chart.sleepStage')}: {sleepStageLabel(t, data.sleepStage)}
          </p>
        )}
      </div>
    )
  }

  // Custom dot for SpO2 points
  const CustomDot = (props: any) => {
    const { cx, cy, payload } = props
    if (!payload) return null
    
    const color = getSpO2Color(payload.spo2)
    return (
      <circle 
        cx={cx} 
        cy={cy} 
        r={2} 
        fill={color}
        stroke={color}
        strokeWidth={1}
      />
    )
  }

  const hasData = chartData.length > 0

  return (
    <div className="w-full space-y-4">
      {/* Chart Controls */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        {/* Time Range Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">{t('chart.rangeLabel')}</span>
          {TIME_RANGES.map((range) => (
            <button
              key={String(range.days)}
              onClick={() => onTimeRangeChange(range.days)}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                selectedTimeRange === range.days
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground'
              }`}
            >
              {t(`chart.ranges.${range.key}`)}
            </button>
          ))}
        </div>

        {/* Sleep Filter Toggle */}
        <div className="flex items-center space-x-2">
          <label className="flex items-center space-x-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={showOnlySleepSpO2}
              onChange={(e) => onSleepFilterChange(e.target.checked)}
              className="rounded border-gray-300"
            />
            <span>{t('chart.onlySleep')}</span>
          </label>
        </div>
      </div>

      {/* Data Summary */}
      <div className="text-sm text-muted-foreground">
        {t('chart.showingCount', { count: chartData.length })}
        {showOnlySleepSpO2 && ` (${t('chart.onlySleep')})`}
        {selectedTimeRange !== null && ` (${t(`chart.ranges.${TIME_RANGES.find(r=>r.days===selectedTimeRange)?.key ?? 'all'}`)})`}
      </div>

      {/* Chart Legend */}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 rounded-full bg-spo2-normal" />
          <span>{t('chart.legend.normal')}</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 rounded-full bg-spo2-caution" />
          <span>{t('chart.legend.caution')}</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 rounded-full bg-spo2-warning" />
          <span>{t('chart.legend.warning')}</span>
        </div>
        {showSleepStages && (
          <>
            <div className="w-px h-4 bg-border mx-2" />
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: getSleepStageColor('asleepCore') }} />
              <span>{t('chart.legend.core')}</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: getSleepStageColor('asleepDeep') }} />
              <span>{t('chart.legend.deep')}</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: getSleepStageColor('asleepREM') }} />
              <span>{t('chart.legend.rem')}</span>
            </div>
          </>
        )}
      </div>

      {/* Main Chart */}
      <div className="chart-container bg-card rounded-lg border p-4">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 100 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            
            {/* Sleep stage background areas (optional via toggle) */}
            {showSleepStages && sleepAreas
              .filter(area => area.stage === 'asleepCore' || area.stage === 'asleepDeep' || area.stage === 'asleepREM')
              .map((area, index) => {
                const x1 = Number(area.x1)
                const x2 = Number(area.x2)
                if (isNaN(x1) || isNaN(x2) || x1 >= x2) return null
                return (
                  <ReferenceArea
                    key={`sleep-${area.stage}-${index}`}
                    x1={x1}
                    x2={x2}
                    fill={area.color}
                    fillOpacity={0.12}
                    stroke={area.color}
                    strokeOpacity={0.25}
                    strokeWidth={1}
                  />
                )
              })}

            {/* Reference lines for SpO2 ranges */}
            <ReferenceLine y={95} stroke="#22c55e" strokeDasharray="2 2" strokeOpacity={0.5} />
            <ReferenceLine y={90} stroke="#eab308" strokeDasharray="2 2" strokeOpacity={0.5} />
            
            <XAxis
              dataKey="timestamp"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(timestamp) => {
                const date = new Date(timestamp)
                // Always show time for sleep data since timing is crucial
                if (selectedTimeRange === null || selectedTimeRange >= 30) {
                  return format(date, 'M/d HH:mm', { locale })
                } else if (selectedTimeRange >= 7) {
                  return format(date, 'M/d HH:mm', { locale })
                } else {
                  return format(date, 'HH:mm', { locale })
                }
              }}
              tick={{ fontSize: 11 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            
            <YAxis
              domain={[85, 100]}
              tick={{ fontSize: 12 }}
              label={{ value: t('chart.yLabel'), angle: -90, position: 'insideLeft' }}
            />
            
            <Tooltip content={<CustomTooltip />} />
            
            <Line
              type="monotone"
              dataKey="spo2"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={<CustomDot />}
              connectNulls={false}
            />
            
            {/* Brush for zooming */}
            <Brush
              dataKey="timestamp"
              height={35}
              stroke="#3b82f6"
              tickFormatter={(timestamp) => {
                const date = new Date(timestamp)
                return selectedTimeRange === null || selectedTimeRange >= 7
                  ? format(date, 'M/d HH:mm', { locale })
                  : format(date, 'HH:mm', { locale })
              }}
            />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="w-full h-96 flex items-center justify-center bg-muted/20 rounded-lg">
            <div className="text-center">
              <p className="text-muted-foreground mb-2">{t('chart.noDataTitle')}</p>
              <p className="text-sm text-muted-foreground">
                {showOnlySleepSpO2 ? t('chart.noDataHintSleep') : t('chart.noDataHintAll')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Chart Controls */}
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center space-x-4">
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={showSleepStages}
              onChange={(e) => {
                onShowSleepStagesChange?.(e.target.checked)
              }}
              className="rounded border-gray-300"
            />
            <span>{t('chart.showStages')}</span>
          </label>
        </div>
        
        {/* Footer count removed to avoid duplication with header summary */}
      </div>
    </div>
  )
}
