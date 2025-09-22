import React from 'react'
import { Heart, Moon, TrendingDown, Clock, AlertTriangle, Info } from 'lucide-react'
import { cn, formatDuration, getRiskLevelFromODI, filterSpO2DuringSleep } from '../lib/utils'
import { I18nCtx } from './i18n/LanguageProvider'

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

interface DesaturationEvent {
  startTime: Date
  endTime: Date
  baselineSpO2: number
  minimumSpO2: number
  drop: number
  duration: number
}

interface SummaryCardsProps {
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
  desaturationEvents?: DesaturationEvent[]
}

interface MetricCardProps {
  title: string
  value: string | number
  unit?: string
  description: string
  icon: React.ReactNode
  status?: 'normal' | 'caution' | 'warning'
  trend?: 'up' | 'down' | 'stable'
}

function MetricCard({ title, value, unit, description, icon, status = 'normal', trend }: MetricCardProps) {
  const statusColors = {
    normal: 'border-green-200 bg-green-50 text-green-800',
    caution: 'border-yellow-200 bg-yellow-50 text-yellow-800',
    warning: 'border-red-200 bg-red-50 text-red-800'
  }

  return (
    <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className={cn(
            "rounded-full p-2",
            statusColors[status]
          )}>
            {icon}
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <div className="flex items-baseline space-x-1">
              <p className="text-2xl font-bold">
                {typeof value === 'number' ? value.toFixed(1) : value}
              </p>
              {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
            </div>
          </div>
        </div>
        
        {trend && (
          <div className={cn(
            "flex items-center text-sm",
            trend === 'up' && "text-red-600",
            trend === 'down' && "text-green-600",
            trend === 'stable' && "text-gray-600"
          )}>
            <TrendingDown className={cn(
              "h-4 w-4",
              trend === 'up' && "rotate-180",
              trend === 'stable' && "rotate-90"
            )} />
          </div>
        )}
      </div>
      
      <p className="text-sm text-muted-foreground mt-2">{description}</p>
    </div>
  )
}

function RiskBadge({ level }: { level: 'low' | 'mild' | 'moderate' | 'severe' }) {
  const { t } = React.useContext(I18nCtx)
  const configs = {
    low: {
      label: t('summary.riskBadge.low'),
      className: 'bg-green-100 text-green-800 border-green-200'
    },
    mild: {
      label: t('summary.riskBadge.mild'),
      className: 'bg-yellow-100 text-yellow-800 border-yellow-200'
    },
    moderate: {
      label: t('summary.riskBadge.moderate'),
      className: 'bg-orange-100 text-orange-800 border-orange-200'
    },
    severe: {
      label: t('summary.riskBadge.severe'),
      className: 'bg-red-100 text-red-800 border-red-200'
    }
  }

  const config = configs[level]

  return (
    <div className={cn(
      "inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium",
      config.className
    )}>
      {config.label}
    </div>
  )
}

export default function SummaryCards({ spo2Readings, sleepStages, desaturationEvents = [] }: SummaryCardsProps) {
  const { t } = React.useContext(I18nCtx)
  // Calculate metrics
  const metrics = React.useMemo(() => {
    if (!spo2Readings.length) {
      return {
        averageSpO2: 0,
        minimumSpO2: 0,
        odi: 0,
        totalSleepTime: 0,
        dataGapPercentage: 0,
        riskLevel: 'low' as const,
        confidenceLevel: 'low' as const,
        riskReason: t('summary.insufficientData'),
        confidenceReason: t('summary.insufficientData'),
        sleepSpO2Count: 0
      }
    }

    // Focus on SpO2 during sleep periods only
    const sleepSpO2Readings = filterSpO2DuringSleep(spo2Readings, sleepStages)

    // Basic SpO2 statistics (sleep-focused)
    const values = sleepSpO2Readings.map(r => r.value)
    const averageSpO2 = values.length > 0
      ? values.reduce((sum, val) => sum + val, 0) / values.length
      : 0
    const minimumSpO2 = values.length > 0 ? Math.min(...values) : 0

    // Calculate ODI (simplified - would need actual desaturation detection)
    const odi = desaturationEvents.length > 0
      ? (desaturationEvents.length / (getTotalSleepHours(sleepStages) || 1))
      : 0

    // Calculate total sleep time and average per night
    const totalSleepTime = getTotalSleepMinutes(sleepStages)
    const averageSleepPerNight = getAverageSleepPerNightMinutes(sleepStages)

    // Estimate data gap percentage (simplified) - use sleep SpO2 readings
    const dataGapPercentage = estimateDataGaps(sleepSpO2Readings, sleepStages)

    // Determine risk level + reason
    const riskLevel = getRiskLevelFromODI(odi, minimumSpO2)
    let riskReason = ''
    if (riskLevel === 'low') riskReason = 'ODI < 5 且 最低 SpO₂ ≥ 90%'
    else if (riskLevel === 'mild') riskReason = (odi >= 5 && odi < 15) ? 'ODI 5–15 次/小時' : '最低 SpO₂ 85–89%'
    else if (riskLevel === 'moderate') riskReason = (odi >= 15 && odi < 30) ? 'ODI 15–30 次/小時' : '最低 SpO₂ 80–84%'
    else riskReason = 'ODI ≥ 30 或 最低 SpO₂ < 80%'

    // Determine confidence level + reason
    const sleepSpO2Count = sleepSpO2Readings.length
    let confidenceLevel: 'high' | 'medium' | 'low' = 'high'
    let confidenceReason = t('summary.confReasonHigh')
    if (dataGapPercentage > 30 || sleepSpO2Count < 50) {
      confidenceLevel = 'low'
      confidenceReason = dataGapPercentage > 30 ? t('summary.confReasonLowGap') : t('summary.confReasonLowCount')
    } else if (dataGapPercentage > 15 || sleepSpO2Count < 100) {
      confidenceLevel = 'medium'
      confidenceReason = dataGapPercentage > 15 ? t('summary.confReasonMedGap') : t('summary.confReasonMedCount')
    }

    return {
      averageSpO2,
      minimumSpO2,
      odi,
      totalSleepTime,
      averageSleepPerNight,
      dataGapPercentage,
      riskLevel,
      confidenceLevel,
      riskReason,
      confidenceReason,
      sleepSpO2Count
    }
  }, [spo2Readings, sleepStages, desaturationEvents])

  function getTotalSleepMinutes(stages: SleepStage[]): number {
    return stages
      .filter(stage => stage.stage !== 'inBed')
      .reduce((total, stage) => {
        const duration = stage.endTime.getTime() - stage.startTime.getTime()
        return total + (duration / (1000 * 60))
      }, 0)
  }

  // Average per night using 15:00 as sleep-day boundary; ignore very short naps (<60m)
  function getAverageSleepPerNightMinutes(stages: SleepStage[], minPerNight = 60): number {
    const byNight = new Map<string, number>()
    const fmt = (d: Date) => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
    for (const s of stages) {
      if (s.stage === 'inBed') continue
      const start = s.startTime
      // Derive night key with 15:00 boundary
      const keyDate = new Date(start)
      keyDate.setHours(15, 0, 0, 0)
      if (start.getHours() < 15) keyDate.setDate(keyDate.getDate() - 1)
      const key = fmt(keyDate)
      const mins = (s.endTime.getTime() - s.startTime.getTime()) / (1000 * 60)
      byNight.set(key, (byNight.get(key) || 0) + mins)
    }
    const nights = Array.from(byNight.values()).filter(m => m >= minPerNight)
    if (!nights.length) return 0
    const total = nights.reduce((a, b) => a + b, 0)
    return total / nights.length
  }

  function getTotalSleepHours(stages: SleepStage[]): number {
    return getTotalSleepMinutes(stages) / 60
  }

  function estimateDataGaps(readings: SpO2Reading[], stages: SleepStage[]): number {
    if (!readings.length || !stages.length) return 0
    
    // Simplified gap estimation
    const totalSleepTime = getTotalSleepMinutes(stages)
    const expectedReadings = totalSleepTime / 5 // Assuming one reading every 5 minutes
    const actualReadings = readings.length
    
    return Math.max(0, (1 - actualReadings / expectedReadings) * 100)
  }

  return (
    <div className="space-y-6">
      {/* Risk Assessment */}
      <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">{t('summary.riskTitle')}</h3>
          <RiskBadge level={metrics.riskLevel} />
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex items-center space-x-2">
            <Info className="h-4 w-4 text-blue-500" />
            <span>{t('summary.confidence')} {t(`summary.confidenceLevel.${metrics.confidenceLevel}`)}</span>
          </div>

          {/* 可展開的說明 */}
          <details className="bg-muted/40 rounded-md p-3">
            <summary className="cursor-pointer text-blue-600">{t('summary.detailsTitle')}</summary>
            <div className="mt-2 space-y-1 text-muted-foreground">
              <p>ODI: {metrics.odi.toFixed(1)} {t('summary.units.timesPerHour')}；SpO₂ {t('summary.metrics.minSpO2')}: {metrics.minimumSpO2.toFixed(1)}%</p>
              <p>{t('summary.riskTitle')}: {metrics.riskReason}</p>
              <p>{t('summary.confidence')}{metrics.confidenceReason}（{t('summary.dataGap')}：{metrics.dataGapPercentage.toFixed(1)}%，{t('summary.sleepSpO2Count')}：{metrics.sleepSpO2Count}）</p>
            </div>
          </details>

          {/* 保留單一提醒 */}
          <div className="bg-muted/50 rounded-md p-3">
            <p className="font-medium text-amber-700 mb-1">{t('summary.important')}</p>
            <p className="text-muted-foreground">
              {t('summary.importantText')}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={t('summary.metrics.avgSpO2')}
          value={metrics.averageSpO2}
          unit={t('summary.units.percent')}
          description={t('summary.metrics.duringSleep')}
          icon={<Heart className="h-5 w-5" />}
          status={metrics.averageSpO2 >= 95 ? 'normal' : metrics.averageSpO2 >= 90 ? 'caution' : 'warning'}
        />
        
        <MetricCard
          title={t('summary.metrics.minSpO2')}
          value={metrics.minimumSpO2}
          unit={t('summary.units.percent')}
          description={t('summary.metrics.minSpO2')}
          icon={<TrendingDown className="h-5 w-5" />}
          status={metrics.minimumSpO2 >= 90 ? 'normal' : metrics.minimumSpO2 >= 85 ? 'caution' : 'warning'}
        />
        
        <MetricCard
          title={t('summary.metrics.odi')}
          value={metrics.odi}
          unit={t('summary.units.timesPerHour')}
          description={t('summary.metrics.odi')}
          icon={<AlertTriangle className="h-5 w-5" />}
          status={metrics.odi < 5 ? 'normal' : metrics.odi < 15 ? 'caution' : 'warning'}
        />
        
        <MetricCard
          title={t('summary.metrics.avgNight')}
          value={formatDuration(metrics.averageSleepPerNight, t)}
          description={`${t('summary.metrics.totalSleep')}: ${formatDuration(metrics.totalSleepTime, t)}`}
          icon={<Moon className="h-5 w-5" />}
          status="normal"
        />
      </div>

      {/* Data Quality */}
      <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
        <h3 className="text-lg font-semibold mb-4">{t('summary.dataQuality')}</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="font-medium">{t('summary.sleepSpO2Count')}</p>
            <p className="text-2xl font-bold text-blue-600">
              {filterSpO2DuringSleep(spo2Readings, sleepStages).length}
            </p>
            <p className="text-muted-foreground">{t('summary.sleepSpO2Count')}</p>
          </div>

          <div>
            <p className="font-medium">{t('summary.dataGap')}</p>
            <p className="text-2xl font-bold text-orange-600">
              {metrics.dataGapPercentage.toFixed(1)}%
            </p>
            <p className="text-muted-foreground">
              {t('summary.dataGapNote')}
            </p>
          </div>

          <div>
            <p className="font-medium">{t('summary.sleepStages')}</p>
            <p className="text-2xl font-bold text-purple-600">{sleepStages.length}</p>
            <p className="text-muted-foreground">{t('summary.sleepStages')}</p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="p-3 bg-blue-50 rounded-md">
            <p className="text-sm text-blue-800">
              <Info className="h-4 w-4 inline mr-1" />
              {t('summary.analysisFocus')}
            </p>
          </div>

          <div className="p-3 bg-amber-50 rounded-md">
            <p className="text-sm text-amber-800">
              <Info className="h-4 w-4 inline mr-1" />
              <strong>{t('summary.dataGapExplanation')}：</strong>{t('summary.dataGapExplanationText')}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
