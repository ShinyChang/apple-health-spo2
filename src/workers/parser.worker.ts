import { XMLParser } from 'fast-xml-parser'
import JSZip from 'jszip'

// Types for HealthKit data
interface HealthKitRecord {
  type: string
  sourceName: string
  sourceVersion: string
  device?: string
  unit?: string
  creationDate: string
  startDate: string
  endDate: string
  value?: string
}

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

// Normalize HealthKit sleep value strings (v12+ / v14 friendly)
function mapSleepValue(value: unknown): SleepStage['stage'] {
  if (!value) return 'inBed'
  const v = String(value).toLowerCase()
  // Exact identifiers
  if (v.includes('inbed')) return 'inBed'
  if (v.includes('asleeprem')) return 'asleepREM'
  if (v.includes('asleepdeep')) return 'asleepDeep'
  if (v.includes('asleepcore') || v.includes('asleeplight') || v.endsWith('core')) return 'asleepCore'
  // Generic asleep
  if (v.endsWith('asleep') || v.includes('asleep')) return 'asleep'
  // Treat awake as not sleeping background (use inBed color)
  if (v.includes('awake')) return 'inBed'
  return 'inBed'
}


// Progress reporting with stage information
function reportProgress(progress: number, stage?: string) {
  self.postMessage({ type: 'progress', progress, stage })
}

// Error reporting
function reportError(error: string) {
  self.postMessage({ type: 'error', error })
}

// Success reporting
function reportSuccess(data: any) {
  self.postMessage({ type: 'success', data })
}

