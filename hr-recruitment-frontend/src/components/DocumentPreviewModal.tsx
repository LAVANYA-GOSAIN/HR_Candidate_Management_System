import { useEffect, useState, useRef } from 'react'
import { X, Download, ZoomIn, ZoomOut, RotateCw, AlertTriangle, Loader2, FileQuestion } from 'lucide-react'

interface DocumentPreviewModalProps {
  url: string
  fileName: string
  mimeType?: string
  onClose: () => void
}

export function DocumentPreviewModal({ url, fileName, mimeType, onClose }: DocumentPreviewModalProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [rotation, setRotation] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const modalRef = useRef<HTMLDivElement>(null)

  // Autodetect document type
  const getDocType = () => {
    if (mimeType) {
      if (mimeType.startsWith('image/')) return 'IMAGE'
      if (mimeType === 'application/pdf') return 'PDF'
    }
    const ext = fileName.split('.').pop()?.toLowerCase()
    if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return 'IMAGE'
    if (ext === 'pdf') return 'PDF'
    return 'UNSUPPORTED'
  }

  const docType = getDocType()

  // Handle ESC key close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Turn off loading for unsupported types
  useEffect(() => {
    if (docType === 'UNSUPPORTED') {
      setLoading(false)
    }
  }, [docType])

  // Backdrop click handler
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
      onClose()
    }
  }

  // Zoom handlers
  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 3))
  const handleZoomOut = () => {
    setZoom((z) => {
      const nextZ = Math.max(z - 0.25, 0.5)
      if (nextZ === 1) setPan({ x: 0, y: 0 })
      return nextZ
    })
  }
  const handleRotate = () => setRotation((r) => r + 90)

  const handleDownloadClick = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const blobUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(blobUrl)
    } catch (err) {
      console.error('Failed to download file via blob:', err)
      // Fallback: open in new tab instead of replacing current app
      window.open(url, '_blank')
    }
  }

  // Image dragging (panning) handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoom <= 1) return
    setIsDragging(true)
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return
    setPan({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    })
  }

  const handleMouseUpOrLeave = () => {
    setIsDragging(false)
  }

  // Touch drag handlers for mobile devices
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (zoom <= 1 || e.touches.length !== 1) return
    setIsDragging(true)
    const touch = e.touches[0]
    dragStart.current = { x: touch.clientX - pan.x, y: touch.clientY - pan.y }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging || e.touches.length !== 1) return
    const touch = e.touches[0]
    setPan({
      x: touch.clientX - dragStart.current.x,
      y: touch.clientY - dragStart.current.y
    })
  }

  return (
    <div style={styles.overlay} onClick={handleBackdropClick}>
      <div style={styles.modal} ref={modalRef}>
        
        {/* Header Section */}
        <header style={styles.header}>
          <div style={styles.titleArea}>
            <span style={styles.fileName}>{fileName}</span>
          </div>
          <div style={styles.headerActions}>
            <a href={url} download={fileName} onClick={handleDownloadClick} style={styles.actionButton} title="Download File">
              <Download size={18} />
            </a>
            <button onClick={onClose} style={styles.closeButton} title="Close Preview">
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Content View Body */}
        <div style={styles.body}>
          {loading && !error && (
            <div style={styles.loadingWrapper}>
              <Loader2 size={36} className="spinner" style={{ color: '#7c3aed' }} />
              <span style={{ fontSize: '0.9rem', color: '#64748b', marginTop: '12px' }}>Loading document...</span>
            </div>
          )}

          {error && (
            <div style={styles.errorWrapper}>
              <AlertTriangle size={48} style={{ color: '#ef4444' }} />
              <h4 style={styles.errorTitle}>Failed to Load Document</h4>
              <p style={styles.errorDesc}>
                The signed URL may have expired or the network request failed. Please close this preview and reopen the document.
              </p>
              <a href={url} download={fileName} onClick={handleDownloadClick} style={styles.downloadBigBtn}>
                <Download size={16} />
                <span>Download File Directly</span>
              </a>
            </div>
          )}

          {!error && (
            <>
              {/* IMAGE TYPE PREVIEW */}
              {docType === 'IMAGE' && (
                <div style={{ display: loading ? 'none' : 'flex', flexDirection: 'column', height: '100%', width: '100%', position: 'relative' }}>
                  {/* Zoom controls */}
                  <div style={styles.zoomControls}>
                    <button onClick={handleZoomIn} style={styles.zoomBtn} title="Zoom In">
                      <ZoomIn size={16} />
                    </button>
                    <button onClick={handleZoomOut} style={styles.zoomBtn} title="Zoom Out">
                      <ZoomOut size={16} />
                    </button>
                    <button onClick={handleRotate} style={styles.zoomBtn} title="Rotate Image">
                      <RotateCw size={16} />
                    </button>
                    <span style={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
                  </div>

                  <div 
                    style={{
                      ...styles.imageContainer,
                      cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default'
                    }}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUpOrLeave}
                    onMouseLeave={handleMouseUpOrLeave}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleMouseUpOrLeave}
                  >
                    <img 
                      src={url} 
                      alt={fileName}
                      onLoad={() => setLoading(false)}
                      onError={() => setError(true)}
                      style={{
                        ...styles.previewImage,
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                      }}
                      draggable={false}
                    />
                  </div>
                </div>
              )}

              {/* PDF TYPE PREVIEW */}
              {docType === 'PDF' && (
                <div style={{ display: loading ? 'none' : 'block', height: '100%', width: '100%' }}>
                  <iframe 
                    src={url} 
                    title={fileName}
                    style={styles.iframe}
                    onLoad={() => setLoading(false)}
                    onError={() => setError(true)}
                  />
                </div>
              )}

              {/* UNSUPPORTED TYPE PREVIEW */}
              {docType === 'UNSUPPORTED' && (
                <div style={styles.unsupportedWrapper}>
                  <FileQuestion size={64} style={{ color: '#64748b', marginBottom: '16px' }} />
                  <h4 style={styles.unsupportedTitle}>Preview Unavailable</h4>
                  <p style={styles.unsupportedDesc}>
                    This file type cannot be previewed directly in the browser. Please download the file to view it.
                  </p>
                  <a href={url} download={fileName} onClick={handleDownloadClick} style={styles.downloadBigBtn}>
                    <Download size={16} />
                    <span>Download {fileName}</span>
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    backdropFilter: 'blur(10px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: '24px',
  },
  modal: {
    width: 'min(980px, 100%)',
    height: 'min(780px, 85vh)',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    display: 'flex',
    flexDirection: 'column' as const,
    overflow: 'hidden',
    boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.1)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 24px',
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
  },
  titleArea: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
    maxWidth: '70%',
  },
  fileName: {
    fontSize: '0.95rem',
    fontWeight: 600,
    color: '#0f172a',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  actionButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#475569',
    cursor: 'pointer',
    transition: 'all 0.2s',
    textDecoration: 'none',
  },
  closeButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    color: '#ef4444',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  body: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    position: 'relative' as const,
    overflow: 'hidden',
  },
  loadingWrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute' as const,
    inset: 0,
    backgroundColor: '#ffffff',
    zIndex: 10,
  },
  errorWrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    padding: '32px',
    textAlign: 'center' as const,
    backgroundColor: '#ffffff',
    width: '100%',
    height: '100%',
  },
  errorTitle: {
    fontSize: '1.2rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: '16px 0 8px 0',
  },
  errorDesc: {
    fontSize: '0.9rem',
    color: '#64748b',
    maxWidth: '380px',
    lineHeight: 1.5,
    margin: '0 0 24px 0',
  },
  downloadBigBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 20px',
    backgroundColor: '#7c3aed',
    color: '#ffffff',
    fontSize: '0.9rem',
    fontWeight: 600,
    borderRadius: '10px',
    textDecoration: 'none',
    boxShadow: '0 4px 6px -1px rgba(124, 58, 237, 0.2)',
    transition: 'all 0.2s',
  },
  zoomControls: {
    position: 'absolute' as const,
    bottom: '24px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    backdropFilter: 'blur(4px)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '12px',
    padding: '6px 12px',
    zIndex: 5,
  },
  zoomBtn: {
    background: 'none',
    border: 'none',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '6px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    '&:hover': {
      backgroundColor: 'rgba(255,255,255,0.1)',
    }
  },
  zoomLabel: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#ffffff',
    marginLeft: '6px',
    minWidth: '36px',
    textAlign: 'center' as const,
  },
  imageContainer: {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative' as const,
  },
  previewImage: {
    maxWidth: '100%',
    maxHeight: '100%',
    objectFit: 'contain' as const,
    transition: 'transform 0.1s ease-out',
    userSelect: 'none' as const,
  },
  iframe: {
    border: 'none',
    width: '100%',
    height: '100%',
    backgroundColor: '#ffffff',
  },
  unsupportedWrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    padding: '32px',
    textAlign: 'center' as const,
    backgroundColor: '#ffffff',
    width: '100%',
    height: '100%',
  },
  unsupportedTitle: {
    fontSize: '1.2rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: '0 0 8px 0',
  },
  unsupportedDesc: {
    fontSize: '0.9rem',
    color: '#64748b',
    maxWidth: '380px',
    lineHeight: 1.5,
    margin: '0 0 24px 0',
  }
}
