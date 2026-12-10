import type { ItemListSettings } from '/@/renderer/store';

import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './tolerant-search-list.module.css';

import { useGridRows } from '/@/renderer/components/item-list/helpers/use-grid-rows';
import { useItemListColumnReorder } from '/@/renderer/components/item-list/helpers/use-item-list-column-reorder';
import { useItemListColumnResize } from '/@/renderer/components/item-list/helpers/use-item-list-column-resize';
import { useItemListScrollPersist } from '/@/renderer/components/item-list/helpers/use-item-list-scroll-persist';
import { ItemGridList } from '/@/renderer/components/item-list/item-grid-list/item-grid-list';
import { ItemListWithPagination } from '/@/renderer/components/item-list/item-list-pagination/item-list-pagination';
import { useItemListPagination } from '/@/renderer/components/item-list/item-list-pagination/use-item-list-pagination';
import { ItemTableList } from '/@/renderer/components/item-list/item-table-list/item-table-list';
import { ItemTableListColumn } from '/@/renderer/components/item-list/item-table-list/item-table-list-column';
import { useTolerantSearch } from '/@/renderer/features/search/hooks/use-tolerant-search';
import { useGeneralSettings, usePlayerSong } from '/@/renderer/store';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { Text } from '/@/shared/components/text/text';
import {
    AlbumArtistListQuery,
    AlbumListQuery,
    LibraryItem,
    SongListQuery,
} from '/@/shared/types/domain-types';
import { ItemListKey, ListDisplayType, ListPaginationType } from '/@/shared/types/types';

interface TolerantSearchListProps {
    children: ReactNode;
    display: ListDisplayType;
    grid: ItemListSettings['grid'];
    itemsPerPage: number;
    itemType: LibraryItem;
    listKey: ItemListKey;
    pagination: ListPaginationType;
    query:
        | Omit<Partial<AlbumArtistListQuery>, 'limit' | 'startIndex'>
        | Omit<Partial<AlbumListQuery>, 'limit' | 'startIndex'>
        | Omit<Partial<SongListQuery>, 'limit' | 'startIndex'>;
    serverId: string;
    table: ItemListSettings['table'];
}

interface TolerantSearchResultsProps {
    display: ListDisplayType;
    grid: ItemListSettings['grid'];
    items: unknown[];
    itemsPerPage: number;
    itemType: LibraryItem;
    listKey: ItemListKey;
    pagination: ListPaginationType;
    searchTerm: string;
    table: ItemListSettings['table'];
    truncated: boolean;
}

/**
 * Wraps a regular search list and, only when the server found nothing for the query,
 * renders the locally ranked matches instead of an empty list.
 */
export const TolerantSearchList = ({
    children,
    display,
    grid,
    itemsPerPage,
    itemType,
    listKey,
    pagination,
    query,
    serverId,
    table,
}: TolerantSearchListProps) => {
    const { isFallback, isLoading, items, truncated } = useTolerantSearch({
        itemsPerPage,
        itemType,
        // The hook adds the pagination fields back before building the query.
        query: query as AlbumArtistListQuery | AlbumListQuery | SongListQuery,
        serverId,
    });

    if (!isFallback) {
        return <>{children}</>;
    }

    if (isLoading) {
        return <Spinner container />;
    }

    return (
        <TolerantSearchResults
            display={display}
            grid={grid}
            items={items}
            itemsPerPage={itemsPerPage}
            itemType={itemType}
            listKey={listKey}
            pagination={pagination}
            searchTerm={query.searchTerm ?? ''}
            table={table}
            truncated={truncated}
        />
    );
};

const TolerantSearchResults = ({
    display,
    grid,
    items,
    itemsPerPage,
    itemType,
    listKey,
    pagination,
    searchTerm,
    table,
    truncated,
}: TolerantSearchResultsProps) => {
    const { t } = useTranslation();
    const { currentPage, onChange } = useItemListPagination();
    const { enableGridMultiSelect } = useGeneralSettings();
    const { handleColumnReordered } = useItemListColumnReorder({ itemListKey: listKey });
    const { handleColumnResized } = useItemListColumnResize({ itemListKey: listKey });
    const pagesScroll = pagination === ListPaginationType.PAGINATED;
    const { handleOnScrollEnd, scrollOffset } = useItemListScrollPersist({ enabled: !pagesScroll });

    const rows = useGridRows(itemType, listKey, grid.size);
    const currentSong = usePlayerSong();

    if (items.length === 0) {
        return (
            <div className={styles.container}>
                <div className={styles.empty}>
                    <Text isMuted>{t('common.noResultsFromQuery')}</Text>
                </div>
            </div>
        );
    }

    const pageCount = Math.max(1, Math.ceil(items.length / itemsPerPage));
    const activePage = Math.min(currentPage, pageCount - 1);
    const startIndex = activePage * itemsPerPage;
    const visibleItems = pagesScroll ? items.slice(startIndex, startIndex + itemsPerPage) : items;

    const list =
        display === ListDisplayType.GRID ? (
            <ItemGridList
                currentPage={pagesScroll ? activePage : undefined}
                data={visibleItems}
                enableExpansion={itemType === LibraryItem.ALBUM}
                enableMultiSelect={enableGridMultiSelect}
                gap={grid.itemGap}
                initialTop={{
                    to: scrollOffset ?? 0,
                    type: 'offset',
                }}
                itemsPerRow={grid.itemsPerRowEnabled ? grid.itemsPerRow : undefined}
                itemType={itemType}
                onScrollEnd={handleOnScrollEnd}
                rows={rows}
                size={grid.size}
            />
        ) : (
            <ItemTableList
                activeRowId={itemType === LibraryItem.SONG ? currentSong?.id : undefined}
                autoFitColumns={table.autoFitColumns}
                CellComponent={ItemTableListColumn}
                columns={table.columns}
                data={visibleItems}
                enableAlternateRowColors={table.enableAlternateRowColors}
                enableExpansion={false}
                enableHeader={table.enableHeader}
                enableHorizontalBorders={table.enableHorizontalBorders}
                enableRowHoverHighlight={table.enableRowHoverHighlight}
                enableVerticalBorders={table.enableVerticalBorders}
                initialTop={{
                    to: scrollOffset ?? 0,
                    type: 'offset',
                }}
                itemType={itemType}
                onColumnReordered={handleColumnReordered}
                onColumnResized={handleColumnResized}
                onScrollEnd={handleOnScrollEnd}
                size={table.size}
                startRowIndex={pagesScroll ? startIndex : undefined}
            />
        );

    return (
        <div className={styles.container}>
            <div className={styles.note}>
                <Text isMuted size="sm">
                    {truncated
                        ? t('search.tolerantResultsCapped', { query: searchTerm })
                        : t('search.tolerantResults', { query: searchTerm })}
                </Text>
            </div>
            <div className={styles.list}>
                {pagesScroll ? (
                    <ItemListWithPagination
                        currentPage={activePage}
                        itemsPerPage={itemsPerPage}
                        onChange={onChange}
                        pageCount={pageCount}
                        totalItemCount={items.length}
                    >
                        {list}
                    </ItemListWithPagination>
                ) : (
                    list
                )}
            </div>
        </div>
    );
};
