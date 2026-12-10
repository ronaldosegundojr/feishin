import { LibraryItem } from '/@/shared/types/domain-types';

/**
 * Helpers for the tolerant search fallback used by the search page.
 *
 * Music servers already fold case and accents, and they match words from their beginning
 * (a prefix), so a misspelled word (`falashi` -> `Falaschi`) returns nothing. When that
 * happens the app fetches a few relaxed candidates and ranks them locally with the scoring
 * functions below.
 *
 * Everything here is pure so it can be reasoned about without a server.
 */

const COMBINING_MARKS = /[\u0300-\u036f]/g;
const WORD_SEPARATOR = /[^\p{L}\p{N}]+/u;

const DEFAULT_MAX_TERMS = 6;
const DEFAULT_MIN_PREFIX_LENGTH = 3;
const DEFAULT_MIN_PROBED_TOKEN_LENGTH = 3;

/** Above this Dice coefficient two words are considered similar enough. */
const BIGRAM_SIMILARITY_THRESHOLD = 0.5;

export interface RelaxedSearchOptions {
    maxTerms?: number;
    minPrefixLength?: number;
    minProbedTokenLength?: number;
}

export interface TolerantSearchEntity {
    album?: string;
    albumArtists?: Array<{ name?: string }>;
    artists?: Array<{ name?: string }>;
    genres?: Array<{ name?: string }>;
    name?: string;
    releaseType?: string;
}

/**
 * Lowercases and strips diacritics so `Björk`, `bjork` and `BJÖRK` are the same text.
 */
export const normalizeSearchText = (value: string): string => {
    return value.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase();
};

/**
 * Splits text into lowercase, accent-free tokens. Punctuation separates words, so
 * `AC/DC` becomes `ac` + `dc` and `R.E.M.` becomes `r` + `e` + `m`.
 */
export const tokenizeSearchText = (value: string): string[] => {
    return normalizeSearchText(value)
        .split(WORD_SEPARATOR)
        .filter((token) => token.length > 0);
};

/**
 * Builds the candidate queries for a search that the server could not match.
 *
 * The server only matches prefixes of words, so the queries have to be words (or the
 * beginning of words) of the library:
 *
 * - every token is queried on its own, which is what saves a query with one correct word
 *   and one misspelled word (`brad suks` finds `Brad Sucks` through `brad`);
 * - the longest tokens are also queried with progressively shorter endings, which is what
 *   saves a misspelled word (`falashi` finds `Falaschi` through `falas`).
 *
 * Tokens shorter than `minProbedTokenLength` are left out because a two-letter prefix
 * matches almost everything. The result is capped by `maxTerms` because every term is a
 * request to the server.
 */
export const buildTolerantSearchQueries = (
    term: string,
    options: RelaxedSearchOptions = {},
): string[] => {
    const {
        maxTerms = DEFAULT_MAX_TERMS,
        minPrefixLength = DEFAULT_MIN_PREFIX_LENGTH,
        minProbedTokenLength = DEFAULT_MIN_PROBED_TOKEN_LENGTH,
    } = options;

    const tokens = tokenizeSearchText(term);

    if (tokens.length === 0) {
        return [];
    }

    const queries: string[] = [];
    const seen = new Set<string>();

    const addQuery = (value: string) => {
        if (queries.length >= maxTerms || seen.has(value)) {
            return;
        }

        seen.add(value);
        queries.push(value);
    };

    const probedTokens = tokens.filter((token) => token.length >= minProbedTokenLength);

    for (const token of probedTokens) {
        addQuery(token);
    }

    // Longest tokens first: they are the ones most likely to contain the typo, and their
    // shorter endings are the most useful extra queries.
    const tokensByLength = probedTokens
        .map((token, index) => ({ index, token }))
        .sort((a, b) => b.token.length - a.token.length || a.index - b.index);

    for (const { token } of tokensByLength) {
        for (let length = token.length - 1; length >= minPrefixLength; length -= 1) {
            addQuery(token.slice(0, length));

            if (queries.length >= maxTerms) {
                return queries;
            }
        }
    }

    return queries;
};

/**
 * Levenshtein distance that stops as soon as it is clear the distance is above `limit`.
 */
const boundedLevenshtein = (source: string, target: string, limit: number): number => {
    if (Math.abs(source.length - target.length) > limit) {
        return limit + 1;
    }

    let previous = Array.from({ length: target.length + 1 }, (_, index) => index);

    for (let sourceIndex = 1; sourceIndex <= source.length; sourceIndex += 1) {
        const current: number[] = [sourceIndex];
        let rowMinimum = sourceIndex;

        for (let targetIndex = 1; targetIndex <= target.length; targetIndex += 1) {
            const substitutionCost = source[sourceIndex - 1] === target[targetIndex - 1] ? 0 : 1;
            const value = Math.min(
                current[targetIndex - 1] + 1,
                previous[targetIndex] + 1,
                previous[targetIndex - 1] + substitutionCost,
            );

            current[targetIndex] = value;
            rowMinimum = Math.min(rowMinimum, value);
        }

        if (rowMinimum > limit) {
            return limit + 1;
        }

        previous = current;
    }

    return previous[target.length];
};