// Parse HealthKit XML with chunked processing for large files
async function parseHealthKitXML(xmlContent: string): Promise<{
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
}> {
  reportProgress(10, '開始解析 XML 檔案...')

  // Extract HealthData element directly to bypass DTD parsing issues
  let cleanedXmlContent = xmlContent

  console.log('Original XML length:', xmlContent.length)
  console.log('First 500 characters:', xmlContent.substring(0, 500))

  // Find the actual HealthData element (bypassing DTD completely)
  const healthDataMatch = xmlContent.match(/(<HealthData[^>]*>.*<\/HealthData>)/s)

  if (healthDataMatch) {
    console.log('Found HealthData element, extracting...')
    // Create a clean XML document with just the HealthData element
    cleanedXmlContent = `<?xml version="1.0" encoding="UTF-8"?>\n${healthDataMatch[1]}`
    console.log('Cleaned XML length:', cleanedXmlContent.length)
    console.log('Cleaned XML first 500 characters:', cleanedXmlContent.substring(0, 500))
  } else {
    console.error('Could not find HealthData element in XML')
    console.log('Searching for HealthData patterns...')

    // Debug: Look for any HealthData mentions
    const healthDataRefs = xmlContent.match(/HealthData/g)
    console.log('HealthData mentions found:', healthDataRefs?.length || 0)

    // Look for opening tag specifically
    const openingTagMatch = xmlContent.match(/<HealthData[^>]*>/s)
    console.log('HealthData opening tag found:', !!openingTagMatch)
    if (openingTagMatch) {
      console.log('Opening tag:', openingTagMatch[0])
    }
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    ignoreNameSpace: false,
    removeNSPrefix: false,
    parseAttributeValue: true,
    trimValues: true,
    ignorePiTags: true,        // Ignore processing instructions
    ignoreDeclaration: true,   // Ignore XML declaration
    processEntities: false     // Don't process DTD entities
  })

  let parsedData
  try {
    // For very large files, we might want to implement streaming parsing
    // For now, we'll parse the entire file but with better progress reporting
    reportProgress(15, '解析 XML 結構...')

    // Add a small delay to allow UI to update
    await new Promise(resolve => setTimeout(resolve, 10))

    parsedData = parser.parse(cleanedXmlContent)

    reportProgress(25, '驗證 XML 結構...')

    // Debug: Log the structure for troubleshooting
    console.log('Parsed XML root keys:', Object.keys(parsedData))
    if (parsedData.HealthData) {
      console.log('HealthData found, checking structure...')
      const healthData = parsedData.HealthData
      console.log('HealthData keys:', Object.keys(healthData))
      console.log('HealthData locale:', healthData['@_locale'])
    }
  } catch (error) {
    throw new Error('XML 解析失敗：檔案格式可能不正確')
  }

  reportProgress(35, '驗證健康資料格式...')

  // Detect HealthKit export version from original XML content (before cleaning)
  const versionMatch = xmlContent.match(/<!-- HealthKit Export Version: (\d+) -->/)
  const exportVersion = versionMatch ? parseInt(versionMatch[1]) : null
  console.log('Detected HealthKit Export Version:', exportVersion)

  reportProgress(40, '準備提取健康記錄...')

  // Check for HealthData root element (case-sensitive)
  const healthData = parsedData.HealthData
  if (!healthData) {
    // Provide more helpful error message with debugging info
    const rootKeys = Object.keys(parsedData)

    console.error('HealthData not found in parsed structure')
    console.error('Available root keys:', rootKeys)
    console.error('Parsed data sample:', JSON.stringify(parsedData, null, 2).substring(0, 1000))

    throw new Error(
      `找不到 HealthData 根節點，請確認這是有效的 Apple Health 匯出檔案。\n` +
      `檔案根節點: ${rootKeys.join(', ')}\n` +
      `預期根節點: HealthData\n` +
      `檢測到的 HealthKit 版本: ${exportVersion || '未知'}`
    )
  }

  // Log version info for debugging
  if (exportVersion) {
    console.log(`處理 HealthKit Export Version ${exportVersion}`)
    if (exportVersion >= 12) {
      console.log('檢測到較新的 HealthKit 格式，使用增強解析模式')
    }
  }

  // Handle different record structures in various HealthKit versions
  let records = healthData.Record || []

  // In newer versions, records might be nested differently
  if (!records || (Array.isArray(records) && records.length === 0)) {
    // Try alternative record locations for newer versions
    console.log('No records found in standard location, checking alternatives...')

    // Check if records are nested under different keys
    const alternativeKeys = ['Records', 'HealthRecord', 'Data']
    for (const key of alternativeKeys) {
      if (healthData[key]) {
        console.log(`Found records under key: ${key}`)
        records = healthData[key]
        break
      }
    }
  }

  const recordArray = Array.isArray(records) ? records : [records]
  console.log(`Total records found: ${recordArray.length}`)

  reportProgress(50, `找到 ${recordArray.length.toLocaleString()} 筆健康記錄，開始提取資料...`)

  // Extract SpO2 readings
  const spo2Readings: SpO2Reading[] = []
  const sleepStages: SleepStage[] = []
  const recordTypeCounts: Record<string, number> = {}

  let processedCount = 0
  const totalRecords = recordArray.length

  for (const record of recordArray) {
    processedCount++

    // Report progress every 500 records for better responsiveness
    if (processedCount % 500 === 0) {
      const progress = 50 + (processedCount / totalRecords) * 35
      const stage = `分析記錄 ${processedCount.toLocaleString()} / ${totalRecords.toLocaleString()}`
      reportProgress(Math.round(progress), stage)

      // Add a small delay to prevent UI blocking
      if (processedCount % 2000 === 0) {
        await new Promise(resolve => setTimeout(resolve, 5))
      }
    }

    const type = record['@_type']

    // Count record types for debugging
    recordTypeCounts[type] = (recordTypeCounts[type] || 0) + 1

    // Debug: Log record types we're seeing (first 10 records)
    if (processedCount < 10) {
      console.log(`Sample record ${processedCount + 1}:`, {
        type: type,
        value: record['@_value'],
        startDate: record['@_startDate'],
        allKeys: Object.keys(record)
      })
    }

    // Parse SpO2 readings - handle multiple possible type identifiers
    const spo2Types = [
      'HKQuantityTypeIdentifierOxygenSaturation',
      'HKQuantityTypeIdentifierBloodOxygenSaturation', // Potential alternative
      'OxygenSaturation', // Simplified version
      'BloodOxygenSaturation'
    ]

    if (spo2Types.includes(type)) {
      const value = parseFloat(record['@_value'])
      const startDate = new Date(record['@_startDate'])

      // Handle different value formats (0-1 scale vs 0-100 percentage)
      let percentage = value

      // If value is between 0-1, convert to percentage
      if (value <= 1) {
        percentage = value * 100
      }
      // If value is already in percentage format (70-100), use as-is
      else if (value >= 70 && value <= 100) {
        percentage = value
      }
      // If value is out of expected range, skip
      else {
        console.warn(`Unexpected SpO₂ value: ${value}, skipping`)
        continue
      }

      // Validate SpO2 value (70-100%)
      if (percentage >= 70 && percentage <= 100) {
        spo2Readings.push({
          timestamp: startDate,
          value: percentage,
          source: record['@_sourceName'] || 'Unknown'
        })

        // Debug log for first few SpO₂ readings
        if (spo2Readings.length <= 3) {
          console.log(`SpO₂ reading ${spo2Readings.length}: ${percentage}% at ${startDate.toISOString()}`)
        }
      }
    }

    // Parse sleep analysis - handle multiple possible type identifiers
    const sleepTypes = [
      'HKCategoryTypeIdentifierSleepAnalysis',
      'SleepAnalysis', // Simplified version
      'Sleep'
    ]

    if (sleepTypes.includes(type)) {
      const startDate = new Date(record['@_startDate'])
      const endDate = new Date(record['@_endDate'])
      const value = record['@_value']

      const stage: SleepStage['stage'] = mapSleepValue(value)

      sleepStages.push({
        startTime: startDate,
        endTime: endDate,
        stage
      })
    }
  }

  reportProgress(88, '整理和排序資料...')

  // Add a small delay before intensive sorting operations
  await new Promise(resolve => setTimeout(resolve, 10))

  // Sort by timestamp
  spo2Readings.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())

  reportProgress(92, '排序睡眠資料...')
  sleepStages.sort((a, b) => a.startTime.getTime() - b.startTime.getTime())

  // Log summary for debugging
  console.log('Parsing summary:')
  console.log(`- Total records: ${recordArray.length}`)
  console.log(`- SpO₂ records: ${spo2Readings.length}`)
  console.log(`- Sleep records: ${sleepStages.length}`)

  // Show top 10 record types
  const sortedTypes = Object.entries(recordTypeCounts)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 10)
  console.log('Top 10 record types:')
  sortedTypes.forEach(([type, count]) => {
    console.log(`  ${type}: ${count}`)
  })

  if (spo2Readings.length > 0) {
    console.log(`- SpO₂ range: ${Math.min(...spo2Readings.map(r => r.value)).toFixed(1)}% - ${Math.max(...spo2Readings.map(r => r.value)).toFixed(1)}%`)
  }

  reportProgress(95, `Complete! Found ${spo2Readings.length} SpO₂ readings and ${sleepStages.length} sleep records`)

  return { spo2Readings, sleepStages }
}

