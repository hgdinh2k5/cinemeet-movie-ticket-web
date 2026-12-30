import mongoose from 'mongoose';
import ApiError from '../../utils/apiError.util.js';
import { MovieStatus } from '../../constants/enums.js';

const escapeRegex = (str) => String(str).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class SearchByIdStrategy {
  isApplicable(req) {
    return Boolean(req.id && String(req.id).trim());
  }
  getFilter(req) {
    const rawId = String(req.id).trim();
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return { _id: null };
    }
    return { _id: new mongoose.Types.ObjectId(rawId) };
  }
}

export class SearchByNameStrategy {
  isApplicable(req) {
    return Boolean(req.keyword && req.keyword.trim());
  }
  getFilter(req) {
    const regex = new RegExp(escapeRegex(req.keyword), 'i');
    return { $or: [{ title: regex }, { englishTitle: regex }] };
  }
}

export class SearchByActorStrategy {
  isApplicable(req) {
    return Boolean(req.actor && req.actor.trim());
  }
  getFilter(req) {
    return { cast: new RegExp(escapeRegex(req.actor), 'i') };
  }
}

export class SearchByDirectorStrategy {
  isApplicable(req) {
    return Boolean(req.director && req.director.trim());
  }
  getFilter(req) {
    return { director: new RegExp(escapeRegex(req.director), 'i') };
  }
}

export class SearchByCountryStrategy {
  isApplicable(req) {
    return Boolean(req.country && req.country.trim());
  }
  getFilter(req) {
    return { country: new RegExp(escapeRegex(req.country), 'i') };
  }
}

export class SearchByLanguageStrategy {
  isApplicable(req) {
    return Boolean(req.language && req.language.trim());
  }
  getFilter(req) {
    return { language: new RegExp(escapeRegex(req.language), 'i') };
  }
}

export class SearchByAgeRatingStrategy {
  isApplicable(req) {
    return Boolean(req.ageRating && req.ageRating.trim());
  }
  getFilter(req) {
    return { ageRating: req.ageRating.trim().toUpperCase() };
  }
}

export class SearchByCreatedByStrategy {
  isApplicable(req) {
    return Boolean(req.createdBy && req.createdBy.trim());
  }
  getFilter(req) {
    return { createdBy: new RegExp(escapeRegex(req.createdBy), 'i') };
  }
}

export class SearchByDurationStrategy {
  isApplicable(req) {
    return req.minDuration != null || req.maxDuration != null;
  }
  getFilter(req) {
    const min = req.minDuration != null ? Number(req.minDuration) : null;
    const max = req.maxDuration != null ? Number(req.maxDuration) : null;
    if (min !== null && max !== null && min > max) {
      throw new ApiError(400, 'Thời lượng tối thiểu không được lớn hơn thời lượng tối đa');
    }
    const condition = {};
    if (min !== null) condition.$gte = min;
    if (max !== null) condition.$lte = max;
    return { duration: condition };
  }
}

export class SearchByGenreStrategy {
  isApplicable(req) {
    return Array.isArray(req.genreIds) && req.genreIds.length > 0;
  }
  getFilter(req) {
    const validIds = req.genreIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    return { genres: { $in: validIds } };
  }
}

export class SearchByReleaseDateStrategy {
  isApplicable(req) {
    return Boolean(req.releaseFrom || req.releaseTo);
  }
  getFilter(req) {
    const from = req.releaseFrom ? new Date(req.releaseFrom) : null;
    const to = req.releaseTo ? new Date(req.releaseTo) : null;
    if (from && to && from > to) {
      throw new ApiError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
    }
    const condition = {};
    if (from) condition.$gte = from;
    if (to) condition.$lte = to;
    return { releaseDate: condition };
  }
}

export class SearchByCreatedDateStrategy {
  isApplicable(req) {
    return Boolean(req.createdFrom || req.createdTo);
  }
  getFilter(req) {
    const condition = {};
    if (req.createdFrom) condition.$gte = new Date(req.createdFrom);
    if (req.createdTo) condition.$lte = new Date(req.createdTo);
    return { createdAt: condition };
  }
}

export class SearchByStatusStrategy {
  isApplicable() {
    return true;
  }
  getFilter(req) {
    if (req.status) {
      return { status: req.status };
    }
    if (!req.isAdminContext) {
      return { status: { $in: [MovieStatus.NOW_SHOWING, MovieStatus.COMING_SOON] } };
    }
    return {};
  }
}

export class SearchStrategyContext {
  constructor() {
    this.strategies = [
      new SearchByIdStrategy(),
      new SearchByNameStrategy(),
      new SearchByActorStrategy(),
      new SearchByDirectorStrategy(),
      new SearchByCountryStrategy(),
      new SearchByLanguageStrategy(),
      new SearchByAgeRatingStrategy(),
      new SearchByCreatedByStrategy(),
      new SearchByDurationStrategy(),
      new SearchByGenreStrategy(),
      new SearchByReleaseDateStrategy(),
      new SearchByCreatedDateStrategy(),
      new SearchByStatusStrategy(),
    ];
  }

  buildMongoQuery(searchRequest) {
    const conditions = this.strategies
      .filter((strategy) => strategy.isApplicable(searchRequest))
      .map((strategy) => strategy.getFilter(searchRequest))
      .filter((filter) => Object.keys(filter).length > 0);

    if (conditions.length === 0) return {};
    if (conditions.length === 1) return conditions[0];
    return { $and: conditions };
  }
}

export const movieSearchContext = new SearchStrategyContext();