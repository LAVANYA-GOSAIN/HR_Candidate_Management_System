import { useEffect, useState, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import {
  LogOut,
  User,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
  LayoutDashboard,
  Upload,
  Download,
  Trash2,
  FileDown,
  Eye,
  X,
  FileCheck,
  ArrowRight
} from 'lucide-react'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'

const SAMPLE_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'C++', 'C#',
  'SQL', 'PostgreSQL', 'MongoDB', 'Docker', 'Kubernetes', 'AWS', 'Git',
  'HTML5', 'CSS3', 'TailwindCSS', 'Redux', 'Express.js', 'Next.js',
  'Project Management', 'Agile Methodologies', 'Scrum', 'System Design',
  'Data Structures', 'Algorithms', 'Machine Learning', 'Data Analysis'
]

interface CandidateRecord {
  id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  dob?: string
  gender?: string
  address?: string
  nationality?: string
  marital_status?: string
  status: string
  candidate_code: string
}

const generateUUID = () => {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};


export function CandidateDashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [loading, setLoading] = useState(true)
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'dashboard' | 'documents'>('dashboard')
  const [resume, setResume] = useState<any | null>(null)
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [docs, setDocs] = useState<any[]>([])

  // Resume Mode Switch ('upload' or 'builder')
  const [resumeMode, setResumeMode] = useState<'upload' | 'builder'>('upload')
  const [showPreview, setShowPreview] = useState(false)
  const [activeBuilderSection, setActiveBuilderSection] = useState('personal')

  // Personal Info Form State
  const [builderPersonalInfo, setBuilderPersonalInfo] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    email: '',
    phone: '',
    address: ''
  })

  // Professional Summary Form State
  const [builderSummary, setBuilderSummary] = useState('')

  // Skills Form State
  const [builderSkills, setBuilderSkills] = useState<string[]>([])
  const [skillInput, setSkillInput] = useState('')

  // Projects Form State
  const [builderProjects, setBuilderProjects] = useState<any[]>([])
  const [projTitle, setProjTitle] = useState('')
  const [projDesc, setProjDesc] = useState('')
  const [projTech, setProjTech] = useState('')
  const [projDuration, setProjDuration] = useState('')
  const [editingProjIndex, setEditingProjIndex] = useState<number | null>(null)

  // Education Form State
  const [builderEducation, setBuilderEducation] = useState<any[]>([])
  const [eduQual, setEduQual] = useState('')
  const [eduSchool, setEduSchool] = useState('')
  const [eduUniv, setEduUniv] = useState('')
  const [eduYear, setEduYear] = useState('')
  const [eduPct, setEduPct] = useState('')
  const [editingEduId, setEditingEduId] = useState<string | null>(null)

  // Experience Form State
  const [builderExperience, setBuilderExperience] = useState<any[]>([])
  const [expCompany, setExpCompany] = useState('')
  const [expRole, setExpRole] = useState('')
  const [expStart, setExpStart] = useState('')
  const [expEnd, setExpEnd] = useState('')
  const [expCurrent, setExpCurrent] = useState(false)
  const [expResp, setExpResp] = useState('')
  const [editingExpId, setEditingExpId] = useState<string | null>(null)

  const [savingBuilder, setSavingBuilder] = useState(false)
  const [generatingPdf, setGeneratingPdf] = useState(false)

  // Initialization state flag for Resume Builder
  const [resumeBuilderInitialized, setResumeBuilderInitialized] = useState(false)

  // Target refs for all Resume Builder states
  const summaryRef = useRef(builderSummary)
  const skillsRef = useRef(builderSkills)
  const projectsRef = useRef(builderProjects)
  const educationRef = useRef(builderEducation)
  const experienceRef = useRef(builderExperience)

  // Keep refs synchronized with states
  useEffect(() => { summaryRef.current = builderSummary }, [builderSummary])
  useEffect(() => { skillsRef.current = builderSkills }, [builderSkills])
  useEffect(() => { projectsRef.current = builderProjects }, [builderProjects])
  useEffect(() => { educationRef.current = builderEducation }, [builderEducation])
  useEffect(() => { experienceRef.current = builderExperience }, [builderExperience])

  // Listen to route transition state for tab changes (e.g. from Profile page)
  useEffect(() => {
    if (location.state?.activeTab) {
      setActiveTab(location.state.activeTab)
    }
  }, [location.state])

  // Intersection Observer for Resume Builder Scroll Spy
  useEffect(() => {
    if (activeTab !== 'documents' || resumeMode !== 'builder') return

    const sections = ['personal', 'summary', 'skills', 'projects', 'education', 'experience']
    const observerOptions = {
      root: null,
      rootMargin: '-20% 0px -65% 0px',
      threshold: 0
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const sectionId = entry.target.id.replace('builder-section-', '')
          setActiveBuilderSection(sectionId)
        }
      })
    }, observerOptions)

    sections.forEach((sec) => {
      const el = document.getElementById(`builder-section-${sec}`)
      if (el) observer.observe(el)
    })

    return () => {
      observer.disconnect()
    }
  }, [activeTab, resumeMode])

  // Fetch candidate details on mount
  useEffect(() => {
    const fetchCandidateData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token

        if (!token) {
          setError('Authentication session not found. Please log in again.')
          setLoading(false)
          return
        }

        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
        const response = await fetch(`${backendUrl}/api/candidate/profile`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || 'Failed to retrieve candidate information.')
        }

        setCandidate(data)

        try {
          const docsRes = await fetch(`${backendUrl}/api/candidate/documents`, {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          })
          const docsData = await docsRes.json()
          if (docsRes.ok && docsData.success) {
            setDocs(docsData.documents || [])
          }
        } catch (docsErr) {
          console.error('Error fetching documents for completeness:', docsErr)
        }
      } catch (err: any) {
        console.error('Error fetching candidate:', err)
        setError(err.message || 'Failed to retrieve candidate information.')
      } finally {
        setLoading(false)
      }
    }

    fetchCandidateData()
  }, [])

  const handleLogout = async () => {
    if (candidate && resumeMode === 'builder') {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token
        if (token) {
          const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
          await fetch(`${backendUrl}/api/candidate/resume-builder-data`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              personalInfo: builderPersonalInfo,
              education: builderEducation,
              experience: builderExperience
            })
          })
        }
      } catch (err) {
        console.error('Error auto-saving on logout:', err)
      }
    }
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  const performFetchResume = async () => {
    if (!candidate) return
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) return

    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
    const response = await fetch(`${backendUrl}/api/candidate/resume`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    })
    const data = await response.json()
    if (response.ok) {
      setResume(data)
    } else {
      throw new Error(data?.error || 'Failed to fetch resume')
    }
  }

  const fetchResume = async () => {
    setLoadingDocs(true)
    try {
      await performFetchResume()
    } catch (err) {
      console.error('Error fetching resume:', err)
    } finally {
      setLoadingDocs(false)
    }
  }

  useEffect(() => {
    const initializeResumeBuilder = async () => {
      setLoadingDocs(true)
      try {
        await performFetchResume()
        await performFetchBuilderData()
        setResumeBuilderInitialized(true)
      } catch (err) {
        console.error('Failed to initialize resume builder:', err)
      } finally {
        setLoadingDocs(false)
      }
    }

    if (candidate) {
      initializeResumeBuilder()
    }
  }, [candidate])


  // Save draft to localStorage whenever fields change (only for client-only draft fields)
  useEffect(() => {
    if (candidate) {
      const draft = {
        summary: builderSummary,
        skills: builderSkills,
        projects: builderProjects
      }
      localStorage.setItem(`resume_builder_draft_${candidate.id}`, JSON.stringify(draft))
    }
  }, [candidate, builderSummary, builderSkills, builderProjects])

  // Debounced auto-save effect
  useEffect(() => {
    // Only auto-save if we are not loading the initial profile or builder data
    if (!resumeBuilderInitialized || loading || loadingDocs || !candidate) return;

    const timer = setTimeout(() => {
      autoSaveBuilderData(
        educationRef.current,
        experienceRef.current,
        summaryRef.current,
        skillsRef.current,
        projectsRef.current
      );
    }, 1000); // 1-second debounce time

    return () => clearTimeout(timer);
  }, [
    builderPersonalInfo,
    builderSummary,
    builderSkills,
    builderProjects,
    resumeBuilderInitialized,
    loading,
    loadingDocs,
    candidate
  ]);

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile || !candidate) return

    setUploading(true)
    setUploadError(null)
    setUploadSuccess(null)

    const formData = new FormData()
    formData.append('resume', selectedFile)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setUploadError('Authentication session not found.')
        setUploading(false)
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/resume`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })

      const data = await response.json()
      if (response.ok) {
        setUploadSuccess('Resume uploaded successfully!')
        setSelectedFile(null)
        const fileInput = document.getElementById('doc-file-input') as HTMLInputElement
        if (fileInput) fileInput.value = ''
        fetchResume()
      } else {
        setUploadError(data.error || 'Failed to upload resume.')
      }
    } catch (err: any) {
      console.error('Error uploading file:', err)
      setUploadError(err.message || 'Error occurred during upload.')
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = () => {
    if (resume?.download_url) {
      window.open(resume.download_url, '_blank')
    } else {
      alert('Download URL not found.')
    }
  }

  const handleDelete = async (docId: string) => {
    if (!confirm('Are you sure you want to delete this resume?')) return

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/resume/${docId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      const data = await response.json()
      if (response.ok) {
        setResume(null)
        setUploadSuccess('Resume deleted successfully!')
      } else {
        alert(data.error || 'Failed to delete resume.')
      }
    } catch (err) {
      console.error('Error deleting resume:', err)
      alert('Error occurred while deleting resume.')
    }
  }

  const performFetchBuilderData = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) return

    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
    const response = await fetch(`${backendUrl}/api/candidate/resume-builder-data`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    })
    const data = await response.json()
    if (response.ok) {
      if (data.personalInfo) {
        setBuilderPersonalInfo({
          first_name: data.personalInfo.first_name || '',
          middle_name: data.personalInfo.middle_name || '',
          last_name: data.personalInfo.last_name || '',
          email: data.personalInfo.email || '',
          phone: data.personalInfo.phone || '',
          address: data.personalInfo.address || ''
        })
      }
      setBuilderEducation(data.education || [])
      setBuilderExperience(data.experience || [])

      let summaryVal = data.summary || ''
      let skillsVal = data.skills || []
      let projectsVal = data.projects || []

      // Optional local storage draft fallback if database values are completely empty
      if (!summaryVal && skillsVal.length === 0 && projectsVal.length === 0 && candidate) {
        const savedDraft = localStorage.getItem(`resume_builder_draft_${candidate.id}`)
        if (savedDraft) {
          try {
            const draft = JSON.parse(savedDraft)
            if (draft.summary) summaryVal = draft.summary
            if (draft.skills) skillsVal = draft.skills
            if (draft.projects) projectsVal = draft.projects
          } catch (err) {
            console.error('Failed to parse draft from localStorage:', err)
          }
        }
      }

      setBuilderSummary(summaryVal)
      setBuilderSkills(skillsVal)
      setBuilderProjects(projectsVal)
    } else {
      throw new Error(data?.error || 'Failed to fetch builder data')
    }
  }

  // @ts-ignore - Suppress unused local warning since it was only called during mount initialization but we preserve its signature for contract safety
  const fetchBuilderData = async () => {
    setLoadingDocs(true)
    try {
      await performFetchBuilderData()
    } catch (err) {
      console.error('Error fetching builder data:', err)
    } finally {
      setLoadingDocs(false)
    }
  }


  // Skills handlers
  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault()
    if (!skillInput.trim()) return
    const updatedSkills = [...builderSkills]
    if (!updatedSkills.includes(skillInput.trim())) {
      updatedSkills.push(skillInput.trim())
      setBuilderSkills(updatedSkills)
    }
    setSkillInput('')
  }

  const handleRemoveSkill = (skillToRemove: string) => {
    const updatedSkills = builderSkills.filter(s => s !== skillToRemove)
    setBuilderSkills(updatedSkills)
  }

  // Projects handlers
  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault()
    if (!projTitle.trim()) return

    const newProject = {
      title: projTitle.trim(),
      description: projDesc.trim(),
      technologies: projTech.trim(),
      duration: projDuration.trim()
    }

    let updatedProjects = []
    if (editingProjIndex !== null) {
      updatedProjects = [...builderProjects]
      updatedProjects[editingProjIndex] = newProject
      setEditingProjIndex(null)
    } else {
      updatedProjects = [...builderProjects, newProject]
    }
    setBuilderProjects(updatedProjects)

    setProjTitle('')
    setProjDesc('')
    setProjTech('')
    setProjDuration('')
  }

  const handleEditProject = (index: number) => {
    const proj = builderProjects[index]
    setProjTitle(proj.title || '')
    setProjDesc(proj.description || '')
    setProjTech(proj.technologies || '')
    setProjDuration(proj.duration || '')
    setEditingProjIndex(index)
  }

  const handleDeleteProject = (index: number) => {
    const updatedProjects = builderProjects.filter((_, idx) => idx !== index)
    setBuilderProjects(updatedProjects)
    if (editingProjIndex === index) {
      setEditingProjIndex(null)
      setProjTitle('')
      setProjDesc('')
      setProjTech('')
      setProjDuration('')
    }
  }

  // Helper to autosave education and experience directly to database in real-time
  const autoSaveBuilderData = async (
    updatedEdu: any[] = builderEducation,
    updatedExp: any[] = builderExperience,
    updatedSummary: string = builderSummary,
    updatedSkills: string[] = builderSkills,
    updatedProjects: any[] = builderProjects
  ) => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) return

      const payload = {
        personalInfo: builderPersonalInfo,
        summary: updatedSummary,
        skills: updatedSkills,
        projects: updatedProjects,
        education: updatedEdu,
        experience: updatedExp
      };

      console.log(">>> [FRONTEND] Sending POST /api/candidate/resume-builder-data payload:", JSON.stringify(payload, null, 2));

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/resume-builder-data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })

      const data = await response.json()
      if (response.ok && data.success) {
        if (data.education) setBuilderEducation(data.education)
        if (data.experience) setBuilderExperience(data.experience)
      }
    } catch (err) {
      console.error('Error auto-saving builder data:', err)
    }
  }

  // Education handlers
  const handleAddEducation = (e: React.FormEvent) => {
    e.preventDefault()
    if (!eduQual.trim()) return

    const isSchoolLevel = eduQual === '10th Grade' || eduQual === '12th Grade'
    if (isSchoolLevel && !eduSchool.trim()) return
    if (!isSchoolLevel && !eduUniv.trim()) return

    const eduData = {
      id: editingEduId || generateUUID(),
      qualification: eduQual.trim(),
      institute_name: isSchoolLevel ? eduSchool.trim() : '',
      university: isSchoolLevel ? '' : eduUniv.trim(),
      year_of_passing: eduYear ? parseInt(eduYear) : null,
      percentage: eduPct ? parseFloat(eduPct) : null
    }

    let updatedEdu = []
    if (editingEduId) {
      updatedEdu = builderEducation.map(edu => edu.id === editingEduId ? eduData : edu)
      setBuilderEducation(updatedEdu)
      setEditingEduId(null)
    } else {
      updatedEdu = [...builderEducation, eduData]
      setBuilderEducation(updatedEdu)
    }

    // Immediate database sync
    autoSaveBuilderData(updatedEdu, builderExperience)

    setEduQual('')
    setEduSchool('')
    setEduUniv('')
    setEduYear('')
    setEduPct('')
  }

  const handleEditEducation = (id: string) => {
    const edu = builderEducation.find(e => e.id === id)
    if (!edu) return
    setEduQual(edu.qualification || '')
    setEduSchool(edu.institute_name || '')
    setEduUniv(edu.university || '')
    setEduYear(edu.year_of_passing ? edu.year_of_passing.toString() : '')
    setEduPct(edu.percentage ? edu.percentage.toString() : '')
    setEditingEduId(id)
  }

  const handleDeleteEducation = (id: string) => {
    const updatedEdu = builderEducation.filter(e => e.id !== id)
    setBuilderEducation(updatedEdu)

    // Immediate database sync
    autoSaveBuilderData(updatedEdu, builderExperience)

    if (editingEduId === id) {
      setEditingEduId(null)
      setEduQual('')
      setEduSchool('')
      setEduUniv('')
      setEduYear('')
      setEduPct('')
    }
  }

  // Experience handlers
  const handleAddExperience = (e: React.FormEvent) => {
    e.preventDefault()
    if (!expCompany.trim() || !expRole.trim()) return

    const expData = {
      id: editingExpId || generateUUID(),
      company_name: expCompany.trim(),
      designation: expRole.trim(),
      start_date: expStart || null,
      end_date: expCurrent ? null : (expEnd || null),
      currently_working: expCurrent,
      responsibilities: expResp.trim()
    }

    let updatedExp = []
    if (editingExpId) {
      updatedExp = builderExperience.map(exp => exp.id === editingExpId ? expData : exp)
      setBuilderExperience(updatedExp)
      setEditingExpId(null)
    } else {
      updatedExp = [...builderExperience, expData]
      setBuilderExperience(updatedExp)
    }

    // Immediate database sync
    autoSaveBuilderData(builderEducation, updatedExp)

    setExpCompany('')
    setExpRole('')
    setExpStart('')
    setExpEnd('')
    setExpCurrent(false)
    setExpResp('')
  }

  const handleEditExperience = (id: string) => {
    const exp = builderExperience.find(e => e.id === id)
    if (!exp) return
    setExpCompany(exp.company_name || '')
    setExpRole(exp.designation || '')
    setExpStart(exp.start_date ? exp.start_date.substring(0, 10) : '')
    setExpEnd(exp.end_date ? exp.end_date.substring(0, 10) : '')
    setExpCurrent(!!exp.currently_working)
    setExpResp(exp.responsibilities || '')
    setEditingExpId(id)
  }

  const handleDeleteExperience = (id: string) => {
    const updatedExp = builderExperience.filter(e => e.id !== id)
    setBuilderExperience(updatedExp)

    // Immediate database sync
    autoSaveBuilderData(builderEducation, updatedExp)

    if (editingExpId === id) {
      setEditingExpId(null)
      setExpCompany('')
      setExpRole('')
      setExpStart('')
      setExpEnd('')
      setExpCurrent(false)
      setExpResp('')
    }
  }

  const handleSaveBuilderData = async () => {
    setSavingBuilder(true)
    setUploadError(null)
    setUploadSuccess(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setUploadError('Authentication session not found.')
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/resume-builder-data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          personalInfo: builderPersonalInfo,
          summary: builderSummary,
          skills: builderSkills,
          projects: builderProjects,
          education: builderEducation,
          experience: builderExperience
        })
      })

      const data = await response.json()
      if (response.ok) {
        setUploadSuccess('Resume sections saved successfully!')
        if (data.education) setBuilderEducation(data.education)
        if (data.experience) setBuilderExperience(data.experience)
      } else {
        setUploadError(data.error || 'Failed to save resume sections.')
      }
    } catch (err: any) {
      console.error('Error saving builder data:', err)
      setUploadError(err.message || 'Error occurred during save.')
    } finally {
      setSavingBuilder(false)
    }
  }

  const handleGeneratePdf = async () => {
    if (resume) {
      const confirmReplacement = window.confirm("Your current resume will be replaced. Continue?");
      if (!confirmReplacement) {
        return;
      }
    }

    setGeneratingPdf(true)
    setUploadError(null)
    setUploadSuccess(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setUploadError('Authentication session not found.')
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'

      // 1. Save data first
      const saveResponse = await fetch(`${backendUrl}/api/candidate/resume-builder-data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          personalInfo: builderPersonalInfo,
          summary: builderSummary,
          skills: builderSkills,
          projects: builderProjects,
          education: builderEducation,
          experience: builderExperience
        })
      })

      const saveResult = await saveResponse.json()
      if (!saveResponse.ok) {
        throw new Error(saveResult.error || 'Failed to save education/experience details.')
      }
      if (saveResult.education) setBuilderEducation(saveResult.education)
      if (saveResult.experience) setBuilderExperience(saveResult.experience)

      // 2. Generate PDF
      const generateResponse = await fetch(`${backendUrl}/api/candidate/generate-resume-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          personalInfo: builderPersonalInfo,
          summary: builderSummary,
          skills: builderSkills,
          projects: builderProjects,
          education: builderEducation,
          experience: builderExperience
        })
      })

      const data = await generateResponse.json()
      if (generateResponse.ok) {
        setUploadSuccess('Resume PDF generated and uploaded successfully!')
        fetchResume()
      } else {
        setUploadError(data.error || 'Failed to generate PDF resume.')
      }
    } catch (err: any) {
      console.error('Error generating PDF resume:', err)
      setUploadError(err.message || 'Error occurred during resume generation.')
    } finally {
      setGeneratingPdf(false)
    }
  }

  // Completeness Calculation
  const getCompletenessDetails = () => {
    const basicFields = [
      { key: 'first_name', label: 'First Name' },
      { key: 'last_name', label: 'Last Name' },
      { key: 'email', label: 'Email Address' },
      { key: 'phone', label: 'Phone Number' },
      { key: 'dob', label: 'Date of Birth' },
      { key: 'gender', label: 'Gender' },
      { key: 'address', label: 'Residential Address' },
      { key: 'nationality', label: 'Nationality' },
      { key: 'marital_status', label: 'Marital Status' }
    ] as const

    const missingBasicFields = basicFields
      .filter((field) => {
        if (!candidate) return true;
        const val = candidate[field.key as keyof typeof candidate];
        return val === null || val === undefined || String(val).trim() === '';
      })
      .map((field) => field.label)

    const basicFilledCount = basicFields.length - missingBasicFields.length
    const basicInfoScore = Math.round((basicFilledCount / basicFields.length) * 20)
    const isBasicComplete = missingBasicFields.length === 0

    // Construct user-friendly missing basic info details
    let basicInfoLabel = 'Basic Profile Details'
    if (!isBasicComplete) {
      if (missingBasicFields.length === basicFields.length) {
        basicInfoLabel = 'Basic Profile Details (All fields missing)'
      } else if (missingBasicFields.length <= 3) {
        basicInfoLabel = `Basic Profile Details (Missing: ${missingBasicFields.join(', ')})`
      } else {
        basicInfoLabel = `Basic Profile Details (Missing: ${missingBasicFields.slice(0, 3).join(', ')}...)`
      }
    }

    const hasProfilePhoto = docs.some(d => d.document_type === 'PROFILE_PHOTO')
    const photoScore = hasProfilePhoto ? 20 : 0

    const hasPassport = docs.some(d => d.document_type === 'PASSPORT')
    const passportScore = hasPassport ? 20 : 0

    const hasPan = docs.some(d => d.document_type === 'PAN_CARD')
    const panScore = hasPan ? 20 : 0

    // Resume is complete if file exists or builder has some items (summary/skills/projects/education/experience)
    const hasResume = !!resume || 
                      builderSummary.trim() !== '' || 
                      builderSkills.length > 0 || 
                      builderProjects.length > 0 || 
                      builderEducation.length > 0 || 
                      builderExperience.length > 0
    const resumeScore = hasResume ? 20 : 0

    const sections = [
      { name: basicInfoLabel, score: basicInfoScore, maxScore: 20, complete: isBasicComplete },
      { name: 'Profile Photo (Required for AI Match)', score: photoScore, maxScore: 20, complete: hasProfilePhoto },
      { name: 'Passport Copy (Required for AI Match)', score: passportScore, maxScore: 20, complete: hasPassport },
      { name: 'PAN Card Copy (Required for AI Match)', score: panScore, maxScore: 20, complete: hasPan },
      { name: 'Resume Document', score: resumeScore, maxScore: 20, complete: hasResume }
    ]

    const totalPercentage = sections.reduce((sum, sec) => sum + sec.score, 0)
    const missingSections = sections.filter((sec) => !sec.complete).map((sec) => sec.name)

    return {
      totalPercentage,
      missingSections,
      sections
    }
  }

  // Loading Screen
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Loading dashboard details...</p>
      </div>
    )
  }

  // Error Screen
  if (error || !candidate) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <AlertCircle size={48} style={styles.errorIcon} />
          <h2 style={styles.errorTitle}>Account Setup Issue</h2>
          <p style={styles.errorText}>{error || 'Candidate profile not found.'}</p>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    )
  }

  const candidateName = [candidate.first_name, candidate.last_name].filter(Boolean).join(' ')
  const statusKey = (candidate.status || 'DRAFT') as keyof typeof CANDIDATE_STATUS_STYLES
  const statusBadge = CANDIDATE_STATUS_STYLES[statusKey] || {
    label: candidate.status || 'Draft',
    color: '#cbd5e1',
    bgColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.1)'
  }

  const { totalPercentage, missingSections } = getCompletenessDetails()

  return (
    <div className="dashboard-layout" style={styles.container}>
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
            onClick={() => setActiveTab('dashboard')}
            style={activeTab === 'dashboard' ? styles.navLinkActive : styles.navLink}
            className={activeTab !== 'dashboard' ? 'nav-link-hover' : ''}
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

          {/* Resume Main Tab and Submenu */}
          <div>
            <div
              onClick={() => setActiveTab('documents')}
              style={activeTab === 'documents' ? styles.navLinkActive : styles.navLink}
              className={activeTab !== 'documents' ? 'nav-link-hover' : ''}
              title="Resume"
            >
              <FileText size={18} />
              <span>Resume</span>
            </div>

            {activeTab === 'documents' && resumeMode === 'builder' && (
              <div style={{ paddingLeft: '12px', display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px', borderLeft: '1px solid #cbd5e1', marginLeft: '24px' }}>
                {[
                  { id: 'personal', name: 'Personal Information' },
                  { id: 'summary', name: 'Professional Summary' },
                  { id: 'skills', name: 'Skills' },
                  { id: 'projects', name: 'Projects' },
                  { id: 'education', name: 'Education' },
                  { id: 'experience', name: 'Experience' }
                ].map((sec) => (
                  <div
                    key={sec.id}
                    onClick={() => {
                      const el = document.getElementById(`builder-section-${sec.id}`);
                      if (el) {
                        const mainEl = document.querySelector('main');
                        if (mainEl) {
                          const offsetTop = el.offsetTop - 40;
                          mainEl.scrollTo({ top: offsetTop, behavior: 'smooth' });
                        } else {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }
                    }}
                    style={{
                      padding: '4px 8px',
                      fontSize: '0.8rem',
                      fontWeight: activeBuilderSection === sec.id ? 600 : 500,
                      color: activeBuilderSection === sec.id ? '#4F5BD5' : '#64748b',
                      cursor: 'pointer',
                      borderRadius: '4px',
                      backgroundColor: activeBuilderSection === sec.id ? 'rgba(79, 91, 213, 0.04)' : 'transparent',
                      transition: 'all 0.2s',
                      textAlign: 'left'
                    }}
                    className="builder-link-hover"
                  >
                    {sec.name}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            onClick={() => navigate('/candidate/documents')}
            style={styles.navLink}
            className="nav-link-hover"
            title="Documents & Verification"
          >
            <FileCheck size={18} />
            <span>Documents & Verification</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/status')}
            style={styles.navLink} 
            className="nav-link-hover"
            title="Application Status Timeline"
          >
            <Clock size={18} />
            <span>Status Audit</span>
          </div>
        </nav>
      </aside>

      {/* Right Content Panel */}
      <main style={styles.main}>
        <div style={{ width: '100%', maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2.5rem', flexGrow: 1 }}>
          <header style={styles.header}>
            <div style={styles.headerLeft}>
              <h2 style={styles.welcomeText}>Welcome back, {candidate.first_name}!</h2>
              <p style={styles.headerSubtitle}>Logged in as: {user?.email}</p>
            </div>
            <button onClick={handleLogout} style={styles.logoutBtnHeader}>
              <LogOut size={16} />
              <span>Sign Out</span>
            </button>
          </header>

          {activeTab === 'dashboard' ? (
            <>
              {/* Dashboard Grid */}
              <div style={styles.dashboardGrid}>
                {/* Progress / Completion Card */}
                <div style={styles.card}>
                  <div style={styles.cardHeader}>
                    <h3 style={styles.cardTitle}>Profile Completeness</h3>
                    <span style={styles.percentageVal}>{totalPercentage}%</span>
                  </div>

                  {/* Progress Bar */}
                  <div style={styles.progressTrack}>
                    <div
                      style={{
                        ...styles.progressFill,
                        width: `${totalPercentage}%`
                      }}
                    />
                  </div>

                  {/* Checklist */}
                  <div style={styles.checklistSection}>
                    <h4 style={styles.checklistHeader}>Missing Requirements:</h4>
                    <ul style={styles.checklist}>
                      {missingSections.map((sec, index) => (
                        <li key={index} style={styles.checklistItem}>
                          <Clock size={14} style={{ color: '#f59e0b', flexShrink: 0 }} />
                          <span>{sec}</span>
                        </li>
                      ))}
                      {missingSections.length === 0 && (
                        <li style={styles.checklistItem}>
                          <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                          <span>All sections completed!</span>
                        </li>
                      )}
                    </ul>
                  </div>

                  <button
                    onClick={() => navigate('/candidate/profile')}
                    style={styles.actionBtn}
                    className="action-btn-hover"
                  >
                    {totalPercentage === 100 ? 'Update Profile' : 'Complete Profile'}
                  </button>
                </div>

                {/* Application Status Card */}
                <div style={styles.card}>
                  <h3 style={styles.cardTitle}>Application Details</h3>
                  <div style={styles.statusSection}>
                    <div style={styles.statusRow}>
                      <span style={styles.statusLabel}>Candidate Code:</span>
                      <span style={styles.codeVal}>{candidate.candidate_code}</span>
                    </div>
                    <div style={styles.statusRow}>
                      <span style={styles.statusLabel}>Status:</span>
                      <span style={{
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: statusBadge.color,
                        backgroundColor: statusBadge.bgColor,
                        border: `1px solid ${statusBadge.borderColor}`,
                        padding: '6px 12px',
                        borderRadius: '20px',
                        display: 'inline-block'
                      }}>
                        {statusBadge.label}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Informational Panel */}
              <section style={styles.infoBanner}>
                <HelpCircle size={24} style={{ color: '#4F5BD5', flexShrink: 0 }} />
                <div>
                  <h4 style={styles.infoTitle}>Registration Stage Completed</h4>
                  <p style={styles.infoText}>
                    Your base recruiter registration is complete. Additional modules (Resume parsing, Education, Experience upload, and Profile Photo capture) will be enabled by the HR recruiter in the subsequent stage.
                  </p>
                </div>
              </section>
            </>
          ) : (
            <div style={styles.documentManager}>
              {/* Mode Selector Option Pills */}
              <div style={{
                display: 'flex',
                gap: '12px',
                marginBottom: '20px',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '12px',
                width: '100%'
              }}>
                <button
                  onClick={() => setResumeMode('upload')}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '20px',
                    border: 'none',
                    backgroundColor: resumeMode === 'upload' ? '#4F5BD5' : '#f1f5f9',
                    color: resumeMode === 'upload' ? '#ffffff' : '#475569',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  Upload Existing Resume
                </button>
                <button
                  onClick={() => setResumeMode('builder')}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '20px',
                    border: 'none',
                    backgroundColor: resumeMode === 'builder' ? '#4F5BD5' : '#f1f5f9',
                    color: resumeMode === 'builder' ? '#ffffff' : '#475569',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  Create Resume (Recommended)
                </button>
              </div>

              {resumeMode === 'upload' ? (
                <>
                  {/* Upload form card */}
                  <div style={styles.card}>
                    <h2 style={{ ...styles.cardTitle, fontSize: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', width: '100%', textAlign: 'left', fontFamily: "'Fraunces', serif" }}>
                      Resume
                    </h2>
                    <h3 style={{ ...styles.cardTitle, fontSize: '1.1rem', marginTop: '8px', width: '100%', textAlign: 'left', fontWeight: 600, color: '#475569' }}>
                      Upload Existing Resume
                    </h3>

                    <form onSubmit={handleFileUpload} style={{ ...styles.uploadForm, width: '100%', marginTop: '16px' }}>
                      <div style={styles.formGroup}>
                        <label style={styles.fieldLabel}>Select Resume File (PDF, DOC, DOCX - Max 5MB)</label>
                        <div style={styles.fileDropzone}>
                          <input
                            id="doc-file-input"
                            type="file"
                            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                            style={styles.fileInputHidden}
                          />
                          <label htmlFor="doc-file-input" style={styles.fileInputLabel}>
                            <Upload size={24} style={{ color: '#4F5BD5', marginBottom: '8px' }} />
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                              {selectedFile ? selectedFile.name : 'Click to choose file'}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                              {selectedFile ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB` : 'PDF, DOC, or DOCX up to 5MB'}
                            </span>
                          </label>
                        </div>
                      </div>

                      {uploadError && (
                        <div style={styles.errorAlert}>
                          <AlertCircle size={16} />
                          <span>{uploadError}</span>
                        </div>
                      )}

                      {uploadSuccess && (
                        <div style={styles.successAlert}>
                          <CheckCircle2 size={16} />
                          <span>{uploadSuccess}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={uploading || !selectedFile}
                        style={{
                          ...styles.actionBtn,
                          opacity: uploading || !selectedFile ? 0.6 : 1,
                          cursor: uploading || !selectedFile ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          margin: 0
                        }}
                        className={!uploading && selectedFile ? "action-btn-hover" : ""}
                      >
                        {uploading ? (
                          <>
                            <Loader2 size={16} className="spinner" style={{ color: '#ffffff' }} />
                            <span>Uploading Resume...</span>
                          </>
                        ) : (
                          <>
                            <Upload size={16} />
                            <span>Upload Resume</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>

                  {/* Display of uploaded resume */}
                  <div style={styles.card}>
                    <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', fontFamily: "'Fraunces', serif" }}>My Resume</h3>

                    {loadingDocs ? (
                      <div style={styles.docsLoader}>
                        <Loader2 size={24} className="spinner" style={styles.spinner} />
                        <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Refreshing resume status...</span>
                      </div>
                    ) : !resume ? (
                      <div style={styles.noDocsBanner}>
                        <FileDown size={36} style={{ color: '#94a3b8', marginBottom: '8px' }} />
                        <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', fontWeight: 500 }}>No resume uploaded yet.</p>
                      </div>
                    ) : (
                      <div style={styles.tableResponsive}>
                        <table style={styles.table}>
                          <thead>
                            <tr style={styles.tableHeaderRow}>
                              <th style={styles.tableHeader}>Resume Filename</th>
                              <th style={styles.tableHeader}>Source</th>
                              <th style={styles.tableHeader}>Upload/Generation Date</th>
                              <th style={styles.tableHeaderAction}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr style={styles.tableRow}>
                              <td style={styles.tableCell}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <FileText size={16} style={{ color: '#4F5BD5', flexShrink: 0 }} />
                                  <span style={{ fontWeight: 500, color: '#0f172a', wordBreak: 'break-all' }}>{resume.file_name}</span>
                                </div>
                              </td>
                              <td style={styles.tableCell}>
                                <span style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  backgroundColor: resume.resume_source === 'GENERATED' ? '#e0e7ff' : '#f1f5f9',
                                  color: resume.resume_source === 'GENERATED' ? '#4f46e5' : '#475569',
                                  display: 'inline-block'
                                }}>
                                  {resume.resume_source === 'GENERATED' ? 'Generated Resume' : 'Uploaded Resume'}
                                </span>
                              </td>
                              <td style={styles.tableCell}>
                                {new Date(resume.uploaded_at).toLocaleDateString(undefined, {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric'
                                })}
                              </td>
                              <td style={styles.tableCellAction}>
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                  <button
                                    onClick={() => setShowPreview(true)}
                                    style={{ ...styles.actionBtnIcon, color: '#4F5BD5' }}
                                    title="Preview Resume"
                                    className="icon-btn-hover"
                                  >
                                    <Eye size={14} />
                                  </button>
                                  <button
                                    onClick={handleDownload}
                                    style={styles.actionBtnIcon}
                                    title="Download Resume"
                                    className="icon-btn-hover"
                                  >
                                    <Download size={14} />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(resume.id)}
                                    style={{ ...styles.actionBtnIcon, color: '#ef4444' }}
                                    title="Delete Resume"
                                    className="icon-btn-hover-delete"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Builder Interface Code */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }} className="builder-layout">
                  {/* Form fields column */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* 1. Personal Information */}
                    <div id="builder-section-personal" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        1. Personal Information
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>First Name</label>
                            <input
                              type="text"
                              value={builderPersonalInfo.first_name}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Middle Name</label>
                            <input
                              type="text"
                              value={builderPersonalInfo.middle_name}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Last Name</label>
                            <input
                              type="text"
                              value={builderPersonalInfo.last_name}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Email</label>
                            <input
                              type="email"
                              value={builderPersonalInfo.email}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Phone</label>
                            <input
                              type="text"
                              value={builderPersonalInfo.phone}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Address / Location</label>
                            <input
                              type="text"
                              value={builderPersonalInfo.address}
                              disabled
                              style={{ ...styles.inputField, backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2. Professional Summary */}
                    <div id="builder-section-summary" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        2. Professional Summary
                      </h3>
                      <div style={{ ...styles.formGroup, width: '100%' }}>
                        <label style={styles.fieldLabel}>Summary Text</label>
                        <textarea
                          rows={4}
                          value={builderSummary}
                          onChange={(e) => setBuilderSummary(e.target.value)}
                          placeholder="Write a brief professional overview..."
                          style={{ ...styles.inputField, resize: 'vertical', minHeight: '80px', padding: '10px' }}
                        />
                      </div>
                    </div>

                    {/* 3. Skills */}
                    <div id="builder-section-skills" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        3. Skills
                      </h3>
                      <div style={{ display: 'flex', gap: '12px', width: '100%', marginBottom: '12px', flexWrap: 'wrap' }}>
                        <form onSubmit={handleAddSkill} style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '200px' }}>
                          <input
                            type="text"
                            placeholder="Type a custom skill"
                            value={skillInput}
                            onChange={(e) => setSkillInput(e.target.value)}
                            style={{ ...styles.inputField, margin: 0 }}
                          />
                          <button
                            type="submit"
                            style={{
                              backgroundColor: '#4F5BD5',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '0 16px',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Add
                          </button>
                        </form>

                        <div style={{ display: 'flex', flex: 1, minWidth: '200px' }}>
                          <select
                            onChange={(e) => {
                              const val = e.target.value
                              if (val && !builderSkills.includes(val)) {
                                setBuilderSkills([...builderSkills, val])
                              }
                              e.target.value = '' // reset dropdown selection
                            }}
                            style={{ ...styles.selectField, width: '100%' }}
                          >
                            <option value="">Or select a sample skill...</option>
                            {SAMPLE_SKILLS.map((skill, idx) => (
                              <option key={idx} value={skill}>{skill}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', width: '100%' }}>
                        {builderSkills.length === 0 ? (
                          <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No skills added.</span>
                        ) : (
                          builderSkills.map((s, idx) => (
                            <span
                              key={idx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                backgroundColor: 'rgba(79, 91, 213, 0.08)',
                                color: '#4F5BD5',
                                border: '1px solid rgba(79, 91, 213, 0.15)',
                                padding: '4px 10px',
                                borderRadius: '16px',
                                fontSize: '0.8rem',
                                fontWeight: 600
                              }}
                            >
                              {s}
                              <button
                                type="button"
                                onClick={() => handleRemoveSkill(s)}
                                style={{
                                  border: 'none',
                                  background: 'none',
                                  color: '#4F5BD5',
                                  cursor: 'pointer',
                                  fontSize: '0.85rem',
                                  padding: 0,
                                  display: 'inline-flex',
                                  alignItems: 'center'
                                }}
                              >
                                &times;
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    {/* 4. Projects */}
                    <div id="builder-section-projects" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        4. Projects
                      </h3>

                      {/* Add/Edit Project Form */}
                      <form onSubmit={handleAddProject} style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', padding: '12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', marginBottom: '16px' }}>
                        <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: '#475569' }}>
                          {editingProjIndex !== null ? 'Edit Project' : 'Add Project'}
                        </h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Project Title</label>
                            <input
                              type="text"
                              value={projTitle}
                              onChange={(e) => setProjTitle(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Duration (e.g. 3 months)</label>
                            <input
                              type="text"
                              value={projDuration}
                              onChange={(e) => setProjDuration(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                        </div>
                        <div style={styles.formGroup}>
                          <label style={styles.fieldLabel}>Technologies Used (comma separated)</label>
                          <input
                            type="text"
                            placeholder="e.g. React, Node.js, PostgreSQL"
                            value={projTech}
                            onChange={(e) => setProjTech(e.target.value)}
                            style={{ ...styles.inputField, margin: 0 }}
                          />
                        </div>
                        <div style={styles.formGroup}>
                          <label style={styles.fieldLabel}>Description</label>
                          <textarea
                            rows={2}
                            value={projDesc}
                            onChange={(e) => setProjDesc(e.target.value)}
                            style={{ ...styles.inputField, resize: 'vertical', minHeight: '60px', margin: 0 }}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                          {editingProjIndex !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProjIndex(null)
                                setProjTitle('')
                                setProjDesc('')
                                setProjTech('')
                                setProjDuration('')
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#64748b',
                                fontSize: '0.8rem',
                                cursor: 'pointer'
                              }}
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            style={{
                              padding: '6px 12px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#4F5BD5',
                              color: '#ffffff',
                              fontWeight: 600,
                              fontSize: '0.8rem',
                              cursor: 'pointer'
                            }}
                          >
                            {editingProjIndex !== null ? 'Update Project' : 'Add to List'}
                          </button>
                        </div>
                      </form>

                      {/* Project List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                        {builderProjects.length === 0 ? (
                          <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No projects added.</span>
                        ) : (
                          builderProjects.map((p, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: '#f1f5f9', borderRadius: '8px', width: '100%' }}>
                              <div style={{ overflow: 'hidden' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.85rem', color: '#0f172a' }}>{p.title}</span>
                                {p.duration && <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '6px' }}>({p.duration})</span>}
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => handleEditProject(idx)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#4F5BD5',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProject(idx)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#ef4444',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* 5. Education */}
                    <div id="builder-section-education" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        5. Education
                      </h3>

                      {/* Add/Edit Education Form */}
                      <form onSubmit={handleAddEducation} style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', padding: '12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', marginBottom: '16px' }}>
                        <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: '#475569' }}>
                          {editingEduId ? 'Edit Education Entry' : 'Add Education Entry'}
                        </h4>
                        {/* Dynamic School / University toggle */}
                        {(!eduQual || eduQual === '10th Grade' || eduQual === '12th Grade') ? (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div style={styles.formGroup}>
                              <label style={styles.fieldLabel}>Qualification/Degree</label>
                              <select
                                value={eduQual}
                                onChange={(e) => setEduQual(e.target.value)}
                                style={{ ...styles.selectField, margin: 0, width: '100%' }}
                              >
                                <option value="">Select Qualification...</option>
                                <option value="10th Grade">10th Grade</option>
                                <option value="12th Grade">12th Grade</option>
                                <option value="Undergraduate">Undergraduate</option>
                                <option value="Graduate">Graduate</option>
                                <option value="Postgraduate">Postgraduate</option>
                                <option value="Diploma">Diploma</option>
                                <option value="Doctorate (Ph.D.)">Doctorate (Ph.D.)</option>
                              </select>
                            </div>
                            <div style={styles.formGroup}>
                              <label style={styles.fieldLabel}>School/Institute Name</label>
                              <input
                                type="text"
                                placeholder="e.g. St. Xavier's High School"
                                value={eduSchool}
                                onChange={(e) => setEduSchool(e.target.value)}
                                style={{ ...styles.inputField, margin: 0 }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div style={styles.formGroup}>
                              <label style={styles.fieldLabel}>Qualification/Degree</label>
                              <select
                                value={eduQual}
                                onChange={(e) => setEduQual(e.target.value)}
                                style={{ ...styles.selectField, margin: 0, width: '100%' }}
                              >
                                <option value="">Select Qualification...</option>
                                <option value="10th Grade">10th Grade</option>
                                <option value="12th Grade">12th Grade</option>
                                <option value="Undergraduate">Undergraduate</option>
                                <option value="Graduate">Graduate</option>
                                <option value="Postgraduate">Postgraduate</option>
                                <option value="Diploma">Diploma</option>
                                <option value="Doctorate (Ph.D.)">Doctorate (Ph.D.)</option>
                              </select>
                            </div>
                            <div style={styles.formGroup}>
                              <label style={styles.fieldLabel}>University / College Name</label>
                              <input
                                type="text"
                                placeholder="e.g. Stanford University"
                                value={eduUniv}
                                onChange={(e) => setEduUniv(e.target.value)}
                                style={{ ...styles.inputField, margin: 0 }}
                              />
                            </div>
                          </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Year of Passing</label>
                            <input
                              type="number"
                              placeholder="e.g. 2024"
                              value={eduYear}
                              onChange={(e) => setEduYear(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>
                              {(!eduQual || eduQual === '10th Grade' || eduQual === '12th Grade') ? 'Percentage (%)' : 'CGPA'}
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              placeholder={(!eduQual || eduQual === '10th Grade' || eduQual === '12th Grade') ? 'e.g. 92.50' : 'e.g. 8.50'}
                              value={eduPct}
                              onChange={(e) => setEduPct(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                          {editingEduId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEduId(null)
                                setEduQual('')
                                setEduSchool('')
                                setEduUniv('')
                                setEduYear('')
                                setEduPct('')
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#64748b',
                                fontSize: '0.8rem',
                                cursor: 'pointer'
                              }}
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            style={{
                              padding: '6px 12px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#4F5BD5',
                              color: '#ffffff',
                              fontWeight: 600,
                              fontSize: '0.8rem',
                              cursor: 'pointer'
                            }}
                          >
                            {editingEduId ? 'Update Entry' : 'Add to List'}
                          </button>
                        </div>
                      </form>

                      {/* Education List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                        {builderEducation.length === 0 ? (
                          <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No education entries added.</span>
                        ) : (
                          builderEducation.map((edu) => (
                            <div key={edu.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: '#f1f5f9', borderRadius: '8px', width: '100%' }}>
                              <div style={{ overflow: 'hidden' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.85rem', color: '#0f172a' }}>{edu.qualification}</span>
                                <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '6px' }}>
                                  {edu.institute_name || edu.university}
                                  {edu.year_of_passing ? ` (${edu.year_of_passing})` : ''}
                                  {edu.percentage ? ` - ${edu.qualification === '10th Grade' || edu.qualification === '12th Grade' ? `${edu.percentage}%` : `CGPA: ${edu.percentage}`}` : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => handleEditEducation(edu.id)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#4F5BD5',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEducation(edu.id)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#ef4444',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* 6. Work Experience */}
                    <div id="builder-section-experience" style={styles.card}>
                      <h3 style={{ ...styles.cardTitle, width: '100%', textAlign: 'left', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>
                        6. Experience
                      </h3>

                      {/* Add/Edit Experience Form */}
                      <form onSubmit={handleAddExperience} style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', padding: '12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', marginBottom: '16px' }}>
                        <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: '#475569' }}>
                          {editingExpId ? 'Edit Experience Entry' : 'Add Experience Entry'}
                        </h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Company Name</label>
                            <input
                              type="text"
                              value={expCompany}
                              onChange={(e) => setExpCompany(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Designation/Role</label>
                            <input
                              type="text"
                              placeholder="e.g. Software Engineer"
                              value={expRole}
                              onChange={(e) => setExpRole(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>Start Date</label>
                            <input
                              type="date"
                              value={expStart}
                              onChange={(e) => setExpStart(e.target.value)}
                              style={{ ...styles.inputField, margin: 0 }}
                            />
                          </div>
                          <div style={styles.formGroup}>
                            <label style={styles.fieldLabel}>End Date</label>
                            <input
                              type="date"
                              disabled={expCurrent}
                              value={expEnd}
                              onChange={(e) => setExpEnd(e.target.value)}
                              style={{ ...styles.inputField, margin: 0, opacity: expCurrent ? 0.5 : 1 }}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                          <input
                            id="currentlyWorkingCheck"
                            type="checkbox"
                            checked={expCurrent}
                            onChange={(e) => setExpCurrent(e.target.checked)}
                            style={{ cursor: 'pointer' }}
                          />
                          <label htmlFor="currentlyWorkingCheck" style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
                            I currently work here
                          </label>
                        </div>
                        <div style={styles.formGroup}>
                          <label style={styles.fieldLabel}>Responsibilities/Description</label>
                          <textarea
                            rows={3}
                            placeholder="Describe your role, projects, and achievements..."
                            value={expResp}
                            onChange={(e) => setExpResp(e.target.value)}
                            style={{ ...styles.inputField, resize: 'vertical', minHeight: '60px', margin: 0 }}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                          {editingExpId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpId(null)
                                setExpCompany('')
                                setExpRole('')
                                setExpStart('')
                                setExpEnd('')
                                setExpCurrent(false)
                                setExpResp('')
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#64748b',
                                fontSize: '0.8rem',
                                cursor: 'pointer'
                              }}
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            style={{
                              padding: '6px 12px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#4F5BD5',
                              color: '#ffffff',
                              fontWeight: 600,
                              fontSize: '0.8rem',
                              cursor: 'pointer'
                            }}
                          >
                            {editingExpId ? 'Update Entry' : 'Add to List'}
                          </button>
                        </div>
                      </form>

                      {/* Experience List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                        {builderExperience.length === 0 ? (
                          <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No experience entries added.</span>
                        ) : (
                          builderExperience.map((exp) => (
                            <div key={exp.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: '#f1f5f9', borderRadius: '8px', width: '100%' }}>
                              <div style={{ overflow: 'hidden' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.85rem', color: '#0f172a' }}>{exp.designation}</span>
                                <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '6px' }}>{exp.company_name}</span>
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => handleEditExperience(exp.id)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#4F5BD5',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExperience(exp.id)}
                                  style={{
                                    border: 'none',
                                    background: 'none',
                                    color: '#ef4444',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Actions (Save / Generate) */}
                    <div id="builder-section-preview" style={{ display: 'flex', gap: '12px', width: '100%' }}>
                      <button
                        onClick={handleSaveBuilderData}
                        disabled={savingBuilder || generatingPdf}
                        style={{
                          flex: 1,
                          padding: '12px',
                          borderRadius: '8px',
                          border: '1px solid #4F5BD5',
                          backgroundColor: '#ffffff',
                          color: '#4F5BD5',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        {savingBuilder ? (
                          <>
                            <Loader2 size={16} className="spinner" style={{ color: '#4F5BD5' }} />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <span>Save Builder Sections</span>
                        )}
                      </button>
                      <button
                        onClick={handleGeneratePdf}
                        disabled={savingBuilder || generatingPdf}
                        style={{
                          flex: 1,
                          padding: '12px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: '#4F5BD5',
                          color: '#ffffff',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        {generatingPdf ? (
                          <>
                            <Loader2 size={16} className="spinner" style={{ color: '#ffffff' }} />
                            <span>Generating PDF...</span>
                          </>
                        ) : (
                          <span>Generate Resume PDF</span>
                        )}
                      </button>
                    </div>

                    {uploadError && (
                      <div style={{ ...styles.errorAlert, width: '100%' }}>
                        <AlertCircle size={16} />
                        <span>{uploadError}</span>
                      </div>
                    )}

                    {uploadSuccess && (
                      <div style={{ ...styles.successAlert, width: '100%' }}>
                        <CheckCircle2 size={16} />
                        <span>{uploadSuccess}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {resume && (
                <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
                  <button
                    onClick={() => navigate('/candidate/documents')}
                    style={{
                      ...styles.actionBtn,
                      backgroundColor: '#4F5BD5',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      width: 'auto',
                      padding: '10px 24px',
                      margin: 0
                    }}
                    className="action-btn-hover"
                  >
                    <span>Proceed to Documents & Verification</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {showPreview && (
        <div style={styles.previewOverlay}>
          <div style={{ ...styles.previewModal, width: 'min(900px, 95%)', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <header style={styles.previewHeader}>
              <div style={{ textAlign: 'left' }}>
                <span style={styles.previewEyebrow}>Active Resume Preview</span>
                <h2 style={styles.previewTitle}>{resume?.file_name}</h2>
              </div>
              <button onClick={() => setShowPreview(false)} style={styles.previewCloseBtn} aria-label="Close" data-tooltip="Close">
                <X size={20} />
              </button>
            </header>
            <div style={{ flex: 1, overflow: 'hidden', marginTop: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', minHeight: '500px', display: 'flex', backgroundColor: '#f8fafc' }}>
              {resume?.file_name?.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={resume?.download_url}
                  style={{ width: '100%', height: '100%', minHeight: '500px', border: 'none' }}
                  title="Resume PDF Preview"
                />
              ) : (resume?.file_name?.toLowerCase().endsWith('.docx') || resume?.file_name?.toLowerCase().endsWith('.doc')) ? (
                <iframe
                  src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(resume?.download_url)}`}
                  style={{ width: '100%', height: '100%', minHeight: '500px', border: 'none' }}
                  title="Resume Word Preview"
                />
              ) : (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', margin: 'auto' }}>
                  <p style={{ fontWeight: 600, fontSize: '1rem', marginBottom: '8px' }}>Preview not available for this format.</p>
                  <a href={resume?.download_url} target="_blank" rel="noreferrer" style={{ color: '#4F5BD5', textDecoration: 'underline', fontWeight: 500 }}>
                    Download file instead
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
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

// Inject fonts and grid class
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style')
  styleSheet.type = 'text/css'
  styleSheet.innerText = `
    @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300..900&family=Inter:wght@300..900&display=swap');
    
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .spinner {
      animation: spin 1s linear infinite;
    }
    .nav-link-hover:hover {
      background-color: rgba(79, 91, 213, 0.04) !important;
      color: #4F5BD5 !important;
    }
    .submenu-link-hover {
      transition: all 0.2s;
    }
    .submenu-link-hover:hover {
      background-color: rgba(79, 91, 213, 0.04) !important;
      color: #4F5BD5 !important;
    }
    .builder-link-hover {
      transition: all 0.2s;
    }
    .builder-link-hover:hover {
      background-color: rgba(79, 91, 213, 0.04) !important;
      color: #4F5BD5 !important;
    }
    .action-btn-hover {
      transition: all 0.2s;
    }
    .action-btn-hover:hover {
      background-color: #3b46b8 !important;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(79, 91, 213, 0.2);
    }
    .action-btn-hover:active {
      transform: translateY(0);
    }
    @keyframes pulse {
      0% { transform: scale(0.95); opacity: 0.7; }
      50% { transform: scale(1.2); opacity: 1; }
      100% { transform: scale(0.95); opacity: 0.7; }
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      background-color: #d97706;
      border-radius: 50%;
      display: inline-block;
      animation: pulse 1.5s infinite ease-in-out;
    }
    .icon-btn-hover {
      transition: all 0.2s;
    }
    .icon-btn-hover:hover {
      background-color: rgba(79, 91, 213, 0.08) !important;
      color: #4F5BD5 !important;
    }
    .icon-btn-hover-delete {
      transition: all 0.2s;
    }
    .icon-btn-hover-delete:hover {
      background-color: rgba(239, 68, 68, 0.08) !important;
      color: #ef4444 !important;
    }
    @media (max-width: 900px) {
      .dashboard-layout {
        flex-direction: column !important;
        height: auto !important;
        overflow: auto !important;
      }
      aside {
        width: 100% !important;
        height: auto !important;
        border-right: none !important;
        border-bottom: 1px solid #e2e8f0 !important;
        padding: 1.5rem !important;
        gap: 1.5rem !important;
      }
      main {
        padding: 1.5rem !important;
        height: auto !important;
        overflow: visible !important;
      }
    }
  `
  document.head.appendChild(styleSheet)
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
  logoutBtnSidebar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#475569',
    padding: '0.75rem',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.9rem',
    transition: 'all 0.2s',
    width: '100%',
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
  },
  dashboardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '2rem',
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '2rem',
    borderRadius: '16px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '1.5rem',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
    textAlign: 'left' as const,
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    margin: 0,
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  percentageVal: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#4F5BD5',
  },
  progressTrack: {
    width: '100%',
    height: '8px',
    backgroundColor: '#f1f5f9',
    borderRadius: '4px',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4F5BD5',
    borderRadius: '4px',
    transition: 'width 0.4s ease-out',
  },
  checklistSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
  },
  checklistHeader: {
    margin: 0,
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  checklist: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
  },
  checklistItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '0.9rem',
    color: '#475569',
  },
  statusSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
    height: '100%',
    justifyContent: 'center',
  },
  statusRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #f1f5f9',
    paddingBottom: '12px',
  },
  statusLabel: {
    fontSize: '0.9rem',
    fontWeight: 500,
    color: '#64748b',
  },
  codeVal: {
    fontSize: '0.95rem',
    fontWeight: 700,
    fontFamily: 'Consolas, monospace',
    color: '#0f172a',
  },
  infoBanner: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '1.5rem',
    display: 'flex',
    gap: '16px',
    alignItems: 'flex-start',
    textAlign: 'left' as const,
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)',
  },
  infoTitle: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 700,
    color: '#1e293b',
  },
  infoText: {
    margin: '4px 0 0 0',
    fontSize: '0.85rem',
    color: '#64748b',
    lineHeight: '1.5',
  },
  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    gap: '16px',
  },
  spinner: {
    color: '#4F5BD5',
  },
  loadingText: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 500,
    color: '#334155',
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
    padding: '40px 32px',
    borderRadius: '24px',
    textAlign: 'center' as const,
    maxWidth: '480px',
    width: '100%',
    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.08)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '16px',
  },
  errorIcon: {
    color: '#ef4444',
  },
  errorTitle: {
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#0f172a',
    fontFamily: "'Fraunces', serif",
  },
  errorText: {
    margin: 0,
    fontSize: '0.95rem',
    lineHeight: '1.5',
    color: '#475569',
  },
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#334155',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  actionBtn: {
    padding: '10px 20px',
    backgroundColor: '#4F5BD5',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.9rem',
    cursor: 'pointer',
    transition: 'all 0.2s',
    marginTop: '12px',
    textAlign: 'center' as const,
    width: '100%',
    boxSizing: 'border-box' as const,
  },
  documentManager: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2rem',
  },
  uploadForm: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '1.5rem',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    textAlign: 'left' as const,
  },
  fieldLabel: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#475569',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  selectField: {
    padding: '12px 16px',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.95rem',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
    fontFamily: 'inherit',
    cursor: 'pointer',
  },
  inputField: {
    padding: '12px 16px',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.95rem',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
    fontFamily: 'inherit',
    boxSizing: 'border-box' as const,
    width: '100%',
  },
  fileDropzone: {
    border: '2px dashed #cbd5e1',
    borderRadius: '12px',
    padding: '24px',
    textAlign: 'center' as const,
    backgroundColor: '#f8fafc',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  fileInputHidden: {
    display: 'none',
  },
  fileInputLabel: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    cursor: 'pointer',
  },
  errorAlert: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#dc2626',
    backgroundColor: 'rgba(220, 38, 38, 0.05)',
    border: '1px solid rgba(220, 38, 38, 0.1)',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    textAlign: 'left' as const,
  },
  successAlert: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#059669',
    backgroundColor: 'rgba(5, 150, 105, 0.05)',
    border: '1px solid rgba(5, 150, 105, 0.1)',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    textAlign: 'left' as const,
  },
  docsLoader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    padding: '40px 0',
  },
  noDocsBanner: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    padding: '40px 20px',
    backgroundColor: '#f8fafc',
    borderRadius: '12px',
    border: '1px dashed #cbd5e1',
  },
  tableResponsive: {
    overflowX: 'auto' as const,
    width: '100%',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    textAlign: 'left' as const,
  },
  tableHeaderRow: {
    borderBottom: '2px solid #cbd5e1',
  },
  tableHeader: {
    padding: '12px 16px',
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  tableHeaderAction: {
    padding: '12px 16px',
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    textAlign: 'right' as const,
  },
  tableRow: {
    borderBottom: '1px solid #f1f5f9',
    transition: 'background-color 0.2s',
  },
  tableCell: {
    padding: '14px 16px',
    fontSize: '0.9rem',
    color: '#334155',
  },
  tableCellAction: {
    padding: '14px 16px',
    textAlign: 'right' as const,
  },
  typeBadge: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#4F5BD5',
    backgroundColor: 'rgba(79, 91, 213, 0.08)',
    border: '1px solid rgba(79, 91, 213, 0.15)',
    padding: '3px 8px',
    borderRadius: '12px',
    textTransform: 'uppercase' as const,
  },
  actionBtnIcon: {
    border: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#475569',
    borderRadius: '8px',
    width: '28px',
    height: '28px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    outline: 'none',
    transition: 'all 0.2s',
  },
  pulseDot: {
    marginRight: '2px',
  },
  previewOverlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: '20px',
  },
  previewModal: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '32px',
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  previewHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '16px',
  },
  previewEyebrow: {
    fontSize: '0.85rem',
    fontFamily: 'Consolas, monospace',
    color: '#4F5BD5',
    fontWeight: 600,
  },
  previewTitle: {
    margin: '4px 0 0 0',
    fontSize: '1.5rem',
    fontWeight: 700,
  },
  previewCloseBtn: {
    background: 'none',
    border: 'none',
    color: '#475569',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
}