// Handle ZIP files with international localization support
async function handleZipFile(file: File): Promise<string> {
  reportProgress(5, '解壓縮 ZIP 檔案...')

  const zip = new JSZip()
  const zipContent = await zip.loadAsync(file)

  // Define possible export file names in different locales
  const possibleExportNames = [
    'export.xml',           // English
    '輸出.xml',             // Traditional Chinese
    '导出.xml',             // Simplified Chinese
    'エクスポート.xml',      // Japanese
    '내보내기.xml',          // Korean
    'exportar.xml',         // Spanish/Portuguese
    'exporter.xml',         // French
    'esportazione.xml',     // Italian
    'export.xml',           // German (same as English)
    'экспорт.xml',          // Russian
    'تصدير.xml'             // Arabic
  ]

  // Try to find the export file by known names
  let exportXml = null
  let foundFileName = ''

  for (const fileName of possibleExportNames) {
    exportXml = zipContent.file(fileName)
    if (exportXml) {
      foundFileName = fileName
      break
    }
  }

  // If no known filename found, look for any .xml file in the root directory
  if (!exportXml) {
    const allFiles = Object.keys(zipContent.files)
    const rootXmlFiles = allFiles.filter(fileName =>
      fileName.endsWith('.xml') &&
      !fileName.includes('/') &&
      !fileName.startsWith('.')
    )

    if (rootXmlFiles.length > 0) {
      // Use the first XML file found
      exportXml = zipContent.file(rootXmlFiles[0])
      foundFileName = rootXmlFiles[0]

      // If multiple XML files, prefer the largest one (likely the main export)
      if (rootXmlFiles.length > 1) {
        let largestFile = rootXmlFiles[0]
        let largestSize = 0

        for (const xmlFile of rootXmlFiles) {
          const file = zipContent.file(xmlFile)
          if (file && file._data && file._data.uncompressedSize > largestSize) {
            largestSize = file._data.uncompressedSize
            largestFile = xmlFile
          }
        }

        exportXml = zipContent.file(largestFile)
        foundFileName = largestFile
      }
    }
  }

  if (!exportXml) {
    const availableFiles = Object.keys(zipContent.files)
      .filter(name => !name.endsWith('/'))
      .slice(0, 10) // Show first 10 files
      .join(', ')

    throw new Error(
      `ZIP 檔案中找不到有效的 Apple Health 匯出檔案。\n` +
      `尋找的檔案名稱: ${possibleExportNames.slice(0, 5).join(', ')} 等\n` +
      `檔案中包含: ${availableFiles}${Object.keys(zipContent.files).length > 10 ? '...' : ''}\n` +
      `請確認這是從 Apple Health App 匯出的完整資料檔案。`
    )
  }

  reportProgress(10, `找到健康資料檔案: ${foundFileName}，開始讀取...`)
  console.log(`找到健康資料檔案: ${foundFileName}`)

  const xmlContent = await exportXml.async('text')
  reportProgress(15, '檔案讀取完成，準備解析...')
  return xmlContent
}

