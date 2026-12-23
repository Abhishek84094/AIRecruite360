import { Activity } from '../models/Activity.js';
import { Feedback } from '../models/Feedback.js';
import { recordActivity } from '../services/activityService.js';
import { AppError, asyncHandler, parsePagination, sendSuccess } from '../utils/http.js';
import { feedbackSchema } from '../validators/schemas.js';

const ALLOWED_ACTIVITY_CATEGORIES = [
  'job',
  'application',
  'stage',
  'interview',
  'offer',
  'ai',
  'settings',
  'feedback',
];

export const listActivities = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 25, 100);

  const filter = {};
  if (category !== undefined && category !== 'All' && category !== '') {
    if (typeof category !== 'string' || !ALLOWED_ACTIVITY_CATEGORIES.includes(category)) {
      throw new AppError('Invalid activity category filter.', 400);
    }
    filter.category = category;
  }

  const [activities, total] = await Promise.all([
    Activity.find(filter)
      .populate('actor', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Activity.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    activities,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const submitFeedback = asyncHandler(async (req, res) => {
  const input = feedbackSchema.parse(req.body);
  const feedback = await Feedback.create({
    user: req.user._id,
    category: input.category,
    message: input.message,
    status: 'New',
  });

  await recordActivity({
    actor: req.user,
    action: 'feedback.submitted',
    category: 'feedback',
    entityType: 'Feedback',
    entityId: feedback._id,
    summary: `Submitted ${input.category} feedback.`,
  });

  return sendSuccess(res, { feedback }, 'Feedback saved successfully', 201);
});

export const listMyFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  return sendSuccess(res, { feedback: items });
});
