import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Health data types
export interface SpO2Reading {
  timestamp: Date
  value: number // 0-100 percentage
  source?: string
}

export interface SleepStage {
  startTime: Date
  endTime: Date
  stage: 'inBed' | 'asleep' | 'asleepCore' | 'asleepDeep' | 'asleepREM'
}

export interface DesaturationEvent {
  startTime: Date
  endTime: Date
  baselineSpO2: number
  minimumSpO2: number
  drop: number
  duration: number // in seconds
}

export interface HealthSummary {
  averageSpO2: number
  minimumSpO2: number
  odi: number // Oxygen Desaturation Index (events per hour)
  totalSleepTime: number // in minutes
  dataGapPercentage: number
  riskLevel: 'low' | 'mild' | 'moderate' | 'severe'
  confidenceLevel: 'high' | 'medium' | 'low'
}

// Utility functions for SpO2 analysis
export function getSpO2RiskLevel(value: number): 'normal' | 'caution' | 'warning' {
  if (value >= 95) return 'normal'
  if (value >= 90) return 'caution'
  return 'warning'
}

export function getRiskLevelFromODI(odi: number, minSpO2: number): 'low' | 'mild' | 'moderate' | 'severe' {
  if (odi < 5 && minSpO2 >= 90) return 'low'
  if ((odi >= 5 && odi < 15) || (minSpO2 >= 85 && minSpO2 < 90)) return 'mild'
  if ((odi >= 15 && odi < 30) || (minSpO2 >= 80 && minSpO2 < 85)) return 'moderate'
  return 'severe'
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString('zh-TW', { 
    hour: '2-digit', 
    minute: '2-digit',
    hour12: false 
  })
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

export function formatDuration(minutes: number, t?: (key: string) => string): string {
  const hours = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)

  if (t) {
    return `${hours}${t('common.hours')}${mins}${t('common.minutes')}`
  }

  // Fallback for backward compatibility
  return `${hours}小時${mins}分鐘`
}

// Filter SpO2 readings to only include those during sleep periods
export function filterSpO2DuringSleep(
  spo2Readings: SpO2Reading[],
  sleepStages: SleepStage[]
): SpO2Reading[] {
  if (!sleepStages.length) return spo2Readings

  return spo2Readings.filter(reading => {
    return sleepStages.some(stage =>
      reading.timestamp >= stage.startTime &&
      reading.timestamp <= stage.endTime
    )
  })
}

// Filter data by time range (in days from now) with sleep-aware day boundaries
export function filterDataByTimeRange<T extends { timestamp: Date } | { startTime: Date }>(
  data: T[],
  days: number
): T[] {
  // For sleep data, use 3 PM as the day boundary instead of midnight
  // This ensures that a night's sleep (e.g., 11 PM to 7 AM) is considered as one "sleep day"
  const now = new Date()
  const cutoffDate = new Date(now)

  // Set to 3 PM (15:00) of the target day
  cutoffDate.setDate(cutoffDate.getDate() - days)
  cutoffDate.setHours(15, 0, 0, 0)

  // If current time is before 3 PM today, we need to go back one more day
  if (now.getHours() < 15) {
    cutoffDate.setDate(cutoffDate.getDate() - 1)
  }

  return data.filter(item => {
    const itemDate = 'timestamp' in item ? item.timestamp : item.startTime
    return itemDate >= cutoffDate
  })
}

// Color utilities for charts
export function getSpO2Color(value: number): string {
  const level = getSpO2RiskLevel(value)
  switch (level) {
    case 'normal': return '#22c55e' // green-500
    case 'caution': return '#eab308' // yellow-500
    case 'warning': return '#ef4444' // red-500
  }
}

export function getSleepStageColor(stage: string): string {
  switch (stage) {
    case 'inBed': return '#cbd5e1' // slate-300
    case 'asleep': return '#94a3b8' // slate-400
    case 'asleepCore': return '#06b6d4' // cyan-500 (more distinct from deep)
    case 'asleepDeep': return '#7c3aed' // violet-600 (darker for contrast)
    case 'asleepREM': return '#d946ef' // fuchsia-500
    default: return '#e2e8f0' // slate-200
  }
}

// Data validation utilities
export function isValidSpO2(value: number): boolean {
  return value >= 70 && value <= 100
}

export function sanitizeSpO2Reading(reading: SpO2Reading): SpO2Reading | null {
  if (!isValidSpO2(reading.value)) return null
  return {
    ...reading,
    value: Math.round(reading.value * 100) / 100 // Round to 2 decimal places
  }
}

// Time zone utilities
export function adjustTimezone(date: Date, targetTimezone?: string): Date {
  if (!targetTimezone) return date
  
  // This is a simplified timezone adjustment
  // In a real app, you'd use a library like date-fns-tz
  return new Date(date.toLocaleString('en-US', { timeZone: targetTimezone }))
}

// File size formatting
export function formatFileSize(bytes: number): string {
  const sizes = ['B', 'KB', 'MB', 'GB']
  if (bytes === 0) return '0 B'
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i]
}
