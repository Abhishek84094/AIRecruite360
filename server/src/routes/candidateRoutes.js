import { Router } from 'express';
import {
  addCandidateNote,
  downloadCandidateResume,
  getCandidate,
  listCandidates,
  updateCandidate,
} from '../controllers/candidateController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listCandidates);
router.get('/:id', getCandidate);
router.patch('/:id', updateCandidate);
router.post('/:id/notes', addCandidateNote);
router.get('/:id/resume', downloadCandidateResume);

export default router;
