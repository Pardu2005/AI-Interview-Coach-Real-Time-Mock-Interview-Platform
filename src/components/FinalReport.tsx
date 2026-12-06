import React, { useRef, useState, useEffect } from 'react';
import {
  Download,
  RotateCcw,
  Sparkles,
  Clock,
  HelpCircle,
  Award,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ShieldAlert,
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { EvaluationReport } from '../types';

interface FinalReportProps {
  report: EvaluationReport;
  onRetakeInterview: () => void;
  misalignmentCount: number;
}

export const FinalReport: React.FC<FinalReportProps> = ({
  report,
  onRetakeInterview,
  misalignmentCount,
}) => {
  const reportRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Store generated report under localStorage key "interview-report"
  useEffect(() => {
    if (report) {
      try {
        localStorage.setItem('interview-report', JSON.stringify(report));
      } catch (err) {
        console.error('Error saving report to localStorage:', err);
      }
    }
  }, [report]);

  // Export report card to PDF
  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    setIsExportingPdf(true);

    try {
      const element = reportRef.current;

      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#0f172a', // dark slate background
        useCORS: true,
        onclone: (clonedDoc, clonedEl) => {
          // 1. Sanitize all <style> tags in clonedDoc to replace any oklch(...) occurrences
          const styleTags = clonedDoc.querySelectorAll('style');
          styleTags.forEach((styleTag) => {
            if (styleTag.textContent && styleTag.textContent.includes('oklch')) {
              styleTag.textContent = styleTag.textContent.replace(/oklch\([^)]+\)/g, '#0f172a');
            }
          });

          // 2. Safely convert any remaining oklch values on elements to fallback hex
          const canvasCtx = clonedDoc.createElement('canvas').getContext('2d');
          const convertColor = (colorStr: string): string => {
            if (!colorStr || !colorStr.includes('oklch')) return colorStr;
            if (canvasCtx) {
              try {
                canvasCtx.fillStyle = '#0f172a';
                canvasCtx.fillStyle = colorStr;
                return canvasCtx.fillStyle || '#0f172a';
              } catch (e) {
                return '#0f172a';
              }
            }
            return '#0f172a';
          };

          const allNodes = clonedEl.querySelectorAll('*');
          const nodes = [clonedEl, ...Array.from(allNodes)];

          nodes.forEach((node) => {
            if (node instanceof HTMLElement || node instanceof SVGElement) {
              const computed = window.getComputedStyle(node);
              const colorProps = [
                'color',
                'background-color',
                'border-color',
                'border-top-color',
                'border-right-color',
                'border-bottom-color',
                'border-left-color',
                'outline-color',
                'fill',
                'stroke',
              ];

              colorProps.forEach((prop) => {
                const val = computed.getPropertyValue(prop);
                if (val && val.includes('oklch')) {
                  const safeVal = convertColor(val);
                  node.style.setProperty(prop, safeVal, 'important');
                }
              });

              const bgImg = computed.getPropertyValue('background-image');
              if (bgImg && bgImg.includes('oklch')) {
                const sanitizedBg = bgImg.replace(/oklch\([^)]+\)/g, (match) => convertColor(match));
                node.style.setProperty('background-image', sanitizedBg, 'important');
              }
            }
          });
        },
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`${report.candidateName.replace(/\s+/g, '_')}_Interview_Report.pdf`);
    } catch (err) {
      console.error('Error generating PDF report:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="min-h-screen p-4 sm:p-8 font-sans" style={{ backgroundColor: '#020617', color: '#f8fafc' }}>
      
      {/* Top Action Toolbar */}
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 sm:mb-8">
        <button
          onClick={onRetakeInterview}
          className="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl border hover:opacity-90 text-xs font-semibold transition-all shadow-md"
          style={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#cbd5e1' }}
        >
          <RotateCcw className="w-4 h-4" style={{ color: '#34d399' }} />
          <span>Start New Interview</span>
        </button>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="w-full sm:w-auto justify-center flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-lg disabled:opacity-50 transition-all"
            style={{ background: 'linear-gradient(to right, #10b981, #2dd4bf)', color: '#020617', boxShadow: '0 10px 15px -3px rgba(16, 185, 129, 0.2)' }}
          >
            <Download className="w-4 h-4" />
            <span>{isExportingPdf ? 'Exporting PDF...' : 'Download PDF Report'}</span>
          </button>
        </div>
      </div>

      {/* Main Printable Evaluation Report Container (Dark Slate Theme with Explicit Hex Colors) */}
      <div
        ref={reportRef}
        className="max-w-5xl mx-auto border rounded-3xl p-4 sm:p-8 md:p-10 shadow-2xl relative space-y-6 sm:space-y-8"
        style={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#f8fafc' }}
      >
        
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b pb-6" style={{ borderColor: '#1e293b' }}>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: '#ffffff' }}>
              Interview Evaluation Report
            </h1>
            <p className="text-xs mt-1" style={{ color: '#94a3b8' }}>Generated by AI Interview Coach</p>
          </div>

          {/* Logo / Branding Area */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border" style={{ backgroundColor: '#020617', borderColor: '#1e293b' }}>
            <div className="w-7 h-7 rounded-lg flex items-center justify-center font-black" style={{ backgroundColor: '#10b981', color: '#020617' }}>
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight" style={{ color: '#e2e8f0' }}>AI COACH</span>
          </div>
        </div>

        {/* Overview Section Card */}
        <div className="border rounded-2xl p-6 shadow-inner grid grid-cols-1 md:grid-cols-12 gap-6 items-center" style={{ backgroundColor: '#020617', borderColor: '#1e293b' }}>
          
          {/* Candidate Profile Details */}
          <div className="md:col-span-6 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold shadow-lg shrink-0" style={{ background: 'linear-gradient(to top right, #10b981, #2dd4bf)', color: '#020617' }}>
              {getInitials(report.candidateName)}
            </div>
            <div>
              <h2 className="text-xl font-bold" style={{ color: '#ffffff' }}>{report.candidateName}</h2>
              <div className="mt-2 text-xs" style={{ color: '#94a3b8' }}>
                <span className="font-semibold uppercase tracking-wider block text-[10px]" style={{ color: '#64748b' }}>
                  Skills Assessed
                </span>
                <p className="font-medium mt-0.5" style={{ color: '#cbd5e1' }}>{report.skillsAssessed}</p>
              </div>
            </div>
          </div>

          {/* Key Metrics Stats Badges */}
          <div className="md:col-span-6 grid grid-cols-3 gap-3 text-center">
            
            {/* Overall Score */}
            <div className="border p-3.5 rounded-xl" style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}>
              <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: '#94a3b8' }}>
                Overall Score
              </span>
              <span className="text-xl font-black mt-1 block" style={{ color: '#34d399' }}>
                {report.overallScore}/10
              </span>
            </div>

            {/* Total Time */}
            <div className="border p-3.5 rounded-xl" style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}>
              <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: '#94a3b8' }}>
                Total Time
              </span>
              <span className="text-xl font-bold mt-1 block" style={{ color: '#f8fafc' }}>
                {report.totalTimeMinutes} Mins
              </span>
            </div>

            {/* Questions Asked */}
            <div className="border p-3.5 rounded-xl" style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}>
              <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: '#94a3b8' }}>
                Questions
              </span>
              <span className="text-xl font-bold mt-1 block" style={{ color: '#f8fafc' }}>
                {report.totalQuestionsAsked}
              </span>
            </div>
          </div>
        </div>

        {/* Proctoring Warning Summary Banner (If any warnings occurred) */}
        {misalignmentCount > 0 && (
          <div className="p-4 rounded-2xl border text-xs flex items-center gap-3" style={{ backgroundColor: 'rgba(69, 26, 3, 0.4)', borderColor: 'rgba(245, 158, 11, 0.4)', color: '#fcd34d' }}>
            <ShieldAlert className="w-5 h-5 shrink-0" style={{ color: '#fbbf24' }} />
            <div>
              <span className="font-bold">Proctoring Note:</span> {misalignmentCount} face misalignment event(s) recorded during this session.
            </div>
          </div>
        )}

        {/* Section Wise Rating (Grid of score cards) */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#94a3b8' }}>
            Section Wise Rating
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {report.sectionRatings.map((sec, idx) => (
              <div
                key={idx}
                className="border p-4 rounded-xl space-y-2"
                style={{ backgroundColor: '#020617', borderColor: '#1e293b' }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold truncate" style={{ color: '#e2e8f0' }}>{sec.sectionName}</span>
                  <span className="font-bold" style={{ color: '#34d399' }}>{sec.scoreOutOf10}/10</span>
                </div>

                {/* Horizontal Progress Bar */}
                <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#1e293b' }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ background: 'linear-gradient(to right, #10b981, #2dd4bf)', width: `${(sec.scoreOutOf10 / 10) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Feedback on Evaluation Parameters */}
        <div className="space-y-4 pt-4 border-t" style={{ borderColor: '#1e293b' }}>
          <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#94a3b8' }}>
            Detailed Feedback on Evaluation Parameters
          </h3>

          <div className="space-y-6">
            {report.detailedFeedback.map((item, idx) => (
              <div
                key={idx}
                className="border rounded-2xl p-6 space-y-6"
                style={{ backgroundColor: '#020617', borderColor: '#1e293b' }}
              >
                {/* Section Header with Circular Progress Badge */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: '#1e293b' }}>
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold" style={{ color: '#ffffff' }}>{item.sectionName}</span>
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase" style={{ backgroundColor: '#1e293b', color: '#94a3b8' }}>
                      Weightage: {item.weightage}
                    </span>
                  </div>

                  {/* Circular Score Indicator */}
                  <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border" style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}>
                    <div className="relative w-8 h-8 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90">
                        <circle
                          cx="16"
                          cy="16"
                          r="12"
                          stroke="#1e293b"
                          strokeWidth="3"
                          fill="transparent"
                        />
                        <circle
                          cx="16"
                          cy="16"
                          r="12"
                          stroke="#34d399"
                          strokeWidth="3"
                          fill="transparent"
                          strokeDasharray={75}
                          strokeDashoffset={75 - (75 * item.scoreOutOf10) / 10}
                        />
                      </svg>
                      <span className="absolute text-[10px] font-bold" style={{ color: '#34d399' }}>
                        {item.scoreOutOf10}
                      </span>
                    </div>
                    <span className="text-xs font-bold" style={{ color: '#cbd5e1' }}>/10</span>
                  </div>
                </div>

                {/* Key Competencies & Areas of Improvement */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  
                  {/* Key Competencies */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[11px]" style={{ color: '#34d399' }}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: '#34d399' }} />
                      <span>Key Competencies</span>
                    </div>
                    <ul className="space-y-2 leading-relaxed pl-1" style={{ color: '#cbd5e1' }}>
                      {item.keyCompetencies.map((comp, cIdx) => (
                        <li key={cIdx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: '#34d399' }} />
                          <span>{comp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Areas of Improvement */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[11px]" style={{ color: '#fbbf24' }}>
                      <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#fbbf24' }} />
                      <span>Areas of Improvement</span>
                    </div>
                    <ul className="space-y-2 leading-relaxed pl-1" style={{ color: '#cbd5e1' }}>
                      {item.areasOfImprovement.map((imp, iIdx) => (
                        <li key={iIdx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: '#fbbf24' }} />
                          <span>{imp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
