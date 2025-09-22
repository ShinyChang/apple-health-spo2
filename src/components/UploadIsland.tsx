import React, { useState, useCallback } from 'react'
import { Upload, FileText, AlertCircle, CheckCircle, Cpu, Clock } from 'lucide-react'
import { cn, formatFileSize } from '../lib/utils'
import { I18nCtx } from './i18n/LanguageProvider'

interface UploadState {
  isDragOver: boolean
  isProcessing: boolean
  error: string | null
  success: boolean
  file: File | null
  progress: number
  processingStage: string
  memoryWarning: boolean
}

interface UploadIslandProps {
  onFileProcessed?: (data: any) => void
}

export default function UploadIsland({ onFileProcessed }: UploadIslandProps) {
  const { t } = React.useContext(I18nCtx)
  const [state, setState] = useState<UploadState>({
    isDragOver: false,
    isProcessing: false,
    error: null,
    success: false,
    file: null,
    progress: 0,
    processingStage: '',
    memoryWarning: false
  })

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setState(prev => ({ ...prev, isDragOver: true }))
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setState(prev => ({ ...prev, isDragOver: false }))
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setState(prev => ({ ...prev, isDragOver: false }))
    
    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) {
      handleFile(files[0])
    }
  }, [])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      handleFile(files[0])
    }
  }, [])

  const handleFile = useCallback(async (file: File) => {
    // Validate file type
    const validTypes = [
      'application/zip',
      'application/x-zip-compressed',
      'text/xml',
      'application/xml',
      'text/csv'
    ]
    
    const isValidType = validTypes.includes(file.type) || 
                       file.name.endsWith('.zip') || 
                       file.name.endsWith('.xml') || 
                       file.name.endsWith('.csv')

    if (!isValidType) {
      setState(prev => ({
        ...prev,
        error: t('upload.errorInvalidFormat')
      }))
      return
    }

    // Check file size (max 2GB)
    const maxSize = 2 * 1024 * 1024 * 1024 // 2GB
    if (file.size > maxSize) {
      setState(prev => ({
        ...prev,
        error: t('upload.errorFileSize')
      }))
      return
    }

    // Warning for large files (over 1GB)
    const warningSize = 1024 * 1024 * 1024 // 1GB
    const isLargeFile = file.size > warningSize
    if (isLargeFile) {
      console.warn(`大型檔案警告: ${formatFileSize(file.size)} - 處理時間可能較長，請確保有足夠的記憶體`)
    }

    setState(prev => ({
      ...prev,
      file,
      isProcessing: true,
      error: null,
      progress: 0,
      processingStage: t('upload.preparingFile'),
      memoryWarning: isLargeFile
    }))

    try {
      // Create a Web Worker to process the file
      const worker = new Worker(new URL('../workers/parser.worker.ts', import.meta.url), {
        type: 'module'
      })

      worker.onmessage = (e) => {
        const { type, data, progress, error, stage } = e.data

        switch (type) {
          case 'progress':
            setState(prev => {
              const raw = typeof progress === 'number' ? progress : prev.progress
              // Monotonic increasing; freeze visually at 100 when >= 99.5
              let next = Math.max(prev.progress, raw)
              if (next >= 99.5) next = 100
              return {
                ...prev,
                progress: next,
                processingStage: stage || prev.processingStage
              }
            })
            break
          case 'success':
            setState(prev => ({
              ...prev,
              isProcessing: false,
              success: true,
              progress: 100,
              processingStage: t('upload.processingComplete2')
            }))
            onFileProcessed?.(data)
            break
          case 'error':
            setState(prev => ({
              ...prev,
              isProcessing: false,
              error: error || t('upload.errorProcessing'),
              processingStage: ''
            }))
            break
        }
      }

      worker.onerror = () => {
        setState(prev => ({
          ...prev,
          isProcessing: false,
          error: t('upload.errorWorker')
        }))
      }

      // Send file to worker
      worker.postMessage({ file })

    } catch (error) {
      setState(prev => ({
        ...prev,
        isProcessing: false,
        error: t('upload.errorProcessing')
      }))
    }
  }, [onFileProcessed])

  const resetUpload = useCallback(() => {
    setState({
      isDragOver: false,
      isProcessing: false,
      error: null,
      success: false,
      file: null,
      progress: 0,
      processingStage: '',
      memoryWarning: false
    })
  }, [])

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="bg-card text-card-foreground rounded-lg border shadow-sm">
        <div className="p-6">
          <div className="flex items-center space-x-2 mb-4">
            <Upload className="h-5 w-5" />
            <h2 className="text-lg font-semibold">{t('upload.title')}</h2>
          </div>

          {!state.success ? (
            <div
              className={cn(
                "upload-zone",
                state.isDragOver && "dragover",
                state.isProcessing && "pointer-events-none opacity-50"
              )}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="flex flex-col items-center space-y-4">
                <div className="rounded-full bg-primary/10 p-4">
                  <FileText className="h-8 w-8 text-primary" />
                </div>
                
                <div className="text-center">
                  <p className="text-lg font-medium">
                    {t('upload.dragOrClick')}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t('upload.supportedFormats')}
                  </p>
                </div>

                <input
                  type="file"
                  accept=".zip,.xml,.csv"
                  onChange={handleFileInput}
                  className="hidden"
                  id="file-upload"
                  disabled={state.isProcessing}
                />
                <label
                  htmlFor="file-upload"
                  className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 cursor-pointer"
                >
                  {t('upload.selectFile')}
                </label>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-4">
              <div className="rounded-full bg-green-100 p-4 mx-auto w-fit">
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
              <div>
                <p className="text-lg font-medium text-green-600">
                  {t('upload.processingComplete')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t('upload.successMessage')}
                </p>
              </div>
              <button
                onClick={resetUpload}
                className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2"
              >
                {t('upload.uploadOther')}
              </button>
            </div>
          )}

          {state.file && !state.success && (
            <div className="mt-4 p-3 bg-muted rounded-md">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{state.file.name}</span>
                <span className="text-muted-foreground">
                  {formatFileSize(state.file.size)}
                </span>
              </div>
              
              {state.isProcessing && (
                <div className="mt-2 space-y-3">
                  {/* Main progress indicator */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-center space-x-3 mb-3">
                      <div className="animate-spin">
                        <Cpu className="h-5 w-5 text-blue-600" />
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-blue-900">{t('upload.analyzing')}</div>
                        <div className="text-xs text-blue-700">{state.processingStage}</div>
                      </div>
                      <div className="text-sm font-bold text-blue-900">{state.progress.toFixed(1)}%</div>
                    </div>

                    <div className="w-full bg-blue-200 rounded-full h-3 overflow-hidden">
                      <div
                        className={`bg-blue-600 h-3 ${state.progress >= 99.5 ? 'transition-none' : 'transition-all duration-300'} relative overflow-hidden rounded-full`}
                        style={{
                          width: state.progress >= 99.5
                            ? '100%'
                            : `${Math.max(0, Math.min(100, state.progress))}%`,
                          willChange: state.progress >= 99.5 ? undefined : ('width' as const)
                        }}
                      >
                        {state.progress < 99.5 && (
                          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white to-transparent opacity-30 animate-pulse" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* CPU usage warning - show during intensive processing phases */}
                  {(state.progress > 15 && state.progress < 98) ||
                   (state.progress >= 98 && state.processingStage &&
                    (state.processingStage.includes('解析') ||
                     state.processingStage.includes('分析') ||
                     state.processingStage.includes('排序') ||
                     state.processingStage.includes('整理') ||
                     state.processingStage.includes('parsing') ||
                     state.processingStage.includes('analyzing') ||
                     state.processingStage.includes('sorting') ||
                     state.processingStage.includes('organizing'))) && (
                    <div className="flex items-center space-x-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded-lg">
                      <Clock className="h-4 w-4 flex-shrink-0" />
                      <div>
                        <div className="font-medium">{t('upload.cpuWarningTitle')}</div>
                        <div className="text-amber-600 mt-1">
                          {t('upload.cpuWarningText')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Large file warning */}
                  {state.memoryWarning && (
                    <div className="flex items-center space-x-2 text-xs text-orange-700 bg-orange-50 border border-orange-200 p-3 rounded-lg">
                      <AlertCircle className="h-4 w-4 flex-shrink-0" />
                      <div>
                        <div className="font-medium">{t('upload.largeFileTitle')}</div>
                        <div className="text-orange-600 mt-1">
                          {t('upload.largeFileText')}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {state.error && (
            <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
              <div className="flex items-center space-x-2 text-destructive">
                <AlertCircle className="h-4 w-4" />
                <span className="text-sm font-medium">{state.error}</span>
              </div>
            </div>
          )}

          <div className="mt-6 text-xs text-muted-foreground space-y-1">
            <p>{t('upload.supportedFormatsDetail')}</p>
            <p>{t('upload.maxFileSize')}</p>
            <p>{t('upload.largeFileNote')}</p>
            <p>{t('upload.privacyNote')}</p>
            <p>{t('upload.multiLanguageNote')}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
