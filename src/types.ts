export type AnswerRating = 'Good' | 'OK' | 'Bad';

export interface InterviewQuestion {
  id: number;
  section: string; // e.g., "Self Introduction", "ReactJS", "System Design"
  questionText: string;
  expectedKeywords?: string[];
}

export interface QuestionAnswerRecord {
  questionId: number;
  section: string;
  questionText: string;
  userAnswer: string;
  rating: AnswerRating;
  feedback: string;
  scoreOutOf10: number;
  timeSpentSeconds: number;
}

export interface SectionRating {
  sectionName: string;
  scoreOutOf10: number;
  questionsCount: number;
}

export interface DetailedSectionFeedback {
  sectionName: string;
  weightage: string; // e.g., "25%", "N/A"
  scoreOutOf10: number;
  keyCompetencies: string[];
  areasOfImprovement: string[];
}

export interface EvaluationReport {
  candidateName: string;
  candidatePhotoUrl?: string;
  skillsAssessed: string; // Summary of skills evaluated
  overallScore: number; // e.g., 7.7 out of 10
  totalTimeMinutes: number;
  totalQuestionsAsked: number;
  sectionRatings: SectionRating[];
  detailedFeedback: DetailedSectionFeedback[];
  generatedAt: string;
}

export interface SessionState {
  candidateName: string;
  resumeText: string;
  resumeFileName: string;
  questions: InterviewQuestion[];
  currentQuestionIndex: number;
  records: QuestionAnswerRecord[];
  misalignmentCount: number;
  startTime: number; // timestamp
  endTime?: number;
  isCompleted: boolean;
  terminationReason?: 'completed' | 'misalignment_limit' | 'user_ended' | 'disconnected';
  report?: EvaluationReport;
}
