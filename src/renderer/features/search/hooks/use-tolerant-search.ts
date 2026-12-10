import {
    useQueries,
    UseQueryOptions,
    useSuspenseQuery,
    UseSuspenseQueryOptions,
} from '@tanstack/react-query';
import { useMemo } from 'react';

import { buildTolerantSearchQueries, rankTolerantSearchItems } from '../utils/tolerant-search';

import { albumQueries } from '/@/renderer/features/albums/api/album-api';
import { artistsQueries } from '/@/renderer/features/artists/api/artists-api';
import { songsQueries } from '/@/renderer/features/songs/api/songs-api';
import {
    AlbumArtistListQuery,
    AlbumListQuery,
    LibraryItem,
    SongListQuery,
} from '/@/shared/types/domain-types';

/**
 * How many candidates each relaxed query may return. Enough to find a match without
 * pulling a whole library page per relaxed term.
 */
const TOLERANT_CANDIDATE_LIMIT = 100;

/**
 * Upper bound on the merged candidate pool, so ranking stays cheap on huge libraries.
 */
const MAX_MERGED_CANDIDATES = 500;

export interface TolerantSearchResult {
    isFallback: boolean;
    isLoading: boolean;
    items: unknown[];
    truncated: boolean;
}

export interface UseTolerantSearchArgs {
    itemsPerPage: number;
    itemType: LibraryItem;
    query: ListQuery;
    serverId: string;
}

type ListQuery = AlbumArtistListQuery | AlbumListQuery | SongListQuery;

type ListQueryOptions = UseQueryOptions<PaginatedList, Error, PaginatedList, readonly unknown[]>;

interface PaginatedList {
    items: unknown[];
    startIndex: number;
    totalRecordCount: null | number;
}

type SuspenseListQueryOptions = UseSuspenseQueryOptions<
    PaginatedList,
    Error,
    PaginatedList,
    readonly unknown[]
>;

const getListOptions = (
    itemType: LibraryItem,
    query: ListQuery,
    serverId: string,
): ListQueryOptions => {
    switch (itemType) {
        case LibraryItem.ALBUM: {
            return albumQueries.list({
                query: query as AlbumListQuery,
                serverId,
            }) as unknown as ListQueryOptions;
        }
        case LibraryItem.ALBUM_ARTIST: {
            return artistsQueries.albumArtistList({
                query: query as AlbumArtistListQuery,
                serverId,
            }) as unknown as ListQueryOptions;
        }
        case LibraryItem.SONG: {
            return songsQueries.list({
                query: query as SongListQuery,
                serverId,
            }) as unknown as ListQueryOptions;
        }
        default: {
            throw new Error(`Tolerant search is not implemented for item type "${itemType}"`);
        }
    }
};

const getItemId = (item: unknown): null | string => {
    if (!item || typeof item !== 'object' || !('id' in item)) {
        return null;
    }

    const id = (item as { id?: unknown }).id;

    return typeof id === 'string' ? id : null;
};

/**
 * Runs the strict server query and, only when it finds nothing, a handful of relaxed
 * queries whose results are merged, de-duplicated and ranked locally.
 */
export const useTolerantSearch = ({
    itemsPerPage,
    itemType,
    query,
    serverId,
}: UseTolerantSearchArgs): TolerantSearchResult => {
    const searchTerm = (query.searchTerm ?? '').trim();

    const firstPageQuery = useMemo(
        () => ({ ...query, limit: itemsPerPage, startIndex: 0 }),
        [itemsPerPage, query],
    );

    const strictResult = useSuspenseQuery(
        getListOptions(itemType, firstPageQuery, serverId) as SuspenseListQueryOptions,
    );

    const strictItems = strictResult.data.items;
    const strictCount = strictResult.data.totalRecordCount ?? strictItems.length;

    // A term the server matched is trusted as-is: its ordering is better than anything we
    // could compute locally and no extra requests are needed.
    const isFallback = searchTerm.length > 0 && strictCount === 0;

    const relaxedTerms = useMemo(
        () => (isFallback ? buildTolerantSearchQueries(searchTerm) : []),
        [isFallback, searchTerm],
    );

    const relaxedQueries = useQueries({
        queries: relaxedTerms.map((relaxedTerm) =>
            getListOptions(
                itemType,
                {
                    ...query,
                    limit: TOLERANT_CANDIDATE_LIMIT,
                    searchTerm: relaxedTerm,
                    startIndex: 0,
                },
                serverId,
            ),
        ),
    });

    const isLoading = relaxedQueries.some((result) => result.isLoading);

    const { items, truncated } = useMemo(() => {
        if (!isFallback) {
            return { items: strictItems, truncated: false };
        }

        const candidates = new Map<string, unknown>();

        for (const result of relaxedQueries) {
            for (const item of result.data?.items ?? []) {
                const id = getItemId(item);

                if (id && !candidates.has(id)) {
                    candidates.set(id, item);
                }
            }
        }

        const truncated = candidates.size > MAX_MERGED_CANDIDATES;
        const candidateList = [...candidates.values()];

        return {
            items: rankTolerantSearchItems(
                truncated ? candidateList.slice(0, MAX_MERGED_CANDIDATES) : candidateList,
                searchTerm,
                itemType,
            ),
            truncated,
        };
    }, [isFallback, itemType, relaxedQueries, searchTerm, strictItems]);

    return { isFallback, isLoading, items, truncated };
};
