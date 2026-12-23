import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import mammoth from 'mammoth';

const require = createRequire(import.meta.url);
// Importing internal parser module skips pdf-parse's index.js debug fixture check
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const COMMON_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Vue', 'Angular', 'HTML', 'CSS', 'Tailwind CSS',
  'Node.js', 'Express', 'Express.js', 'MongoDB', 'Mongoose', 'PostgreSQL', 'MySQL', 'Redis',
  'GraphQL', 'REST API', 'Python', 'Django', 'Flask', 'FastAPI', 'Java', 'Spring Boot', 'C++',
  'C#', '.NET', 'Go', 'Rust', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD', 'Git',
  'GitHub Actions', 'Linux', 'Terraform', 'Jenkins', 'PyTorch', 'TensorFlow', 'Scikit-learn',
  'Machine Learning', 'Deep Learning', 'NLP', 'LLM', 'LangChain', 'RAG', 'Pandas', 'NumPy', 'SQL',
  'Data Analysis', 'Power BI', 'Tableau', 'Excel', 'Figma', 'Jest', 'Vitest', 'Playwright',
  'Cypress', 'Selenium', 'Testing', 'Agile', 'Scrum', 'System Design', 'Microservices', 'OAuth',
  'JWT', 'WebSockets', 'Vite', 'Redux', 'React Native', 'Flutter', 'Swift', 'Kotlin',
];

function escapeSkillRegex(skill) {
  return skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractSkillMentions(text, extraSkills = []) {
  if (!text) return [];
  const candidates = new Set([...COMMON_SKILLS, ...extraSkills.filter(Boolean)]);
  const found = [];
  for (const skill of candidates) {
    const trimmed = String(skill).trim();
    if (!trimmed || trimmed.length > 60) continue;
    const escaped = escapeSkillRegex(trimmed);
    const pattern = /^[a-z0-9]+$/i.test(trimmed)
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (pattern.test(text)) {
      found.push(trimmed);
    }
  }
  // Deduplicate case-insensitively while preserving readable casing
  const seen = new Set();
  return found.filter((s) => {
    const key = s.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extractSectionLines(text, headingPatterns, maxLines = 8) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const allHeadingRegex =
    /^(summary|objective|profile|skills|technical skills|core competencies|experience|work experience|employment|education|academic|projects|key projects|certifications|licenses|awards|publications|languages|references)\s*:?$/i;

  const matched = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (headingPatterns.some((rx) => rx.test(line))) {
      for (let j = i + 1; j < lines.length && matched.length < maxLines; j += 1) {
        const nextLine = lines[j];
        if (allHeadingRegex.test(nextLine)) break;
        if (nextLine.length >= 4 && nextLine.length <= 220) {
          matched.push(nextLine);
        }
      }
      if (matched.length > 0) break;
    }
  }
  return matched;
}

export async function extractResumeText(filePath, mimeType, originalName = '') {
  const ext = path.extname(originalName || filePath).toLowerCase();
  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const buffer = await fs.readFile(filePath);
    // Copy into a standalone Uint8Array with byteOffset 0 so pdf-parse's bundled
    // pdf.js v1 does not read from Node's shared Buffer slab pool offset.
    const standalone = new Uint8Array(buffer.byteLength);
    standalone.set(buffer);
    const parsed = await pdfParse(standalone);
    return String(parsed?.text || '').replace(/\u0000/g, '').trim();
  }
  if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ path: filePath });
    return String(result?.value || '').replace(/\u0000/g, '').trim();
  }
  throw new Error('Unsupported resume format for text extraction.');
}

export function extractStructuredResumeFields(text, jobSkills = []) {
  const normalizedText = String(text || '').trim();
  if (!normalizedText) {
    return {
      hasText: false,
      extractedSkills: [],
      extractedEducation: [],
      extractedExperience: [],
      extractedProjects: [],
      extractedCertifications: [],
      snippetCount: 0,
    };
  }

  const extractedSkills = extractSkillMentions(normalizedText, jobSkills);
  const extractedEducation = extractSectionLines(normalizedText, [
    /^(education|academic|qualifications)\s*:?$/i,
  ]);
  const extractedExperience = extractSectionLines(
    normalizedText,
    [/^(experience|work experience|employment|professional experience)\s*:?$/i],
    10
  );
  const extractedProjects = extractSectionLines(
    normalizedText,
    [/^(projects|key projects|selected projects|personal projects)\s*:?$/i],
    8
  );
  const extractedCertifications = extractSectionLines(
    normalizedText,
    [/^(certifications|licenses|certificates|credentials)\s*:?$/i],
    6
  );

  return {
    hasText: true,
    extractedSkills,
    extractedEducation,
    extractedExperience,
    extractedProjects,
    extractedCertifications,
    snippetCount:
      extractedEducation.length +
      extractedExperience.length +
      extractedProjects.length +
      extractedCertifications.length,
  };
}
