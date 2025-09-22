import React, { useState, useMemo } from 'react'
import UploadIsland from './UploadIsland'
import ChartIsland from './ChartIsland'
import SummaryCards from './SummaryCards'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { filterSpO2DuringSleep, filterDataByTimeRange } from '../lib/utils'
import LanguageProvider, { I18nCtx } from './i18n/LanguageProvider'
import { format } from 'date-fns'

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

interface HealthData {
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
  summary: {
    totalSpO2Readings: number
    totalSleepStages: number
    dateRange: {
      start: Date
      end: Date
    }
  }
}

function AppIslandContent() {
  const { t, locale, lang } = React.useContext(I18nCtx)
  const [healthData, setHealthData] = useState<HealthData | null>(null)
  const [showSleepStages, setShowSleepStages] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  // Global filter states (shared across all tabs)
  const [selectedTimeRange, setSelectedTimeRange] = useState<number | null>(30) // Default to past 30 days
  const [showOnlySleepSpO2, setShowOnlySleepSpO2] = useState(true) // Default to sleep-focused

  // Step 1: Cache sleep-filtered data separately
  const sleepFilteredData = useMemo(() => {
    if (!healthData) return { spo2Readings: [], sleepStages: [] }

    const filteredSpO2 = showOnlySleepSpO2
      ? filterSpO2DuringSleep(healthData.spo2Readings, healthData.sleepStages)
      : healthData.spo2Readings

    return {
      spo2Readings: filteredSpO2,
      sleepStages: healthData.sleepStages
    }
  }, [healthData, showOnlySleepSpO2])

  // Step 2: Cache time-filtered data separately for better performance
  const filteredData = useMemo(() => {
    if (!sleepFilteredData.spo2Readings.length) return { spo2Readings: [], sleepStages: [] }

    // Only apply time filtering if a time range is selected
    if (selectedTimeRange === null) {
      return sleepFilteredData
    }

    return {
      spo2Readings: filterDataByTimeRange(sleepFilteredData.spo2Readings, selectedTimeRange),
      sleepStages: filterDataByTimeRange(sleepFilteredData.sleepStages, selectedTimeRange)
    }
  }, [sleepFilteredData, selectedTimeRange])



  const handleFileProcessed = (data: HealthData) => {
    setHealthData(data)
    setActiveTab('overview')
  }

  const handleExportReport = () => {
    if (!healthData) return

    // Generate comprehensive report
    const report = generateHealthReport(healthData, filteredData)

    // Create and download the report
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Apple_Health_SpO2_Report_${new Date().toISOString().split('T')[0]}.txt`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const generateHealthReport = (data: HealthData, filtered: any) => {
    const { spo2Readings, sleepStages, summary } = data
    const { spo2Readings: filteredSpO2, sleepStages: filteredSleepStages } = filtered

    // Calculate actual date range from filtered data
    const actualDateRange = filteredSpO2.length > 0 ? {
      start: new Date(Math.min(...filteredSpO2.map((r: any) => r.timestamp))),
      end: new Date(Math.max(...filteredSpO2.map((r: any) => r.timestamp)))
    } : summary.dateRange

    // Get current filter settings description
    const timeRangeText = selectedTimeRange === null ? t('chart.ranges.all') : `${selectedTimeRange}${t('chart.ranges.d7').slice(-1)}`
    const sleepFilterText = showOnlySleepSpO2 ? t('chart.onlySleep') : t('report.allDay')

    // Date format based on language
    const dateFmt = lang === 'zh' ? 'yyyy/MM/dd HH:mm' : 'MM/dd/yyyy HH:mm'
    const dateOnlyFmt = lang === 'zh' ? 'yyyy/MM/dd' : 'MM/dd/yyyy'

    const report = `
${t('report.title')}
${t('report.generatedAt')} ${format(new Date(), dateFmt, { locale })}
${t('report.range', {
  start: format(actualDateRange.start, dateOnlyFmt, { locale }),
  end: format(actualDateRange.end, dateOnlyFmt, { locale })
})}
${t('report.filters', { timeRange: timeRangeText, sleepFilter: sleepFilterText })}

=== ${t('report.overview')} ===
${t('report.originalSpO2')}: ${spo2Readings.length.toLocaleString()}
${t('report.filteredSpO2')}: ${filteredSpO2.length.toLocaleString()}
${t('report.originalSleep')}: ${sleepStages.length.toLocaleString()}
${t('report.filteredSleep')}: ${filteredSleepStages.length.toLocaleString()}

=== ${t('report.spO2Stats')} ===
${t('report.avgSpO2')}: ${filteredSpO2.length > 0 ? (filteredSpO2.reduce((sum: number, r: any) => sum + r.value, 0) / filteredSpO2.length).toFixed(1) : 'N/A'}%
${t('report.maxSpO2')}: ${filteredSpO2.length > 0 ? Math.max(...filteredSpO2.map((r: any) => r.value)).toFixed(1) : 'N/A'}%
${t('report.minSpO2')}: ${filteredSpO2.length > 0 ? Math.min(...filteredSpO2.map((r: any) => r.value)).toFixed(1) : 'N/A'}%

=== ${t('report.risk')} ===
${filteredSpO2.length > 0 ?
  filteredSpO2.filter((r: any) => r.value < 90).length > 0 ?
    t('report.warningFound', { count: filteredSpO2.filter((r: any) => r.value < 90).length }) :
    t('report.normalResult')
  : t('report.insufficientData')
}

=== ${t('report.notes')} ===
• ${t('report.disclaimerRef')}
• ${t('report.disclaimerWatch')}
• ${t('report.disclaimerConsult')}
• ${t('report.disclaimerHabits')}

=== ${t('report.details')} ===
${filteredSpO2.slice(0, 50).map((reading: any, index: number) =>
  `${index + 1}. ${format(new Date(reading.timestamp), dateFmt, { locale })} - ${reading.value}%`
).join('\n')}
${filteredSpO2.length > 50 ? `\n${t('report.moreRecords', { count: filteredSpO2.length - 50 })}` : ''}

${t('report.end')}
`.trim()

    return report
  }

  const handleClearData = () => {
    setHealthData(null)
    setActiveTab('overview')
  }

  return (
      <div className="space-y-8">
        {!healthData ? (
        /* Upload Section */
        <UploadIsland onFileProcessed={handleFileProcessed} />
      ) : (
        /* Analysis Section */
        <div className="space-y-6">
          {/* Data Summary Header */}
          <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">{t('common.analysisResults')}</h2>
                <p className="text-muted-foreground mt-1">
                  {t('common.dataRange')}: {format(healthData.summary.dateRange.start, lang === 'zh' ? 'yyyy/MM/dd' : 'MM/dd/yyyy', { locale })} - {format(healthData.summary.dateRange.end, lang === 'zh' ? 'yyyy/MM/dd' : 'MM/dd/yyyy', { locale })}
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleExportReport}
                  className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-3 no-print"
                >
                  {t('common.export')}
                </button>
                <button
                  onClick={handleClearData}
                  className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-3 no-print"
                >
                  {t('common.clear')}
                </button>
              </div>
            </div>
          </div>

          {/* Main Analysis Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview">{t('common.overview')}</TabsTrigger>
              <TabsTrigger value="chart">{t('common.chartAnalysis')}</TabsTrigger>
              <TabsTrigger value="details">{t('common.detailedData')}</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              {/* Filter Controls */}
              <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-4">
                <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                  {/* Time Range Filter */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-muted-foreground">{t('common.timeRange')}:</span>
                    {[
                      { label: t('chart.ranges.d7'), days: 7 },
                      { label: t('chart.ranges.d14'), days: 14 },
                      { label: t('chart.ranges.d30'), days: 30 },
                      { label: t('chart.ranges.d90'), days: 90 },
                      { label: t('chart.ranges.d365'), days: 365 },
                      { label: t('chart.ranges.all'), days: null }
                    ].map((range) => (
                      <button
                        key={range.label}
                        onClick={() => setSelectedTimeRange(range.days)}
                        className={`px-3 py-1 text-xs rounded-md transition-colors ${
                          selectedTimeRange === range.days
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {range.label}
                      </button>
                    ))}
                  </div>

                  {/* Sleep Filter Toggle */}
                  <div className="flex items-center space-x-2">
                    <label className="flex items-center space-x-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showOnlySleepSpO2}
                        onChange={(e) => setShowOnlySleepSpO2(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>{t('chart.onlySleep')}</span>
                    </label>
                  </div>
                </div>

                {/* Data Summary */}
                <div className="text-sm text-muted-foreground mt-3">
                  {t('chart.showingCount', { count: filteredData.spo2Readings.length })}
                  {showOnlySleepSpO2 && ` (${t('chart.onlySleep')})`}
                  {selectedTimeRange && ` (${t('common.recent')} ${selectedTimeRange} ${t('common.days')})`}
                </div>
              </div>

              <SummaryCards
                spo2Readings={filteredData.spo2Readings}
                sleepStages={filteredData.sleepStages}
              />
            </TabsContent>

            <TabsContent value="chart" className="space-y-6">
              <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold">{t('chart.title')}</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t('chart.description')}
                  </p>
                </div>

                <ChartIsland
                  spo2Readings={filteredData.spo2Readings}
                  sleepStages={filteredData.sleepStages}
                  showSleepStages={showSleepStages}
                  onShowSleepStagesChange={setShowSleepStages}
                  selectedTimeRange={selectedTimeRange}
                  onTimeRangeChange={setSelectedTimeRange}
                  showOnlySleepSpO2={showOnlySleepSpO2}
                  onSleepFilterChange={setShowOnlySleepSpO2}
                />
              </div>
            </TabsContent>

            <TabsContent value="details" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Sleep SpO2 Data Table */}
                <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
                  <h3 className="text-lg font-semibold mb-4">{t('details.spO2Details')}</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    {t('details.showingRecords', { count: filteredData.spo2Readings.length })}
                    {showOnlySleepSpO2 && ` (${t('chart.onlySleep')})`}
                    {selectedTimeRange && ` (${t('common.recent')} ${selectedTimeRange} ${t('common.days')})`}
                  </p>
                  <div className="max-h-96 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-muted">
                        <tr>
                          <th className="text-left p-2">{t('details.time')}</th>
                          <th className="text-left p-2">SpO₂</th>
                          <th className="text-left p-2">{t('details.source')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredData.spo2Readings.slice(0, 100).map((reading, index) => (
                          <tr key={index} className="border-t">
                            <td className="p-2">
                              {format(reading.timestamp, lang === 'zh' ? 'yyyy/MM/dd HH:mm' : 'MM/dd/yyyy HH:mm', { locale })}
                            </td>
                            <td className="p-2 font-mono">
                              {reading.value.toFixed(1)}%
                            </td>
                            <td className="p-2 text-muted-foreground">
                              {reading.source || 'Unknown'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {healthData.spo2Readings.length > 100 && (
                      <p className="text-center text-muted-foreground mt-4">
                        {t('details.showingFirst100', { total: healthData.spo2Readings.length })}
                      </p>
                    )}
                  </div>
                </div>

                {/* Sleep Stages Table */}
                <div className="bg-card text-card-foreground rounded-lg border shadow-sm p-6">
                  <h3 className="text-lg font-semibold mb-4">{t('details.sleepStageDetails')}</h3>
                  <div className="max-h-96 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-muted">
                        <tr>
                          <th className="text-left p-2">{t('details.startTime')}</th>
                          <th className="text-left p-2">{t('details.endTime')}</th>
                          <th className="text-left p-2">{t('details.stage')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredData.sleepStages.map((stage, index) => (
                          <tr key={index} className="border-t">
                            <td className="p-2">
                              {format(stage.startTime, lang === 'zh' ? 'yyyy/MM/dd HH:mm' : 'MM/dd/yyyy HH:mm', { locale })}
                            </td>
                            <td className="p-2">
                              {format(stage.endTime, lang === 'zh' ? 'yyyy/MM/dd HH:mm' : 'MM/dd/yyyy HH:mm', { locale })}
                            </td>
                            <td className="p-2">
                              <span className={`inline-block w-3 h-3 rounded-full mr-2 sleep-${stage.stage}`} />
                              {stage.stage}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      )}
      </div>
  )
}

export default function AppIsland() {
  return (
    <LanguageProvider>
      <AppIslandContent />
    </LanguageProvider>
  )
}