const getBigrams = (value: string): string[] => {
    const bigrams: string[] = [];

    for (let index = 0; index < value.length - 1; index += 1) {
        bigrams.push(value.slice(index, index + 2));
    }

    return bigrams;
};

/**
 * Dice coefficient over character bigrams. A cheap way to tell that `suks` and `sucks`
 * are related while keeping unrelated words apart.
 */
const bigramSimilarity = (source: string, target: string): number => {
    if (source === target) {
        return 1;
    }

    if (source.length < 2 || target.length < 2) {
        return 0;
    }

    const sourceBigrams = getBigrams(source);
    const targetBigrams = getBigrams(target);
    const remaining = targetBigrams.slice();
    let shared = 0;

    for (const bigram of sourceBigrams) {
        const index = remaining.indexOf(bigram);

        if (index !== -1) {
            shared += 1;
            remaining.splice(index, 1);
        }
    }

    return (2 * shared) / (sourceBigrams.length + targetBigrams.length);
};

const allowedEditDistance = (token: string): number => {
    if (token.length <= 2) {
        return 0;
    }

    if (token.length <= 4) {
        return 1;
    }

    if (token.length <= 8) {
        return 2;
    }

    return 3;
};

/**
 * Scores one query token against one word of a candidate. Returns 0 when they are not
 * similar enough. Exact and prefix matches rank above substrings, which rank above typos.
 */
const scoreTokenAgainstWord = (token: string, word: string): number => {
    if (token === word) {
        return 1;
    }

    if (word.startsWith(token)) {
        return 0.8 + 0.2 * (token.length / word.length);
    }

    if (token.length >= 3 && word.includes(token)) {
        return 0.6 + 0.2 * (token.length / word.length);
    }

    const limit = allowedEditDistance(token);

    if (limit > 0) {
        const distance = boundedLevenshtein(token, word, limit);

        if (distance <= limit) {
            return Math.max(0.4, 0.7 - distance * 0.1);
        }
    }

    if (token.length < 3) {
        return 0;
    }

    const similarity = bigramSimilarity(token, word);

    if (similarity < BIGRAM_SIMILARITY_THRESHOLD) {
        return 0;
    }

    return 0.5 * similarity;
};

/**
 * Scores a candidate against every query token. Each token must match somewhere (which
 * keeps word order irrelevant), and the result is the average of the best per-token
 * scores. Returns 0 when any token is unmatched.
 */
export const scoreTolerantCandidate = (queryTokens: string[], candidate: string): number => {
    if (queryTokens.length === 0) {
        return 0;
    }

    const candidateTokens = tokenizeSearchText(candidate);

    if (candidateTokens.length === 0) {
        return 0;
    }

    let total = 0;

    for (const queryToken of queryTokens) {
        let best = 0;

        for (const candidateToken of candidateTokens) {
            const score = scoreTokenAgainstWord(queryToken, candidateToken);

            if (score > best) {
                best = score;
            }

            if (best === 1) {
                break;
            }
        }

        if (best === 0) {
            return 0;
        }

        total += best;
    }

    return total / queryTokens.length;
};

const appendNames = (target: string[], entities?: Array<{ name?: string }>) => {
    if (!entities) {
        return;
    }

    for (const entity of entities) {
        if (entity.name) {
            target.push(entity.name);
        }
    }
};

/**
 * Collects the fields a user would expect to match, mirroring the fields used by
 * `createFuseForLibraryItem`.
 */
export const buildTolerantCandidateText = (item: unknown, itemType: LibraryItem): string => {
    if (!item || typeof item !== 'object') {
        return '';
    }

    const entity = item as TolerantSearchEntity;
    const parts: string[] = [];

    if (entity.name) {
        parts.push(entity.name);
    }

    switch (itemType) {
        case LibraryItem.ALBUM: {
            if (entity.releaseType) {
                parts.push(entity.releaseType);
            }

            appendNames(parts, entity.artists);
            appendNames(parts, entity.albumArtists);
            appendNames(parts, entity.genres);
            break;
        }
        case LibraryItem.ALBUM_ARTIST: {
            appendNames(parts, entity.genres);
            break;
        }
        case LibraryItem.PLAYLIST_SONG:
        case LibraryItem.QUEUE_SONG:
        case LibraryItem.SONG: {
            if (entity.album) {
                parts.push(entity.album);
            }

            appendNames(parts, entity.artists);
            appendNames(parts, entity.albumArtists);
            break;
        }
        default: {
            break;
        }
    }

    return parts.join(' ');
};

/**
 * Filters out unrelated candidates and orders the rest from the best match to the worst.
 */
export const rankTolerantSearchItems = <T>(
    items: T[],
    term: string,
    itemType: LibraryItem,
): T[] => {
    const queryTokens = tokenizeSearchText(term);

    if (queryTokens.length === 0) {
        return items;
    }

    return items
        .map((item) => ({
            item,
            score: scoreTolerantCandidate(queryTokens, buildTolerantCandidateText(item, itemType)),
        }))
        .filter((candidate) => candidate.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((candidate) => candidate.item);
};
