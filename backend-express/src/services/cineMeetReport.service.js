import CineMeetReport from '../models/CineMeetReport.js';
import Customer from '../models/Customer.js';
import ProfileCard from '../models/ProfileCard.js';
import Message from '../models/Message.js';
import Match from '../models/Match.js';
import Admin from '../models/Admin.js';
import {
  CineMeetReportStatus,
  CineMeetReportTargetType,
} from '../constants/enums.js';
import ApiError from '../utils/apiError.util.js';

const ACTIVE_STATUSES = [CineMeetReportStatus.PENDING, CineMeetReportStatus.REVIEWING];

const normalize = (val) => (val && String(val).trim() ? String(val).trim() : null);
const firstNonBlank = (preferred, fallback) =>
  preferred && String(preferred).trim() ? preferred : fallback || null;

const resolveDisplayName = (customer, profile) =>
  profile?.displayName?.trim() ? profile.displayName : customer?.fullName || '';

const resolveAvatar = (customer, profile) =>
  profile?.avatarUrl?.trim() ? profile.avatarUrl : customer?.avatarUrl || null;

const buildMessageEvidence = async (report) => {
  const reportedMessage = report.reportedMessage;
  const matchId = report.matchIdSnapshot;
  if (!reportedMessage || !matchId) return [];

  const [before, after] = await Promise.all([
    Message.find({
      match: matchId,
      sentAt: { $lte: reportedMessage.sentAt },
      _id: { $ne: reportedMessage._id },
    })
      .populate('sender')
      .sort({ sentAt: -1 })
      .limit(4),
    Message.find({
      match: matchId,
      sentAt: { $gt: reportedMessage.sentAt },
    })
      .populate('sender')
      .sort({ sentAt: 1 })
      .limit(3),
  ]);

  const context = [...before.reverse(), reportedMessage, ...after];
  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: context.map((message) => message.sender?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  const results = [];

  for (const msg of context) {
    const senderProfile = profileByOwner.get(msg.sender?._id?.toString());
    const isTarget = msg._id.toString() === reportedMessage._id.toString();
    results.push({
      id: msg._id.toString(),
      senderId: msg.sender?._id ? msg.sender._id.toString() : null,
      senderName: resolveDisplayName(msg.sender, senderProfile),
      content: isTarget
        ? firstNonBlank(report.messageContentSnapshot, msg.content)
        : msg.content,
      sentAt: msg.sentAt,
      reportedMessage: isTarget,
    });
  }
  return results;
};

const toResponse = async (report, includeEvidence = false, profileByOwner = null) => {
  const reportedUser = report.reportedUser;
  const reportedProfile = reportedUser
    ? profileByOwner
      ? profileByOwner.get(reportedUser._id.toString())
      : await ProfileCard.findOne({ ownerCustomer: reportedUser._id })
    : null;
  const message = report.reportedMessage;
  const admin = report.reviewedBy;

  const reportedName = firstNonBlank(
    report.reportedUserNameSnapshot,
    resolveDisplayName(reportedUser, reportedProfile)
  );
  const reportedEmail = firstNonBlank(
    report.reportedUserEmailSnapshot,
    reportedUser?.email
  );
  const reportedAvatar = firstNonBlank(
    report.reportedUserAvatarSnapshot,
    resolveAvatar(reportedUser, reportedProfile)
  );
  const messageContent = firstNonBlank(
    report.messageContentSnapshot,
    message?.content
  );
  const matchId = report.matchIdSnapshot
    ? report.matchIdSnapshot.toString()
    : message?.match
    ? message.match.toString()
    : null;

  return {
    id: report._id.toString(),
    targetType: report.targetType,
    reason: report.reason,
    description: report.description || null,
    status: report.status,
    createdAt: report.createdAt,
    reporterId: report.reporter?._id ? report.reporter._id.toString() : null,
    reporterName: report.reporter?.fullName || '',
    reporterEmail: report.reporter?.email || '',
    reportedUserId: reportedUser?._id ? reportedUser._id.toString() : null,
    reportedUserName: reportedName,
    reportedUserEmail: reportedEmail,
    reportedUserAvatar: reportedAvatar,
    reportedUserAge: report.reportedUserAgeSnapshot ?? null,
    reportedUserBio: report.reportedUserBioSnapshot || null,
    messageId: message?._id ? message._id.toString() : null,
    messageContent,
    messageSentAt: report.messageSentAtSnapshot || message?.sentAt || null,
    matchId,
    reviewedById: admin?._id ? admin._id.toString() : null,
    reviewedByName: admin?.fullName || null,
    reviewStartedAt: report.reviewStartedAt || null,
    resolvedAt: report.resolvedAt || null,
    resolutionNote: report.resolutionNote || null,
    evidenceMessages: includeEvidence ? await buildMessageEvidence(report) : [],
  };
};

const toMyReportResponse = async (report, profileByOwner = null) => {
  const reportedUser = report.reportedUser;
  const reportedProfile = reportedUser
    ? profileByOwner
      ? profileByOwner.get(reportedUser._id.toString())
      : await ProfileCard.findOne({ ownerCustomer: reportedUser._id })
    : null;
  const message = report.reportedMessage;

  return {
    id: report._id.toString(),
    targetType: report.targetType,
    reason: report.reason,
    description: report.description || null,
    status: report.status,
    createdAt: report.createdAt,
    reportedUserId: reportedUser?._id ? reportedUser._id.toString() : null,
    reportedUserName: firstNonBlank(
      report.reportedUserNameSnapshot,
      resolveDisplayName(reportedUser, reportedProfile)
    ),
    reportedUserAvatar: firstNonBlank(
      report.reportedUserAvatarSnapshot,
      resolveAvatar(reportedUser, reportedProfile)
    ),
    messageId: message?._id ? message._id.toString() : null,
    messageContent: firstNonBlank(report.messageContentSnapshot, message?.content),
    reviewStartedAt: report.reviewStartedAt || null,
    resolvedAt: report.resolvedAt || null,
    resolutionNote: report.resolutionNote || null,
  };
};

export const create = async (email, request) => {
  const reporter = await Customer.findOne({ email });
  if (!reporter) throw new ApiError(404, 'Không tìm thấy thành viên');

  const reporterProfile = await ProfileCard.findOne({ ownerCustomer: reporter._id });
  if (!reporterProfile || !reporterProfile.cineMeetEnabled) {
    throw new ApiError(403, 'Vui lòng bật CineMeet trước khi gửi báo cáo');
  }

  const { reportedUserId, messageId, reason, description } = request;
  if ((!reportedUserId && !messageId) || (reportedUserId && messageId)) {
    throw new ApiError(400, 'Vui lòng chọn một người dùng hoặc tin nhắn cần báo cáo');
  }

  const reportData = {
    reporter: reporter._id,
    reason,
    description: normalize(description),
    status: CineMeetReportStatus.PENDING,
    createdAt: new Date(),
  };

  let targetUser = null;
  let targetMessage = null;

  if (messageId) {
    targetMessage = await Message.findById(messageId).populate('sender');
    if (!targetMessage) throw new ApiError(404, 'Không tìm thấy tin nhắn');

    const match = targetMessage.match ? await Match.findById(targetMessage.match) : null;
    const canAccess =
      match &&
      (match.customerA.toString() === reporter._id.toString() ||
        match.customerB.toString() === reporter._id.toString());

    if (!canAccess) {
      throw new ApiError(403, 'Bạn không có quyền báo cáo tin nhắn này');
    }
    if (targetMessage.sender._id.toString() === reporter._id.toString()) {
      throw new ApiError(400, 'Bạn không thể báo cáo nội dung của chính mình');
    }

    const dup = await CineMeetReport.exists({
      reporter: reporter._id,
      reportedMessage: messageId,
      status: { $in: ACTIVE_STATUSES },
    });
    if (dup) {
      throw new ApiError(409, 'Báo cáo tương tự đang được xử lý. Vui lòng chờ kết quả.');
    }

    reportData.targetType = CineMeetReportTargetType.MESSAGE;
    reportData.reportedMessage = targetMessage._id;
    reportData.reportedUser = targetMessage.sender._id;
    targetUser = targetMessage.sender;
  } else {
    if (String(reportedUserId) === reporter._id.toString()) {
      throw new ApiError(400, 'Bạn không thể báo cáo chính tài khoản của mình');
    }
    targetUser = await Customer.findById(reportedUserId);
    if (!targetUser) throw new ApiError(404, 'Không tìm thấy người dùng cần báo cáo');

    const targetProfile = await ProfileCard.findOne({ ownerCustomer: targetUser._id });
    if (!targetProfile) throw new ApiError(404, 'Người dùng không có hồ sơ CineMeet');

    const dup = await CineMeetReport.exists({
      reporter: reporter._id,
      reportedUser: reportedUserId,
      reportedMessage: null,
      status: { $in: ACTIVE_STATUSES },
    });
    if (dup) {
      throw new ApiError(409, 'Báo cáo tương tự đang được xử lý. Vui lòng chờ kết quả.');
    }

    reportData.targetType = CineMeetReportTargetType.USER;
    reportData.reportedUser = targetUser._id;
  }

  const targetProfile = await ProfileCard.findOne({ ownerCustomer: targetUser._id });
  reportData.reportedUserNameSnapshot = resolveDisplayName(targetUser, targetProfile);
  reportData.reportedUserEmailSnapshot = targetUser.email;
  reportData.reportedUserAvatarSnapshot = resolveAvatar(targetUser, targetProfile);
  reportData.reportedUserAgeSnapshot = targetProfile?.age ?? null;
  reportData.reportedUserBioSnapshot = normalize(targetProfile?.bio);

  if (targetMessage) {
    reportData.messageContentSnapshot = targetMessage.content;
    reportData.messageSentAtSnapshot = targetMessage.sentAt;
    reportData.matchIdSnapshot = targetMessage.match || null;
  }

  const created = await CineMeetReport.create(reportData);
  const populated = await CineMeetReport.findById(created._id)
    .populate('reporter')
    .populate('reportedUser')
    .populate('reportedMessage')
    .populate('reviewedBy');

  return toResponse(populated, false);
};

export const findAll = async (status) => {
  const filter = status ? { status } : {};
  const reports = await CineMeetReport.find(filter)
    .populate('reporter')
    .populate('reportedUser')
    .populate('reportedMessage')
    .populate('reviewedBy')
    .sort({ createdAt: -1 });

  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: reports.map((report) => report.reportedUser?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  return Promise.all(reports.map((report) => toResponse(report, false, profileByOwner)));
};

export const findMine = async (email) => {
  const reporter = await Customer.findOne({ email });
  if (!reporter) throw new ApiError(404, 'Không tìm thấy thành viên');

  const reports = await CineMeetReport.find({ reporter: reporter._id })
    .populate('reportedUser')
    .populate('reportedMessage')
    .sort({ createdAt: -1 });

  const profiles = await ProfileCard.find({ ownerCustomer: {
    $in: reports.map((report) => report.reportedUser?._id).filter(Boolean),
  } });
  const profileByOwner = new Map(profiles.map((profile) => [profile.ownerCustomer.toString(), profile]));
  return Promise.all(reports.map((report) => toMyReportResponse(report, profileByOwner)));
};

export const findById = async (id) => {
  const report = await CineMeetReport.findById(id)
    .populate('reporter')
    .populate('reportedUser')
    .populate({ path: 'reportedMessage', populate: { path: 'sender' } })
    .populate('reviewedBy');
  if (!report) throw new ApiError(404, 'Không tìm thấy báo cáo');
  return toResponse(report, true);
};

export const startReview = async (adminEmail, id) => {
  const report = await CineMeetReport.findById(id);
  if (!report) throw new ApiError(404, 'Không tìm thấy báo cáo');
  if (report.status !== CineMeetReportStatus.PENDING) {
    throw new ApiError(
      409,
      `Báo cáo không còn ở trạng thái PENDING. Trạng thái hiện tại: ${report.status}`
    );
  }

  const admin = await Admin.findOne({ email: adminEmail });
  if (!admin) throw new ApiError(403, 'Không tìm thấy tài khoản quản trị viên');

  report.status = CineMeetReportStatus.REVIEWING;
  report.reviewedBy = admin._id;
  report.reviewStartedAt = new Date();
  await report.save();
  return findById(id);
};

export const resolve = async (adminEmail, id, request) => {
  const report = await CineMeetReport.findById(id);
  if (!report) throw new ApiError(404, 'Không tìm thấy báo cáo');
  if (report.status !== CineMeetReportStatus.REVIEWING) {
    throw new ApiError(409, 'Chỉ có thể xử lý báo cáo đang ở trạng thái REVIEWING');
  }
  if (
    request.status !== CineMeetReportStatus.RESOLVED &&
    request.status !== CineMeetReportStatus.REJECTED
  ) {
    throw new ApiError(400, 'Kết quả xử lý phải là RESOLVED hoặc REJECTED');
  }

  const admin = await Admin.findOne({ email: adminEmail });
  if (!admin) throw new ApiError(403, 'Không tìm thấy tài khoản quản trị viên');

  report.status = request.status;
  report.reviewedBy = admin._id;
  report.resolutionNote = String(request.note || '').trim();
  report.resolvedAt = new Date();
  await report.save();
  return findById(id);
};