// Stream parse large files to extract only SpO2 and sleep data
async function streamParseHealthKitXML(file: File): Promise<{
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
}> {
  const chunkSize = 5 * 1024 * 1024 // 5MB chunks
  let offset = 0
  let buffer = ''
  let versionDetected = false
  let exportVersion: number | null = null

  const spo2Readings: SpO2Reading[] = []
  const sleepStages: SleepStage[] = []

  // SpO2 and sleep record type identifiers
  const spo2Types = [
    'HKQuantityTypeIdentifierOxygenSaturation',
    'HKQuantityTypeIdentifierBloodOxygenSaturation'
  ]

  const sleepTypes = [
    'HKCategoryTypeIdentifierSleepAnalysis'
  ]

  reportProgress(10, '開始串流解析大型檔案...')

  while (offset < file.size) {
    const chunk = file.slice(offset, offset + chunkSize)
    const chunkText = await chunk.text()
    buffer += chunkText

    // Detect version if not already found
    if (!versionDetected) {
      const versionMatch = buffer.match(/<!-- HealthKit Export Version: (\d+) -->/)
      if (versionMatch) {
        exportVersion = parseInt(versionMatch[1])
        console.log('Detected HealthKit Export Version:', exportVersion)
        versionDetected = true
      }
    }

    // Process complete Record elements in buffer
    let recordMatch
    const recordRegex = /<Record[^>]*type="([^"]*)"[^>]*>/g

    while ((recordMatch = recordRegex.exec(buffer)) !== null) {
      const recordType = recordMatch[1]
      const recordStart = recordMatch.index

      // Find the end of this record
      const recordEndMatch = buffer.indexOf('>', recordStart)
      if (recordEndMatch === -1) break // Incomplete record, wait for more data

      const recordXml = buffer.substring(recordStart, recordEndMatch + 1)

      // Parse record attributes
      const valueMatch = recordXml.match(/value="([^"]*)"/)
      const startDateMatch = recordXml.match(/startDate="([^"]*)"/)
      const sourceMatch = recordXml.match(/sourceName="([^"]*)"/)

      if (valueMatch && startDateMatch) {
        const value = parseFloat(valueMatch[1])
        const startDate = new Date(startDateMatch[1])
        const source = sourceMatch ? sourceMatch[1] : 'Unknown'

        // Process SpO2 records
        if (spo2Types.includes(recordType)) {
          let percentage = value
          if (value <= 1) {
            percentage = value * 100
          } else if (value >= 70 && value <= 100) {
            percentage = value
          } else {
            continue // Skip invalid values
          }

          if (percentage >= 70 && percentage <= 100) {
            spo2Readings.push({
              timestamp: startDate,
              value: percentage,
              source
            })
          }
        }

        // Process sleep records
        if (sleepTypes.includes(recordType)) {
          const endDateMatch = recordXml.match(/endDate="([^"]*)"/)
          if (endDateMatch) {
            const endDate = new Date(endDateMatch[1])
            const stage = mapSleepValue(valueMatch ? valueMatch[1] : '')
            sleepStages.push({
              startTime: startDate,
              endTime: endDate,
              stage
            })
          }
        }
      }
    }

    // Keep only the last part of buffer that might contain incomplete records
    const lastRecordStart = buffer.lastIndexOf('<Record')
    if (lastRecordStart > 0) {
      buffer = buffer.substring(lastRecordStart)
    }

    offset += chunkSize
    const progress = Math.min(90, 10 + (offset / file.size) * 80)
    reportProgress(progress, `Parsing: ${(offset / 1024 / 1024).toFixed(1)}MB / ${(file.size / 1024 / 1024).toFixed(1)}MB`)
  }

  console.log(`Stream parsing complete. SpO2: ${spo2Readings.length}, Sleep: ${sleepStages.length}`)
  return { spo2Readings, sleepStages }
}

