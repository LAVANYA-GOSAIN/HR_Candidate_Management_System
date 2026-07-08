import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import {
  LogOut,
  User,
  FileText,
  Clock,
  AlertCircle,
  LayoutDashboard,
  FileCheck,
  CreditCard,
  BookOpen,
  Upload,
  Eye,
  CheckCircle2,
  ImageIcon,
  Globe,
  Trash2
} from 'lucide-react'

import { validateProfilePhoto } from '../services/profilePhotoValidation'
import { DocumentPreviewModal } from './DocumentPreviewModal'

interface CandidateRecord {
  id: string
  first_name: string
  middle_name?: string
  last_name: string
  email: string
  status: string
  candidate_code: string
}

interface UploadedDocDetails {
  id: string
  file_name: string
  uploaded_at: string
  ai_status: string
  verification_status: string
  validation_result: any
  download_url: string | null
}

interface StagingFile {
  file: File
  previewUrl: string
  success: string | null
}

const MULTI_DOCUMENT_TYPES = [
  'CERTIFICATE',
  'INTERNSHIP_CERTIFICATE',
  'TRAINING_CERTIFICATE',
  'OTHER_DOCUMENT'
]

export function CandidateDocuments() {
  const navigate = useNavigate()
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [loading, setLoading] = useState(true)
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Document management states
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, UploadedDocDetails | UploadedDocDetails[]>>({})
  const [currentUploadType, setCurrentUploadType] = useState<string | null>(null)
  const [uploadingType, setUploadingType] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null)
  const [validatingPhoto, setValidatingPhoto] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null)

  // Staging state for Passport & PAN uploads
  const [stagingFiles, setStagingFiles] = useState<Record<string, StagingFile>>({})

  // Track which guidelines are expanded
  const [expandedGuidelines, setExpandedGuidelines] = useState<Record<string, boolean>>({})

  const toggleGuidelines = (docKey: string) => {
    setExpandedGuidelines((prev) => ({
      ...prev,
      [docKey]: !prev[docKey]
    }))
  }

  useEffect(() => {
    return () => {
      // Clean up staged preview URLs on unmount
      Object.values(stagingFiles).forEach((staged) => {
        if (staged.previewUrl) {
          URL.revokeObjectURL(staged.previewUrl)
        }
      })
    }
  }, [stagingFiles])

  const fetchDocs = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const docsResponse = await fetch(`${backendUrl}/api/candidate/documents`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const docsResult = await docsResponse.json()

      if (docsResponse.ok && docsResult.success && docsResult.documents) {
        const docsMap: Record<string, UploadedDocDetails | UploadedDocDetails[]> = {}
        docsResult.documents.forEach((d: any) => {
          const docDetail: UploadedDocDetails = {
            id: d.id,
            file_name: d.file_name,
            uploaded_at: d.uploaded_at,
            ai_status: d.ai_status || 'PENDING',
            verification_status: d.verification_status || 'PENDING',
            validation_result: d.validation_result,
            download_url: d.download_url
          }

          if (MULTI_DOCUMENT_TYPES.includes(d.document_type)) {
            if (!docsMap[d.document_type]) {
              docsMap[d.document_type] = []
            }
            (docsMap[d.document_type] as UploadedDocDetails[]).push(docDetail)
          } else {
            docsMap[d.document_type] = docDetail
          }
        })

        // Sort every multi-document array by uploaded_at DESC (newest first)
        MULTI_DOCUMENT_TYPES.forEach((type) => {
          if (docsMap[type] && Array.isArray(docsMap[type])) {
            (docsMap[type] as UploadedDocDetails[]).sort(
              (a, b) => new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
            )
          }
        })

        setUploadedDocs(docsMap)
      } else {
        console.error('Failed to fetch documents via API:', docsResult.error)
      }
    } catch (err: any) {
      console.error('Error fetching documents:', err)
    }
  }

  // Fetch candidate profile and uploaded documents on mount
  useEffect(() => {
    const fetchProfileAndDocs = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token

        if (!token) {
          setFetchError('Authentication session not found. Please log in again.')
          setLoading(false)
          return
        }

        // Fetch profile
        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
        const response = await fetch(`${backendUrl}/api/candidate/profile`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })

        const candidateData = await response.json()

        if (!response.ok) {
          throw new Error(candidateData.error || 'Failed to fetch candidate profile.')
        }

        setCandidate(candidateData)

        // Fetch candidate's active documents via backend API
        await fetchDocs()
      } catch (err: any) {
        console.error('Initialization error:', err)
        setFetchError(err.message || 'Failed to retrieve candidate information.')
      } finally {
        setLoading(false)
      }
    }

    fetchProfileAndDocs()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  // Trigger hidden file picker
  const triggerFileInput = (docType: string) => {
    const isMulti = MULTI_DOCUMENT_TYPES.includes(docType)
    if (!isMulti && uploadedDocs[docType]) {
      const proceed = window.confirm("Replacing this document will permanently remove the currently active document. Continue?");
      if (!proceed) return;
    }
    setCurrentUploadType(docType)
    setUploadError(null)
    setUploadSuccess(null)
    const fileInput = document.getElementById('generic-file-input') as HTMLInputElement
    if (fileInput) {
      fileInput.value = '' // Clear previous selection
      fileInput.click()
    }
  }

  // Handle file upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const docType = currentUploadType

    if (!file || !docType) return

    // Special intercept for Passport & PAN validation and staging
    if (docType === 'PASSPORT' || docType === 'PAN_CARD') {
      setUploadError(null)
      setUploadSuccess(null)

      // 1. File type validation (JPG, JPEG, PNG)
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png']
      const fileExt = file.name.split('.').pop()?.toLowerCase()
      const isAllowedType = allowedTypes.includes(file.type) || ['jpg', 'jpeg', 'png'].includes(fileExt || '')

      if (!isAllowedType) {
        setUploadError('Unsupported file type. Only JPG, JPEG, and PNG images are allowed.')
        e.target.value = ''
        return
      }

      // 2. File size validation (Maximum 10 MB)
      const maxSizeBytes = 10 * 1024 * 1024
      if (file.size > maxSizeBytes) {
        setUploadError('File size exceeds the 10 MB limit. Please upload a smaller image.')
        e.target.value = ''
        return
      }

      // 3. Resolution validation (Minimum 1000 x 700 pixels)
      const tempUrl = URL.createObjectURL(file)
      const img = new Image()
      img.src = tempUrl
      img.onload = () => {
        const width = img.width
        const height = img.height
        URL.revokeObjectURL(tempUrl) // clean up temporary preview url

        if (width < 1000 || height < 700) {
          // Reject the image and display the exact requested message:
          // ❌ Image resolution is too low.
          // Please upload a higher quality document.
          // Do not allow the image into the staging state.
          setUploadError('❌ Image resolution is too low.\nPlease upload a higher quality document.')
        } else {
          // All validations passed! Set staging files and preview
          setStagingFiles((prev) => {
            // Revoke any previous staging preview for this docType
            if (prev[docType]?.previewUrl) {
              URL.revokeObjectURL(prev[docType].previewUrl)
            }
            return {
              ...prev,
              [docType]: {
                file,
                previewUrl: URL.createObjectURL(file),
                success: 'File validated successfully. Ready for upload.'
              }
            }
          })
        }
      }
      img.onerror = () => {
        URL.revokeObjectURL(tempUrl)
        setUploadError('Failed to read image dimensions. Please try again with a valid image.')
      }

      e.target.value = ''
      return
    }

    setUploadingType(docType)
    setUploadError(null)
    setUploadSuccess(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) {
        throw new Error('Your session has expired. Please log in again.')
      }

      // Prepare payload
      const formData = new FormData()
      formData.append('file', file)
      formData.append('document_type', docType)

      if (docType === 'PROFILE_PHOTO') {
        setValidatingPhoto(true)
        try {
          const validation = await validateProfilePhoto(file)
          if (!validation.faceDetected) {
            if (validation.faceCount === 0) {
              throw new Error('Face validation failed: No face detected in the photo. Please select a clear profile photo.')
            } else {
              throw new Error(`Face validation failed: Multiple faces (${validation.faceCount}) detected. Please select a photo containing only yourself.`)
            }
          }
          if (validation.imageQuality === 'LOW') {
            throw new Error('Face validation failed: Face features are not clearly visible. Please select a clearer, higher-quality photo.')
          }
          formData.append('validation_result', JSON.stringify(validation))
        } finally {
          setValidatingPhoto(false)
        }
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      console.log('>>> [FRONTEND DOCUMENT UPLOAD] Sending request...')
      console.log('API URL:', `${backendUrl}/api/candidate/document-upload`)
      console.log('document_type:', docType)
      console.log('selected file name:', file.name)

      const response = await fetch(`${backendUrl}/api/candidate/document-upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed upload.')
      }

      // Update state with newly uploaded document details
      setUploadedDocs((prev) => ({
        ...prev,
        [docType]: {
          id: data.document.id,
          file_name: data.document.file_name,
          uploaded_at: data.document.uploaded_at,
          ai_status: data.document.ai_status || 'PENDING',
          verification_status: data.document.verification_status || 'PENDING',
          validation_result: data.document.validation_result || null,
          download_url: data.document.download_url
        }
      }))

      setUploadSuccess(`Successfully uploaded ${file.name}!`)
      await fetchDocs()
    } catch (err: any) {
      console.error('File upload error:', err)
      setUploadError(err.message || 'Failed upload.')
    } finally {
      setUploadingType(null)
      setCurrentUploadType(null)
    }
  }

  const handleConfirmUpload = async (docType: string) => {
    const staged = stagingFiles[docType]
    if (!staged) return

    setUploadingType(docType)
    setUploadError(null)
    setUploadSuccess(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) {
        throw new Error('Your session has expired. Please log in again.')
      }

      // Prepare payload
      const formData = new FormData()
      formData.append('file', staged.file)
      formData.append('document_type', docType)

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      console.log('>>> [FRONTEND DOCUMENT UPLOAD - STAGED] Sending request...')
      console.log('API URL:', `${backendUrl}/api/candidate/document-upload`)
      console.log('document_type:', docType)
      console.log('selected file name:', staged.file.name)

      const response = await fetch(`${backendUrl}/api/candidate/document-upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed upload.')
      }

      // Update state with newly uploaded document details
      setUploadedDocs((prev) => ({
        ...prev,
        [docType]: {
          id: data.document.id,
          file_name: data.document.file_name,
          uploaded_at: data.document.uploaded_at,
          ai_status: data.document.ai_status || 'PENDING',
          verification_status: data.document.verification_status || 'PENDING',
          validation_result: data.document.validation_result || null,
          download_url: data.document.download_url
        }
      }))

      // Revoke preview URL to avoid memory leak
      if (staged.previewUrl) {
        URL.revokeObjectURL(staged.previewUrl)
      }

      // Clear staging for this doc type
      setStagingFiles((prev) => {
        const next = { ...prev }
        delete next[docType]
        return next
      })

      setUploadSuccess('✓ Document uploaded successfully.')
      await fetchDocs()
    } catch (err: any) {
      console.error('File upload error:', err)
      setUploadError(err.message || 'Failed upload.')
    } finally {
      setUploadingType(null)
      setCurrentUploadType(null)
    }
  }

  const handleCancelStaging = (docType: string) => {
    const staged = stagingFiles[docType]
    if (staged?.previewUrl) {
      URL.revokeObjectURL(staged.previewUrl)
    }
    setStagingFiles((prev) => {
      const next = { ...prev }
      delete next[docType]
      return next
    })
    setUploadError('Upload cancelled.')
    setUploadSuccess(null)
  }

  const handleDelete = async (docId: string, docType: string) => {
    if (!window.confirm("Are you sure you want to delete this document?")) {
      return
    }

    setUploadError(null)
    setUploadSuccess(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) {
        throw new Error('Your session has expired. Please log in again.')
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/document/${docId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete document.')
      }

      // Remove the deleted document from the local state
      setUploadedDocs((prev) => {
        const next = { ...prev }
        const val = prev[docType]
        if (Array.isArray(val)) {
          next[docType] = val.filter((d) => d.id !== docId)
        } else {
          delete next[docType]
        }
        return next
      })

      setUploadSuccess('Document deleted successfully.')
      await fetchDocs()
    } catch (err: any) {
      console.error('File deletion error:', err)
      setUploadError(err.message || 'An error occurred during file deletion.')
    }
  }



  const formatUploadDate = (dateStr: string) => {
    const date = new Date(dateStr)
    const day = date.getDate()
    const month = date.toLocaleDateString('en-US', { month: 'short' })
    const year = date.getFullYear()
    return `${day} ${month} ${year}`
  }

  const getMultiHeaderLabel = (key: string) => {
    switch (key) {
      case 'CERTIFICATE':
        return 'CERTIFICATES'
      case 'INTERNSHIP_CERTIFICATE':
        return 'INTERNSHIP CERTIFICATES'
      case 'TRAINING_CERTIFICATE':
        return 'TRAINING CERTIFICATES'
      case 'OTHER_DOCUMENT':
        return 'OTHER DOCUMENTS'
      default:
        return key.replace('_', ' ')
    }
  }

  const getAddButtonText = (key: string) => {
    switch (key) {
      case 'CERTIFICATE':
        return 'certificate'
      case 'INTERNSHIP_CERTIFICATE':
        return 'internship certificate'
      case 'TRAINING_CERTIFICATE':
        return 'training certificate'
      case 'OTHER_DOCUMENT':
        return 'other document'
      default:
        return 'document'
    }
  }



  const getDocIcon = (type: string) => {
    switch (type) {
      case 'PROFILE_PHOTO':
        return <ImageIcon size={20} style={{ color: '#4F5BD5' }} />
      case 'PASSPORT':
        return <Globe size={20} style={{ color: '#4F5BD5' }} />
      case 'PAN_CARD':
        return <CreditCard size={20} style={{ color: '#4F5BD5' }} />
      case 'ACADEMIC_TRANSCRIPT':
        return <BookOpen size={20} style={{ color: '#4F5BD5' }} />
      default:
        return <FileText size={20} style={{ color: '#4F5BD5' }} />
    }
  }

  const renderStatusBadge = (status: string) => {
    const normalized = status?.toUpperCase() || 'PENDING'
    switch (normalized) {
      case 'VERIFIED':
        return (
          <span style={styles.verifiedBadge}>
            <CheckCircle2 size={10} />
            VERIFIED
          </span>
        )
      case 'REJECTED':
        return (
          <span style={styles.rejectedBadge}>
            <AlertCircle size={10} />
            REJECTED
          </span>
        )
      default:
        return (
          <span style={styles.pendingBadge}>
            <span style={styles.pendingDot}></span>
            PENDING
          </span>
        )
    }
  }

  // Loading Screen
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Loading verification center...</p>
      </div>
    )
  }

  // Error Screen
  if (fetchError || !candidate) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <AlertCircle size={48} style={styles.errorIcon} />
          <h2 style={styles.errorTitle}>Account Setup Issue</h2>
          <p style={styles.errorCardText}>{fetchError || 'Candidate profile not found.'}</p>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    )
  }

  const candidateName = [candidate.first_name, candidate.last_name].filter(Boolean).join(' ')

  const docCategories = [
    {
      title: 'Identity Documents',
      subtitle: 'Official government-issued identity documents for verification.',
      items: [
        { name: 'Profile Photo', key: 'PROFILE_PHOTO' },
        { name: 'Passport', key: 'PASSPORT' },
        { name: 'PAN Card', key: 'PAN_CARD' },
        { name: 'Other ID Proof', key: 'OTHER_ID_PROOF' }
      ]
    },
    {
      title: 'Academic Documents',
      subtitle: 'Educational certificates and academic transcripts.',
      items: [
        { name: 'Academic Transcript', key: 'ACADEMIC_TRANSCRIPT' },
        { name: 'Certificates', key: 'CERTIFICATE' }
      ]
    },
    {
      title: 'Additional Documents',
      subtitle: 'Optional supporting professional documentation.',
      items: [
        { name: 'Internship Certificate', key: 'INTERNSHIP_CERTIFICATE' },
        { name: 'Training Certificate', key: 'TRAINING_CERTIFICATE' },
        { name: 'Other Documents', key: 'OTHER_DOCUMENT' }
      ]
    }
  ]

  return (
    <div className="dashboard-layout" style={styles.container}>
      {/* Hidden File Input */}
      <input
        type="file"
        id="generic-file-input"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {/* Left Sidebar Panel */}
      <aside style={styles.sidebar}>
        <div style={styles.sidebarBrand}>
          <div style={styles.avatar}>
            {candidate.first_name[0]}
            {candidate.last_name[0]}
          </div>
          <div>
            <h1 style={styles.sidebarTitle}>Candidate Portal</h1>
            <p style={styles.sidebarSubtitle}>{candidateName}</p>
          </div>
        </div>

        <nav style={styles.navGroup}>
          <div 
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'dashboard' } })} 
            style={styles.navLink} 
            className="nav-link-hover"
            title="Dashboard Overview"
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/profile')} 
            style={styles.navLink} 
            className="nav-link-hover"
            title="Complete Profile"
          >
            <User size={18} />
            <span>Complete Profile</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'documents' } })} 
            style={styles.navLink} 
            className="nav-link-hover"
            title="Resume"
          >
            <FileText size={18} />
            <span>Resume</span>
          </div>

          <div style={styles.navLinkActive} title="Documents & Verification">
            <FileCheck size={18} />
            <span>Documents & Verification</span>
          </div>

          <div style={styles.navLinkDisabled} title="Application Status (Coming Soon)">
            <Clock size={18} />
            <span>Status Audit</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>
        </nav>
      </aside>

      {/* Right Content Panel */}
      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <h2 style={styles.welcomeText}>Documents & Verification</h2>
            <p style={styles.headerSubtitle}>Upload and manage your credentials for identity verification and recruitment onboarding.</p>
          </div>
          <button onClick={handleLogout} style={styles.logoutBtnHeader}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </header>

        {uploadSuccess && (
          <div style={styles.successBanner}>
            <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
            <span>{uploadSuccess}</span>
          </div>
        )}

        {uploadError && (
          <div style={styles.errorBanner}>
            <AlertCircle size={20} style={{ flexShrink: 0 }} />
            <span>{uploadError}</span>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {docCategories.map((category) => (
            <div key={category.title} style={styles.card}>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '16px' }}>
                <h3 style={styles.categoryTitle}>{category.title}</h3>
                <p style={styles.categorySubtitle}>{category.subtitle}</p>
              </div>

              <div style={styles.docsList}>
                {category.items.map((doc) => {
                  const uploaded = uploadedDocs[doc.key]
                  const isMulti = MULTI_DOCUMENT_TYPES.includes(doc.key)

                  if (isMulti) {
                    const uploadedList = Array.isArray(uploaded) ? (uploaded as UploadedDocDetails[]) : []
                    const addBtnText = getAddButtonText(doc.key)
                    const headerText = getMultiHeaderLabel(doc.key)

                    const hasUploaded = uploadedList.length > 0

                    return (
                      <div key={doc.key} style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', marginBottom: '16px' }}>
                        {/* Section Header Wrapper with Add Button at Top Right */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '4px' }}>
                          <div style={{ ...styles.subHeaderLabel, marginBottom: 0 }}>
                            {headerText}
                          </div>
                          {hasUploaded && (
                            <button
                              onClick={() => triggerFileInput(doc.key)}
                              disabled={uploadingType !== null}
                              style={uploadingType === doc.key ? styles.disabledBtn : styles.uploadBtnRow}
                              title={`Add ${addBtnText}`}
                            >
                              {uploadingType === doc.key ? (
                                <>
                                  <Loader2 size={12} className="spinner" style={{ color: '#4F5BD5' }} />
                                  <span>Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <span style={{ fontSize: '1.1rem', fontWeight: 'bold', marginRight: '4px' }}>+</span>
                                  <span>Add {addBtnText}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {/* List of Uploaded Document Cards */}
                        {uploadedList.length === 0 ? (
                          <div style={styles.docRow}>
                            <div style={styles.docInfo}>
                              <div style={styles.iconWrapper}>{getDocIcon(doc.key)}</div>
                              <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
                                <span style={styles.docName}>{doc.name}</span>
                                <div style={styles.docStatusWrapper}>
                                  <span style={styles.statusDot}></span>
                                  <span style={styles.statusLabel}>
                                    {uploadingType === doc.key
                                      ? 'Uploading...'
                                      : 'No document uploaded.'}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div style={styles.actionsGroup}>
                              <button
                                onClick={() => triggerFileInput(doc.key)}
                                disabled={uploadingType !== null}
                                style={uploadingType === doc.key ? styles.disabledBtn : styles.uploadBtnRow}
                                title="Upload Document"
                              >
                                {uploadingType === doc.key ? (
                                  <>
                                    <Loader2 size={14} className="spinner" style={{ color: '#4F5BD5' }} />
                                    <span>Uploading...</span>
                                  </>
                                ) : (
                                  <>
                                    <Upload size={14} />
                                    <span>Upload</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          uploadedList.map((item) => {
                            // Strip file extension to display as clean card title
                            const cleanTitle = item.file_name.substring(0, item.file_name.lastIndexOf('.')) || item.file_name
                            return (
                              <div key={item.id} style={styles.docRow}>
                                <div style={styles.docInfo}>
                                  <div style={styles.iconWrapper}>{getDocIcon(doc.key)}</div>
                                  <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
                                    {/* Main title: clean filename */}
                                    <span style={styles.docName}>{cleanTitle}</span>
                                    {/* Subtitle: Uploaded 5 Jul 2026 • Pending */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '0.8rem', color: '#64748b' }}>
                                      <span>Uploaded {formatUploadDate(item.uploaded_at)}</span>
                                      <span style={styles.metaDivider}>•</span>
                                      {renderStatusBadge(item.verification_status)}
                                    </div>
                                    {item.verification_status === 'REJECTED' && item.validation_result?.reason && (
                                      <div style={{ marginTop: '6px', fontSize: '0.8rem', color: '#ef4444', fontWeight: 500 }}>
                                        Rejection Reason: {item.validation_result.reason}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div style={styles.actionsGroup}>
                                  {item.download_url ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setPreviewDoc({ url: item.download_url!, name: item.file_name })}
                                        style={styles.actionBtnOutline}
                                        title="View Document"
                                      >
                                        <Eye size={18} />
                                      </button>
                                    </>
                                  ) : (
                                    <button style={styles.disabledActionBtnOutline} disabled title="Loading download link">
                                      <Eye size={18} />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleDelete(item.id, doc.key)}
                                    style={styles.deleteBtnRow}
                                    title="Delete Document"
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    )
                  }

                  const singleUploaded = !Array.isArray(uploaded) ? (uploaded as UploadedDocDetails | undefined) : undefined
                  const isPassportOrPan = doc.key === 'PASSPORT' || doc.key === 'PAN_CARD'
                  const staged = stagingFiles[doc.key]

                  return (
                    <div key={doc.key} style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', marginBottom: '16px' }}>

                      <div style={styles.docRow}>
                        <div style={styles.docInfo}>
                          <div style={styles.iconWrapper}>{getDocIcon(doc.key)}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
                            <span style={styles.docName}>{doc.name}</span>
                            {singleUploaded ? (
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <div style={styles.docMetaRow}>
                                  <span style={{ fontWeight: 500 }}>
                                    Filename: <span style={{ color: '#0f172a', fontWeight: 600 }}>{singleUploaded.file_name}</span>
                                  </span>
                                  <span style={styles.metaDivider}>•</span>
                                  <span style={{ fontWeight: 500 }}>
                                    Upload Date: <span style={{ color: '#0f172a', fontWeight: 600 }}>{new Date(singleUploaded.uploaded_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                  </span>
                                  <span style={styles.metaDivider}>•</span>
                                  {renderStatusBadge(singleUploaded.verification_status)}
                                </div>
                                {singleUploaded.verification_status === 'REJECTED' && singleUploaded.validation_result?.reason && (
                                  <div style={{ marginTop: '6px', fontSize: '0.8rem', color: '#ef4444', fontWeight: 500 }}>
                                    Rejection Reason: {singleUploaded.validation_result.reason}
                                  </div>
                                )}
                              </div>
                            ) : (
                               <div style={styles.docStatusWrapper}>
                                 <span style={styles.statusDot}></span>
                                 <span style={styles.statusLabel}>
                                   {uploadingType === doc.key && validatingPhoto
                                     ? 'Validating face using AI...'
                                     : 'No document uploaded.'}
                                 </span>
                               </div>
                            )}
                          </div>
                        </div>

                        <div style={styles.actionsGroup}>
                          {singleUploaded ? (
                            <>
                              {singleUploaded.download_url ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc({ url: singleUploaded.download_url!, name: singleUploaded.file_name })}
                                  style={styles.actionBtnOutline}
                                  title="View Document"
                                >
                                  <Eye size={18} />
                                </button>
                              ) : (
                                <button style={styles.disabledActionBtnOutline} disabled title="Loading download link">
                                  <Eye size={18} />
                                </button>
                              )}
                              <button
                                onClick={() => triggerFileInput(doc.key)}
                                disabled={uploadingType !== null || !!staged}
                                style={styles.replaceBtnRow}
                                title="Replace Document"
                              >
                                {uploadingType === doc.key ? (
                                  <Loader2 size={18} className="spinner" style={{ color: '#94a3b8' }} />
                                ) : (
                                  <Upload size={18} />
                                )}
                              </button>
                              <button
                                onClick={() => handleDelete(singleUploaded.id, doc.key)}
                                style={styles.deleteBtnRow}
                                title="Delete Document"
                              >
                                <Trash2 size={18} />
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => triggerFileInput(doc.key)}
                              disabled={uploadingType !== null || !!staged}
                              style={uploadingType === doc.key ? styles.disabledBtn : styles.uploadBtnRow}
                              title="Upload Document"
                            >
                              {uploadingType === doc.key ? (
                                <>
                                  <Loader2 size={14} className="spinner" style={{ color: '#94a3b8' }} />
                                  <span>{validatingPhoto ? 'Validating...' : 'Uploading...'}</span>
                                </>
                              ) : (
                                <>
                                  <Upload size={14} />
                                  <span>Upload</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {/* Guidelines Toggle and Box inside the docRow card */}
                        {isPassportOrPan && !singleUploaded && !staged && (
                          <div style={{ width: '100%', borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', textAlign: 'left' }}>
                            <button
                              type="button"
                              onClick={() => toggleGuidelines(doc.key)}
                              style={styles.toggleGuidelinesBtn}
                            >
                              {expandedGuidelines[doc.key] ? '▲ Hide Upload Guidelines' : '▼ View Upload Guidelines'}
                            </button>
                            {expandedGuidelines[doc.key] && (
                              <div style={{ marginTop: '8px' }}>
                                <DocumentGuidelines docKey={doc.key} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Staging & Preview Area */}
                      {isPassportOrPan && staged && (
                        <div style={styles.stagingArea}>
                          <h4 style={styles.stagingTitle}>Staged File (Ready to Confirm)</h4>
                          
                          <div style={{ textAlign: 'left', marginBottom: '8px' }}>
                            <button
                              type="button"
                              onClick={() => toggleGuidelines(doc.key)}
                              style={styles.toggleGuidelinesBtn}
                            >
                              {expandedGuidelines[doc.key] ? '▲ Hide Upload Guidelines' : '▼ View Upload Guidelines'}
                            </button>
                            {expandedGuidelines[doc.key] && (
                              <DocumentGuidelines docKey={doc.key} />
                            )}
                          </div>

                          {staged.previewUrl && (
                            <div style={styles.previewContainer}>
                              <img src={staged.previewUrl} alt="Preview" style={styles.previewImage} />
                            </div>
                          )}

                          <div style={styles.stagedFileInfo}>
                            <span style={styles.stagedFileName}>{staged.file.name}</span>
                            <span style={styles.stagedFileSize}>({(staged.file.size / (1024 * 1024)).toFixed(2)} MB)</span>
                          </div>

                          {staged.success && (
                            <div style={styles.stagingSuccess}>
                              <CheckCircle2 size={16} />
                              <span>{staged.success}</span>
                            </div>
                          )}

                          <div style={styles.stagingActions}>
                            <button
                              onClick={() => handleConfirmUpload(doc.key)}
                              disabled={uploadingType === doc.key}
                              style={styles.confirmUploadBtn}
                            >
                              {uploadingType === doc.key ? (
                                <>
                                  <Loader2 size={14} className="spinner" style={{ color: '#ffffff' }} />
                                  <span>Uploading...</span>
                                </>
                              ) : (
                                <span>Confirm & Upload</span>
                              )}
                            </button>

                            <button
                              onClick={() => handleCancelStaging(doc.key)}
                              disabled={uploadingType === doc.key}
                              style={styles.cancelStagingBtn}
                            >
                              Cancel / Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </main>

      {previewDoc && (
        <DocumentPreviewModal
          url={previewDoc.url}
          fileName={previewDoc.name}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  )
}

function Loader2({ size, className, style }: { size: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  )
}

function DocumentGuidelines({ docKey }: { docKey: string }) {
  const documentTypeLabel = docKey === 'PASSPORT' ? 'Passport' : 'PAN Card'
  return (
    <div style={styles.guidelinesBox}>
      <div style={styles.guidelinesHeader}>
        <span style={styles.guidelinesHeaderTitle}>Upload Guidelines</span>
      </div>
      <ul style={styles.guidelinesList}>
        <li style={styles.guidelinesItem}>✓ Upload the complete {documentTypeLabel} document.</li>
        <li style={styles.guidelinesItem}>✓ Ensure all four corners of the document are clearly visible.</li>
        <li style={styles.guidelinesItem}>✓ Capture the entire document without cropping any edges.</li>
        <li style={styles.guidelinesItem}>✓ Use good lighting.</li>
        <li style={styles.guidelinesItem}>✓ Avoid glare, reflections, and shadows.</li>
        <li style={styles.guidelinesItem}>✓ Keep the document flat.</li>
        <li style={styles.guidelinesItem}>✓ Ensure the image is clear and not blurry.</li>
      </ul>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    height: '100vh',
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: "'Inter', sans-serif",
  },
  sidebar: {
    width: '280px',
    height: '100vh',
    borderRight: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    padding: '2.5rem 1.5rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    flexShrink: 0,
    boxSizing: 'border-box' as const,
  },
  sidebarBrand: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    textAlign: 'left' as const,
  },
  avatar: {
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    backgroundColor: '#4F5BD5',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '0.9rem',
    color: '#ffffff',
    textTransform: 'uppercase' as const,
  },
  sidebarTitle: {
    fontSize: '1.2rem',
    margin: 0,
    fontWeight: 700,
    fontFamily: "'Fraunces', serif",
    color: '#0f172a',
  },
  sidebarSubtitle: {
    margin: '2px 0 0 0',
    color: '#64748b',
    fontSize: '0.8rem',
    fontWeight: 500,
  },
  navGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    flexGrow: 1,
  },
  navLinkActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: 'rgba(79, 91, 213, 0.08)',
    color: '#4F5BD5',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 600,
    cursor: 'default',
    textAlign: 'left' as const,
  },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    color: '#475569',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'pointer',
    textAlign: 'left' as const,
    transition: 'all 0.2s',
  },
  navLinkDisabled: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    color: '#94a3b8',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'not-allowed',
    position: 'relative' as const,
    textAlign: 'left' as const,
  },
  comingSoonTag: {
    position: 'absolute' as const,
    right: '12px',
    fontSize: '0.65rem',
    fontWeight: 600,
    color: '#94a3b8',
    backgroundColor: '#f1f5f9',
    padding: '2px 6px',
    borderRadius: '8px',
  },
  main: {
    flexGrow: 1,
    padding: '2.5rem 3rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    overflowY: 'auto' as const,
    boxSizing: 'border-box' as const,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '1.5rem',
    boxSizing: 'border-box' as const,
  },
  headerLeft: {
    textAlign: 'left' as const,
  },
  welcomeText: {
    margin: 0,
    fontSize: '1.8rem',
    fontWeight: 700,
    fontFamily: "'Fraunces', serif",
    color: '#0f172a',
  },
  headerSubtitle: {
    margin: '4px 0 0 0',
    color: '#64748b',
    fontSize: '0.9rem',
    lineHeight: '1.4',
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '24px',
    borderRadius: '16px',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
    textAlign: 'left' as const,
  },
  categoryTitle: {
    margin: 0,
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
    textAlign: 'left' as const,
  },
  categorySubtitle: {
    margin: '4px 0 0 0',
    fontSize: '0.85rem',
    color: '#64748b',
    textAlign: 'left' as const,
  },
  docsList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
  },
  docRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    border: '1px solid #f1f5f9',
    borderRadius: '12px',
    backgroundColor: '#f8fafc',
    gap: '16px',
    flexWrap: 'wrap' as const,
  },
  docInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    textAlign: 'left' as const,
  },
  docMetaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap' as const,
    marginTop: '6px',
    fontSize: '0.8rem',
    color: '#64748b',
  },
  metaDivider: {
    color: '#cbd5e1',
    fontWeight: 400,
  },
  iconWrapper: {
    width: '40px',
    height: '40px',
    borderRadius: '8px',
    backgroundColor: 'rgba(79, 91, 213, 0.08)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  docName: {
    fontSize: '0.95rem',
    fontWeight: 600,
    color: '#334155',
  },
  docStatusWrapper: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    marginTop: '4px',
  },
  statusDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: '#94a3b8',
  },
  statusLabel: {
    fontSize: '0.8rem',
    fontWeight: 500,
    color: '#64748b',
  },
  actionsGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  uploadBtnRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    borderRadius: '8px',
    border: '1px solid #4F5BD5',
    backgroundColor: '#ffffff',
    color: '#4F5BD5',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  viewBtnRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #4F5BD5',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'background-color 0.2s',
    boxSizing: 'border-box' as const,
  },
  replaceBtnRow: {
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
    boxSizing: 'border-box' as const,
  },
  disabledBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'not-allowed',
  },
  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: "'Inter', sans-serif",
    gap: '16px',
    padding: '24px',
  },
  loadingText: {
    fontSize: '1rem',
    fontWeight: 500,
    color: '#64748b',
  },
  spinner: {
    color: '#4F5BD5',
  },
  errorContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    padding: '24px',
  },
  errorCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '32px',
    borderRadius: '16px',
    maxWidth: '400px',
    textAlign: 'center' as const,
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05)',
  },
  errorIcon: {
    color: '#ef4444',
    marginBottom: '16px',
    marginInline: 'auto',
  },
  errorTitle: {
    margin: 0,
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  errorCardText: {
    marginTop: '8px',
    fontSize: '0.9rem',
    color: '#64748b',
    lineHeight: '1.5',
  },
  logoutBtn: {
    marginTop: '24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    width: '100%',
    padding: '10px',
    backgroundColor: '#ef4444',
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  successBanner: {
    backgroundColor: '#ecfdf5',
    border: '1px solid #10b981',
    color: '#065f46',
    padding: '16px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    textAlign: 'left' as const,
    marginBottom: '20px',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    border: '1px solid #ef4444',
    color: '#991b1b',
    padding: '16px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    textAlign: 'left' as const,
    marginBottom: '20px',
    whiteSpace: 'pre-line' as const,
  },
  logoutBtnHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#ef4444',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.85rem',
    transition: 'all 0.2s',
  },
  verifiedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '0.7rem',
    fontWeight: 600,
    backgroundColor: '#ecfdf5',
    color: '#10b981',
    border: '1px solid rgba(16, 185, 129, 0.2)'
  },
  rejectedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '0.7rem',
    fontWeight: 600,
    backgroundColor: '#fef2f2',
    color: '#ef4444',
    border: '1px solid rgba(239, 68, 68, 0.2)'
  },
  pendingBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '0.7rem',
    fontWeight: 600,
    backgroundColor: '#fffbeb',
    color: '#d97706',
    border: '1px solid rgba(217, 119, 6, 0.2)'
  },
  pendingDot: {
    width: '5px',
    height: '5px',
    borderRadius: '50%',
    backgroundColor: '#d97706',
    display: 'inline-block'
  },
  disabledEyeBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
    cursor: 'not-allowed',
    boxSizing: 'border-box' as const,
  },
  deleteBtnRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #ef4444',
    backgroundColor: '#ffffff',
    color: '#ef4444',
    cursor: 'pointer',
    transition: 'all 0.2s',
    boxSizing: 'border-box' as const,
  },
  subHeaderLabel: {
    fontSize: '0.75rem',
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    marginBottom: '8px',
    textAlign: 'left' as const,
    fontFamily: "'Inter', sans-serif",
  },

  actionBtnOutline: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#334155',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'all 0.2s',
    boxSizing: 'border-box' as const,
  },
  disabledActionBtnOutline: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
    cursor: 'not-allowed',
    boxSizing: 'border-box' as const,
  },
  guidelinesBox: {
    backgroundColor: '#eff6ff',
    border: '1px solid #bfdbfe',
    borderRadius: '8px',
    padding: '12px 16px',
    marginTop: '8px',
    textAlign: 'left' as const,
  },
  guidelinesHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    marginBottom: '8px',
  },
  guidelinesHeaderTitle: {
    fontWeight: 700,
    fontSize: '0.85rem',
    color: '#1e3a8a',
  },
  guidelinesList: {
    margin: 0,
    paddingLeft: 0,
    listStyleType: 'none',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '4px',
  },
  guidelinesItem: {
    fontSize: '0.8rem',
    color: '#1e40af',
    lineHeight: '1.4',
  },
  stagingArea: {
    border: '1px dashed #4F5BD5',
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '16px',
    marginTop: '12px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '12px',
  },
  stagingTitle: {
    margin: 0,
    fontSize: '0.9rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  previewContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '12px',
    maxHeight: '300px',
    overflow: 'hidden',
  },
  previewImage: {
    maxWidth: '100%',
    maxHeight: '260px',
    objectFit: 'contain' as const,
    borderRadius: '4px',
  },
  stagedFileInfo: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '0.8rem',
    color: '#64748b',
    backgroundColor: '#f8fafc',
    padding: '8px 12px',
    borderRadius: '6px',
    border: '1px solid #f1f5f9',
  },
  stagedFileName: {
    fontWeight: 600,
    color: '#334155',
    wordBreak: 'break-all' as const,
  },
  stagedFileSize: {
    flexShrink: 0,
    fontWeight: 500,
  },
  stagingSuccess: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#f0fdf4',
    border: '1px solid #86efac',
    color: '#15803d',
    padding: '10px 12px',
    borderRadius: '6px',
    fontSize: '0.8rem',
    fontWeight: 500,
  },
  stagingActions: {
    display: 'flex',
    gap: '12px',
    marginTop: '4px',
  },
  confirmUploadBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '8px 16px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'pointer',
    flex: 1,
    transition: 'background-color 0.2s',
  },
  cancelStagingBtn: {
    padding: '8px 16px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#475569',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'pointer',
    flex: 1,
    transition: 'all 0.2s',
  },
  toggleGuidelinesBtn: {
    background: 'none',
    border: 'none',
    color: '#4F5BD5',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'pointer',
    padding: 0,
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    marginTop: '4px',
    textAlign: 'left' as const,
  }
}
