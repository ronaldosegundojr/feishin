import { Suspense, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router';

import {
    AlbumListView,
    OverrideAlbumListQuery,
} from '/@/renderer/features/albums/components/album-list-content';
import {
    AlbumArtistListView,
    OverrideAlbumArtistListQuery,
} from '/@/renderer/features/artists/components/album-artist-list-content';
import { TolerantSearchList } from '/@/renderer/features/search/components/tolerant-search-list';
import { AnimatedPage } from '/@/renderer/features/shared/components/animated-page';
import {
    OverrideSongListQuery,
    SongListView,
} from '/@/renderer/features/songs/components/song-list-content';
import { useCurrentServer, useListSettings } from '/@/renderer/store';
import { Spinner } from '/@/shared/components/spinner/spinner';
import {
    AlbumArtistListSort,
    AlbumListSort,
    LibraryItem,
    SongListSort,
    SortOrder,
} from '/@/shared/types/domain-types';
import { ItemListKey } from '/@/shared/types/types';

export const SearchContent = () => {
    const { itemType } = useParams() as { itemType: LibraryItem };

    return (
        <AnimatedPage>
            <Suspense fallback={<Spinner container />}>
                {itemType === LibraryItem.ALBUM && <AlbumSearch />}
                {itemType === LibraryItem.SONG && <SongSearch />}
                {itemType === LibraryItem.ALBUM_ARTIST && <ArtistSearch />}
            </Suspense>
        </AnimatedPage>
    );
};

const AlbumSearch = () => {
    const { display, grid, itemsPerPage, pagination, table } = useListSettings(ItemListKey.ALBUM);
    const [searchParams] = useSearchParams();
    const server = useCurrentServer();

    const albumQuery: OverrideAlbumListQuery = useMemo(
        () => ({
            searchTerm: searchParams.get('query') || '',
            sortBy: AlbumListSort.NAME,
            sortOrder: SortOrder.ASC,
        }),
        [searchParams],
    );

    return (
        <TolerantSearchList
            display={display}
            grid={grid}
            itemsPerPage={itemsPerPage}
            itemType={LibraryItem.ALBUM}
            listKey={ItemListKey.ALBUM}
            pagination={pagination}
            query={albumQuery}
            serverId={server.id}
            table={table}
        >
            <AlbumListView
                display={display}
                grid={grid}
                itemsPerPage={itemsPerPage}
                overrideQuery={albumQuery}
                pagination={pagination}
                table={table}
            />
        </TolerantSearchList>
    );
};

const SongSearch = () => {
    const { display, grid, itemsPerPage, pagination, table } = useListSettings(ItemListKey.SONG);
    const [searchParams] = useSearchParams();
    const server = useCurrentServer();

    const songQuery: OverrideSongListQuery = useMemo(
        () => ({
            searchTerm: searchParams.get('query') || '',
            sortBy: SongListSort.NAME,
            sortOrder: SortOrder.ASC,
        }),
        [searchParams],
    );

    return (
        <TolerantSearchList
            display={display}
            grid={grid}
            itemsPerPage={itemsPerPage}
            itemType={LibraryItem.SONG}
            listKey={ItemListKey.SONG}
            pagination={pagination}
            query={songQuery}
            serverId={server.id}
            table={table}
        >
            <SongListView
                display={display}
                grid={grid}
                itemsPerPage={itemsPerPage}
                overrideQuery={songQuery}
                pagination={pagination}
                table={table}
            />
        </TolerantSearchList>
    );
};

const ArtistSearch = () => {
    const { display, grid, itemsPerPage, pagination, table } = useListSettings(ItemListKey.ARTIST);
    const [searchParams] = useSearchParams();
    const server = useCurrentServer();

    const albumArtistQuery: OverrideAlbumArtistListQuery = useMemo(
        () => ({
            searchTerm: searchParams.get('query') || '',
            sortBy: AlbumArtistListSort.NAME,
            sortOrder: SortOrder.ASC,
        }),
        [searchParams],
    );

    return (
        <TolerantSearchList
            display={display}
            grid={grid}
            itemsPerPage={itemsPerPage}
            itemType={LibraryItem.ALBUM_ARTIST}
            listKey={ItemListKey.ALBUM_ARTIST}
            pagination={pagination}
            query={albumArtistQuery}
            serverId={server.id}
            table={table}
        >
            <AlbumArtistListView
                display={display}
                grid={grid}
                itemsPerPage={itemsPerPage}
                overrideQuery={albumArtistQuery}
                pagination={pagination}
                table={table}
            />
        </TolerantSearchList>
    );
};