// Handle CSV files (basic implementation)
async function handleCSVFile(file: File): Promise<{
  spo2Readings: SpO2Reading[]
  sleepStages: SleepStage[]
}> {
  const text = await file.text()
  const lines = text.split('\n')

  // This is a simplified CSV parser
  // In a real implementation, you'd need to handle different CSV formats
  const spo2Readings: SpO2Reading[] = []
  const sleepStages: SleepStage[] = []

  // Basic CSV parsing logic would go here
  // For now, return empty arrays

  return { spo2Readings, sleepStages }
}

// Main message handler
self.onmessage = async (e) => {
  const { file } = e.data

  try {
    reportProgress(0)

    let xmlContent: string
    let spo2Readings: SpO2Reading[]
    let sleepStages: SleepStage[]

    if (file.name.endsWith('.zip')) {
      xmlContent = await handleZipFile(file)
      const parsed = await parseHealthKitXML(xmlContent)
      spo2Readings = parsed.spo2Readings
      sleepStages = parsed.sleepStages
    } else if (file.name.endsWith('.xml')) {
      const fileSizeMB = file.size / 1024 / 1024
      reportProgress(5, `處理 XML 檔案 (${fileSizeMB.toFixed(1)} MB)...`)

      try {
        // For large files (>100MB), use streaming parser to avoid memory issues
        if (fileSizeMB > 100) {
          console.log('Large file detected, using streaming parser...')
          const parsed = await streamParseHealthKitXML(file)
          spo2Readings = parsed.spo2Readings
          sleepStages = parsed.sleepStages
        } else {
          xmlContent = await file.text()
          console.log(`Successfully read XML file, length: ${xmlContent.length}`)

          if (!xmlContent || xmlContent.length === 0) {
            throw new Error('檔案內容為空或讀取失敗')
          }

          const parsed = await parseHealthKitXML(xmlContent)
          spo2Readings = parsed.spo2Readings
          sleepStages = parsed.sleepStages
        }
      } catch (error) {
        console.error('Error processing XML file:', error)
        throw new Error(`處理 XML 檔案失敗: ${error instanceof Error ? error.message : '未知錯誤'}`)
      }
    } else if (file.name.endsWith('.csv')) {
      const parsed = await handleCSVFile(file)
      spo2Readings = parsed.spo2Readings
      sleepStages = parsed.sleepStages
    } else {
      throw new Error('不支援的檔案格式')
    }

    // Validate that we have data
    if (spo2Readings.length === 0) {
      throw new Error('檔案中找不到血氧資料，請確認您的 Apple Watch 有記錄血氧數據')
    }

    if (sleepStages.length === 0) {
      console.warn('檔案中找不到睡眠資料')
    }

    reportProgress(98, '準備生成分析結果...')

    // Add a small delay to allow UI to show the final stage
    await new Promise(resolve => setTimeout(resolve, 100))

    reportProgress(100, 'Analysis complete')

    // Return processed data
    reportSuccess({
      spo2Readings,
      sleepStages,
      summary: {
        totalSpO2Readings: spo2Readings.length,
        totalSleepStages: sleepStages.length,
        dateRange: {
          start: spo2Readings[0]?.timestamp,
          end: spo2Readings[spo2Readings.length - 1]?.timestamp
        }
      }
    })

  } catch (error) {
    console.error('Worker error:', error)
    reportError(error instanceof Error ? error.message : '處理檔案時發生未知錯誤')
  }
}
