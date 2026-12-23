import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Offer } from '../models/Offer.js';
import { recordActivity } from '../services/activityService.js';
import { OFFER_STATUSES } from '../utils/constants.js';
import { AppError, asyncHandler, parsePagination, sendSuccess } from '../utils/http.js';
import {
  createOfferSchema,
  updateOfferSchema,
  updateOfferStatusSchema,
} from '../validators/schemas.js';

export const listOffers = asyncHandler(async (req, res) => {
  const { status, applicationId } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 50, 200);

  const filter = {};
  if (status && status !== 'All') {
    if (!OFFER_STATUSES.includes(status)) {
      throw new AppError('Invalid offer status filter.', 400);
    }
    filter.status = status;
  }
  if (applicationId && applicationId !== 'All') {
    if (!mongoose.isValidObjectId(applicationId)) {
      throw new AppError('Invalid application ID filter.', 400);
    }
    filter.application = applicationId;
  }

  const [offers, total, statusCounts] = await Promise.all([
    Offer.find(filter)
      .populate({
        path: 'application',
        select: 'stage referenceCode candidate job',
        populate: [
          { path: 'candidate', select: 'fullName email' },
          { path: 'job', select: 'title department location' },
        ],
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Offer.countDocuments(filter),
    Offer.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const statusSummary = { All: 0 };
  for (const s of OFFER_STATUSES) statusSummary[s] = 0;
  for (const row of statusCounts) {
    if (row._id in statusSummary) {
      statusSummary[row._id] = row.count;
      statusSummary.All += row.count;
    }
  }

  return sendSuccess(res, {
    offers,
    statusSummary,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const createOffer = asyncHandler(async (req, res) => {
  const input = createOfferSchema.parse(req.body);
  if (!mongoose.isValidObjectId(input.applicationId)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findById(input.applicationId)
    .populate('candidate', 'fullName')
    .populate('job', 'title');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }
  if (['Rejected', 'Withdrawn'].includes(application.stage)) {
    throw new AppError(`Cannot create an offer for a ${application.stage} application.`, 400);
  }

  const offer = await Offer.create({
    application: application._id,
    compensationAmount: input.compensationAmount,
    currency: input.currency,
    joiningDate: input.joiningDate,
    issuedAt: input.issuedAt || new Date(),
    expiresAt: input.expiresAt,
    status: input.status,
    notes: input.notes,
    createdBy: req.user._id,
  });

  // Synchronize application stage when an offer is created
  if (['Applied', 'Screening', 'Shortlisted', 'Interview'].includes(application.stage)) {
    application.stage = 'Offer';
    application.stageHistory.push({
      stage: 'Offer',
      changedAt: new Date(),
      changedBy: req.user._id,
      note: `Offer created (${input.currency} ${input.compensationAmount.toLocaleString()})`,
    });
    await application.save();
  }

  await recordActivity({
    actor: req.user,
    action: 'offer.created',
    category: 'offer',
    entityType: 'Offer',
    entityId: offer._id,
    summary: `Created ${input.status} offer for ${
      application.candidate?.fullName || 'Candidate'
    } (${application.job?.title || 'Job'}).`,
    metadata: { currency: input.currency, status: input.status },
  });

  await offer.populate({
    path: 'application',
    select: 'stage referenceCode candidate job',
    populate: [
      { path: 'candidate', select: 'fullName email' },
      { path: 'job', select: 'title department location' },
    ],
  });

  return sendSuccess(res, { offer }, 'Offer created successfully', 201);
});

export const updateOffer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid offer ID.', 400);
  }
  const input = updateOfferSchema.parse(req.body);
  const offer = await Offer.findById(id).populate({
    path: 'application',
    select: 'candidate job',
    populate: [
      { path: 'candidate', select: 'fullName' },
      { path: 'job', select: 'title' },
    ],
  });

  if (!offer) {
    throw new AppError('Offer not found.', 404);
  }

  const nextIssued = input.issuedAt || offer.issuedAt;
  const nextExpires = input.expiresAt || offer.expiresAt;
  if (nextExpires <= nextIssued) {
    throw new AppError('Expiry date must be after the offer date.', 400, [
      { field: 'expiresAt', message: 'Expiry date must be after issued date' },
    ]);
  }

  Object.assign(offer, input);
  await offer.save();

  await recordActivity({
    actor: req.user,
    action: 'offer.updated',
    category: 'offer',
    entityType: 'Offer',
    entityId: offer._id,
    summary: `Updated offer for ${offer.application?.candidate?.fullName || 'Candidate'}.`,
  });

  return sendSuccess(res, { offer }, 'Offer updated successfully');
});

export const updateOfferStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid offer ID.', 400);
  }
  const { status } = updateOfferStatusSchema.parse(req.body);

  const offer = await Offer.findById(id);
  if (!offer) {
    throw new AppError('Offer not found.', 404);
  }

  const application = await Application.findById(offer.application)
    .populate('candidate', 'fullName')
    .populate('job', 'title');

  const previousStatus = offer.status;
  offer.status = status;
  await offer.save();

  // Keep application stage consistent on decisive offer outcomes
  if (application) {
    if (status === 'Accepted' && application.stage !== 'Hired') {
      application.stage = 'Hired';
      application.stageHistory.push({
        stage: 'Hired',
        changedAt: new Date(),
        changedBy: req.user._id,
        note: 'Offer accepted',
      });
      await application.save();
    } else if (status === 'Sent' && ['Interview', 'Shortlisted'].includes(application.stage)) {
      application.stage = 'Offer';
      application.stageHistory.push({
        stage: 'Offer',
        changedAt: new Date(),
        changedBy: req.user._id,
        note: 'Offer marked as Sent (tracked in platform)',
      });
      await application.save();
    }
  }

  await recordActivity({
    actor: req.user,
    action: 'offer.status_changed',
    category: 'offer',
    entityType: 'Offer',
    entityId: offer._id,
    summary: `Offer for ${application?.candidate?.fullName || 'Candidate'} (${
      application?.job?.title || 'Job'
    }) changed from ${previousStatus} to ${status}.`,
    metadata: { from: previousStatus, to: status },
  });

  await offer.populate({
    path: 'application',
    select: 'stage referenceCode candidate job',
    populate: [
      { path: 'candidate', select: 'fullName email' },
      { path: 'job', select: 'title department location' },
    ],
  });

  return sendSuccess(res, { offer }, `Offer status updated to ${status}`);
});
