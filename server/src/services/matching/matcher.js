function findEvidenceSnippet(text, term) {
  if (!text || !term) return '';
  const lowerText = text.toLowerCase();
  const idx = lowerText.indexOf(term.toLowerCase());
  if (idx === -1) return '';
  const start = Math.max(0, idx - 45);
  const end = Math.min(text.length, idx + term.length + 65);
  const raw = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '...' : ''}${raw}${end < text.length ? '...' : ''}`;
}

function skillMatchesSet(skill, textLower, skillSetLower) {
  const target = skill.trim().toLowerCase();
  if (!target) return false;
  if (skillSetLower.has(target)) return true;
  if (/^[a-z0-9]+$/i.test(target)) {
    const rx = new RegExp(`\\b${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return rx.test(textLower);
  }
  return textLower.includes(target);
}

/**
 * Deterministic candidate-job relevance scorer.
 * Score is strictly reproducible from resume text, candidate skills, and job requirements.
 */
export function computeDeterministicMatch({
  resumeText,
  candidateSkills = [],
  extractedSkills = [],
  job,
  projectTechnologies = [],
}) {
  const combinedText = `${resumeText || ''}\n${candidateSkills.join(' ')}\n${projectTechnologies.join(' ')}`;
  const textLower = combinedText.toLowerCase();
  const allSkillsLower = new Set(
    [...candidateSkills, ...extractedSkills, ...projectTechnologies]
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean)
  );

  const requiredSkills = (job?.requiredSkills || []).map((s) => s.trim()).filter(Boolean);
  const niceToHaveSkills = (job?.niceToHaveSkills || []).map((s) => s.trim()).filter(Boolean);

  const matchedSkills = [];
  const missingSkills = [];
  const evidence = [];

  for (const skill of requiredSkills) {
    if (skillMatchesSet(skill, textLower, allSkillsLower)) {
      matchedSkills.push(skill);
      const snippet = findEvidenceSnippet(resumeText, skill);
      evidence.push({
        skill,
        snippet: snippet || `Listed in candidate skills or project technologies.`,
        source: snippet ? 'Resume text' : 'Profile / Project',
      });
    } else {
      missingSkills.push(skill);
    }
  }

  const matchedNiceToHaveSkills = [];
  for (const skill of niceToHaveSkills) {
    if (skillMatchesSet(skill, textLower, allSkillsLower)) {
      matchedNiceToHaveSkills.push(skill);
    }
  }

  // Context score from job title and description keywords (>4 chars, unique)
  const stopWords = new Set([
    'about', 'above', 'across', 'after', 'build', 'building', 'candidate', 'company', 'could',
    'experience', 'including', 'joining', 'looking', 'must', 'other', 'please', 'position',
    'required', 'requirements', 'responsibilities', 'role', 'should', 'skills', 'strong',
    'team', 'their', 'these', 'those', 'through', 'using', 'while', 'with', 'work', 'working',
    'years',
  ]);
  const titleAndDescTerms = `${job?.title || ''} ${job?.department || ''} ${job?.description || ''}`
    .toLowerCase()
    .match(/[a-z][a-z0-9+#.-]{3,}/g) || [];
  const uniqueContextTerms = Array.from(new Set(titleAndDescTerms.filter((t) => !stopWords.has(t)))).slice(0, 25);
  const matchedContextTerms = uniqueContextTerms.filter((t) => textLower.includes(t));

  const requiredRatio = requiredSkills.length > 0 ? matchedSkills.length / requiredSkills.length : null;
  const niceRatio = niceToHaveSkills.length > 0 ? matchedNiceToHaveSkills.length / niceToHaveSkills.length : null;
  const contextRatio = uniqueContextTerms.length > 0 ? matchedContextTerms.length / uniqueContextTerms.length : 0;

  let requiredSkillsScore = 0;
  let niceToHaveScore = 0;
  let keywordContextScore = 0;
  let formula = '';

  if (requiredRatio !== null && niceRatio !== null) {
    requiredSkillsScore = Math.round(requiredRatio * 70);
    niceToHaveScore = Math.round(niceRatio * 20);
    keywordContextScore = Math.round(contextRatio * 10);
    formula = '70% required skills + 20% nice-to-have skills + 10% role keyword context';
  } else if (requiredRatio !== null) {
    requiredSkillsScore = Math.round(requiredRatio * 85);
    niceToHaveScore = 0;
    keywordContextScore = Math.round(contextRatio * 15);
    formula = '85% required skills + 15% role keyword context (no nice-to-have skills listed)';
  } else {
    requiredSkillsScore = 0;
    niceToHaveScore = 0;
    keywordContextScore = Math.round(contextRatio * 100);
    formula = '100% role keyword context (job has no structured required skills listed)';
  }

  const matchScore = Math.max(
    0,
    Math.min(100, requiredSkillsScore + niceToHaveScore + keywordContextScore)
  );

  const strengths = [];
  if (matchedSkills.length > 0) {
    strengths.push(
      `Matches ${matchedSkills.length}/${requiredSkills.length} required skill(s): ${matchedSkills.join(', ')}.`
    );
  }
  if (matchedNiceToHaveSkills.length > 0) {
    strengths.push(`Includes nice-to-have skill(s): ${matchedNiceToHaveSkills.join(', ')}.`);
  }
  if (projectTechnologies.length > 0) {
    strengths.push(`Submitted project archive includes: ${projectTechnologies.slice(0, 8).join(', ')}.`);
  }

  const gaps = [];
  if (missingSkills.length > 0) {
    gaps.push(`Not found in resume text/profile: ${missingSkills.join(', ')}.`);
  }
  if (!resumeText || resumeText.length < 40) {
    gaps.push('Very little extractable text was found in the uploaded resume file (it may be scanned or image-based).');
  }

  const suggestedQuestions = [];
  for (const skill of missingSkills.slice(0, 2)) {
    suggestedQuestions.push(`Can you describe any hands-on experience or transferable skills related to ${skill}?`);
  }
  for (const skill of matchedSkills.slice(0, 2)) {
    suggestedQuestions.push(`Walk through a production problem you solved using ${skill} and the trade-offs you made.`);
  }
  if (suggestedQuestions.length === 0) {
    suggestedQuestions.push(`Which past project best demonstrates your readiness for the ${job?.title || 'role'}?`);
  }

  return {
    matchScore,
    scoreBreakdown: {
      requiredSkillsScore,
      niceToHaveScore,
      keywordContextScore,
      formula,
    },
    matchedSkills,
    missingSkills,
    matchedNiceToHaveSkills,
    evidence: evidence.slice(0, 12),
    strengths,
    gaps,
    interviewQuestions: suggestedQuestions,
  };
}
