import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  InputAdornment,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useLocalization } from '../../localization/i18n';
import { toLocaleDigits } from '../../utilities/format';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { EmptyState } from './FeedbackStates';
import { clampPage, formatPaginationRange, slicePageRows } from './pagination';

export interface DataTableColumn<T> {
  readonly id: string;
  readonly label: string;
  readonly align?: 'left' | 'right' | 'center';
  readonly render: (row: T) => React.ReactNode;
}

export interface DataTableFilterOption {
  readonly value: string;
  readonly label: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder,
  searchAccessor,
  searchValue,
  onSearchChange,
  searchDebounceMs = 0,
  searchMode = 'includes',
  filterLabel,
  filterOptions,
  filterAccessor,
  filterValue: controlledFilterValue,
  onFilterChange,
  extraToolbarControls,
  hasActiveExternalFilters = false,
  onClearAllFilters,
  defaultRowsPerPage = 10,
  rowsPerPageOptions = [5, 10, 25],
  page: controlledPage,
  onPageChange,
  rowsPerPage: controlledRowsPerPage,
  onRowsPerPageChange,
  emptyTitle,
  emptyDescription,
  emptyAction,
  noMatchesTitle,
  noMatchesDescription,
  renderMobileCard,
}: {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchAccessor?: (row: T) => string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchDebounceMs?: number;
  searchMode?: 'includes' | 'prefix';
  filterLabel?: string;
  filterOptions?: readonly DataTableFilterOption[];
  filterAccessor?: (row: T) => string;
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  extraToolbarControls?: React.ReactNode;
  hasActiveExternalFilters?: boolean;
  onClearAllFilters?: () => void;
  defaultRowsPerPage?: number;
  rowsPerPageOptions?: number[];
  page?: number;
  onPageChange?: (nextPage: number) => void;
  rowsPerPage?: number;
  onRowsPerPageChange?: (nextLimit: number) => void;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: React.ReactNode;
  noMatchesTitle?: string;
  noMatchesDescription?: string;
  renderMobileCard?: (row: T) => React.ReactNode;
}) {
  const { dict, language } = useLocalization();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [internalSearch, setInternalSearch] = useState(searchValue ?? '');
  const [internalFilter, setInternalFilter] = useState(controlledFilterValue ?? 'ALL');
  const [internalPage, setInternalPage] = useState(0);
  const [internalRowsPerPage, setInternalRowsPerPage] = useState(defaultRowsPerPage);

  const isSearchControlled = typeof onSearchChange === 'function';
  const isFilterControlled = typeof onFilterChange === 'function';
  const isPageControlled = typeof onPageChange === 'function';
  const isRowsPerPageControlled = typeof onRowsPerPageChange === 'function';

  // Keep input text synchronized when external URL params change (e.g. Back/Forward or Clear).
  useEffect(() => {
    if (isSearchControlled && searchValue !== undefined) {
      setInternalSearch(searchValue);
    }
  }, [isSearchControlled, searchValue]);

  // Debounce external search callbacks when requested.
  useEffect(() => {
    if (!isSearchControlled || searchDebounceMs <= 0) return;
    if (internalSearch === (searchValue ?? '')) return;
    const handle = window.setTimeout(() => {
      onSearchChange(internalSearch);
    }, searchDebounceMs);
    return () => window.clearTimeout(handle);
  }, [internalSearch, isSearchControlled, onSearchChange, searchDebounceMs, searchValue]);

  const effectiveSearch = isSearchControlled && searchDebounceMs <= 0 ? (searchValue ?? '') : internalSearch;
  const activeFilter = isFilterControlled ? (controlledFilterValue ?? 'ALL') : internalFilter;
  const activePage = isPageControlled ? (controlledPage ?? 0) : internalPage;
  const activeRowsPerPage = isRowsPerPageControlled
    ? (controlledRowsPerPage ?? defaultRowsPerPage)
    : internalRowsPerPage;

  const setPage = (nextPage: number) => {
    if (isPageControlled) {
      onPageChange(nextPage);
    } else {
      setInternalPage(nextPage);
    }
  };

  const setRowsPerPage = (nextLimit: number) => {
    if (isRowsPerPageControlled) {
      onRowsPerPageChange(nextLimit);
    } else {
      setInternalRowsPerPage(nextLimit);
    }
  };

  const filteredRows = useMemo(() => {
    const q = (isSearchControlled ? (searchValue ?? '') : effectiveSearch).trim().toLowerCase();
    return rows.filter((row) => {
      const matchesFilter =
        activeFilter === 'ALL' || !filterAccessor || filterAccessor(row) === activeFilter;
      const candidate = searchAccessor ? searchAccessor(row).trim().toLowerCase() : '';
      const matchesSearch =
        !q ||
        !searchAccessor ||
        (searchMode === 'prefix' ? candidate.startsWith(q) : candidate.includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [rows, isSearchControlled, searchValue, effectiveSearch, activeFilter, filterAccessor, searchAccessor, searchMode]);

  const safePage = clampPage(activePage, filteredRows.length, activeRowsPerPage);

  useEffect(() => {
    if (isPageControlled) {
      if (activePage !== safePage) {
        onPageChange(safePage);
      }
    } else if (internalPage !== safePage) {
      setInternalPage(safePage);
    }
  }, [isPageControlled, activePage, internalPage, safePage, onPageChange]);

  const pagedRows = useMemo(
    () => slicePageRows(filteredRows, safePage, activeRowsPerPage),
    [filteredRows, safePage, activeRowsPerPage]
  );

  const hasToolbar = Boolean(
    searchAccessor || (filterOptions && filterOptions.length > 0) || extraToolbarControls
  );
  const hasAnyActiveFilter = Boolean(
    effectiveSearch.trim() || activeFilter !== 'ALL' || hasActiveExternalFilters
  );

  if (rows.length === 0 && !hasAnyActiveFilter) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <Card
      variant="outlined"
      sx={{
        overflow: 'hidden',
        minWidth: 0,
        borderRadius: '18px',
        borderColor: '#E4E9ED',
        backgroundColor: '#FFFFFF',
      }}
    >
      {hasToolbar && (
        <Box sx={{ p: { xs: 2, sm: 2.5 }, borderBottom: '1px solid #EEF2F5' }}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            useFlexGap
            sx={{ alignItems: { xs: 'stretch', md: 'center' }, flexWrap: 'wrap' }}
          >
            {searchAccessor && (
              <TextField
                value={effectiveSearch}
                onChange={(e) => {
                  const next = e.target.value;
                  setInternalSearch(next);
                  if (isSearchControlled && searchDebounceMs <= 0) {
                    onSearchChange(next);
                  }
                  setPage(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isSearchControlled) {
                    e.preventDefault();
                    onSearchChange(internalSearch);
                    setPage(0);
                  }
                }}
                placeholder={searchPlaceholder ?? dict.common.search}
                sx={{ minWidth: { md: 240 }, maxWidth: { md: 320 }, flex: { md: '1 1 240px' } }}
                slotProps={{
                  htmlInput: {
                    'aria-label': searchPlaceholder ?? dict.common.search,
                  },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            )}
            {filterOptions && filterOptions.length > 0 && (
              <TextField
                select
                label={filterLabel ?? dict.common.filter}
                value={activeFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  if (isFilterControlled) {
                    onFilterChange(next);
                  } else {
                    setInternalFilter(next);
                  }
                  setPage(0);
                }}
                sx={{ minWidth: { sm: 200 }, maxWidth: { sm: 260 } }}
              >
                <MenuItem value="ALL">{dict.common.all}</MenuItem>
                {filterOptions.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {extraToolbarControls}
            {hasAnyActiveFilter && (
              <Button
                variant="text"
                onClick={() => {
                  setInternalSearch('');
                  if (isSearchControlled) onSearchChange('');
                  if (isFilterControlled) {
                    onFilterChange('ALL');
                  } else {
                    setInternalFilter('ALL');
                  }
                  onClearAllFilters?.();
                  setPage(0);
                }}
                sx={{ alignSelf: { xs: 'flex-start', md: 'center' }, minHeight: 44 }}
              >
                {dict.common.clearFilters}
              </Button>
            )}
          </Stack>
        </Box>
      )}

      {filteredRows.length === 0 ? (
        <CardContent sx={{ py: 5, textAlign: 'center' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
            {noMatchesTitle ?? dict.common.noData}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: hasAnyActiveFilter ? 2 : 0 }}>
            {noMatchesDescription ?? ''}
          </Typography>
          {hasAnyActiveFilter && (
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                setInternalSearch('');
                if (isSearchControlled) onSearchChange('');
                if (isFilterControlled) {
                  onFilterChange('ALL');
                } else {
                  setInternalFilter('ALL');
                }
                onClearAllFilters?.();
                setPage(0);
              }}
            >
              {dict.common.clearFilters}
            </Button>
          )}
        </CardContent>
      ) : isMobile && renderMobileCard ? (
        <Stack divider={<Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />}>
          {pagedRows.map((row) => (
            <Box key={rowKey(row)} sx={{ p: 2.5 }}>
              {renderMobileCard(row)}
            </Box>
          ))}
        </Stack>
      ) : (
        <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>
                {columns.map((col) => (
                  <TableCell key={col.id} align={col.align ?? 'left'} sx={{ px: 2, py: 1.5 }}>
                    {col.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {pagedRows.map((row) => (
                <TableRow key={rowKey(row)} hover>
                  {columns.map((col) => (
                    <TableCell key={col.id} align={col.align ?? 'left'} sx={{ px: 2, py: 1.75 }}>
                      {col.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {filteredRows.length > 0 && (
        <TablePagination
          component="div"
          count={filteredRows.length}
          page={safePage}
          onPageChange={(_, nextPage) => setPage(clampPage(nextPage, filteredRows.length, activeRowsPerPage))}
          rowsPerPage={activeRowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={rowsPerPageOptions.map((opt) => ({
            value: opt,
            label: toLocaleDigits(opt, language),
          }))}
          labelRowsPerPage={dict.common.rowsPerPage}
          labelDisplayedRows={({ from, to, count }) =>
            formatPaginationRange({
              from,
              to,
              count,
              language,
              ofWord: dict.common.paginationOf,
            })
          }
          getItemAriaLabel={(type) =>
            type === 'next' ? dict.common.nextPageLabel : dict.common.prevPageLabel
          }
        />
      )}
    </Card>
  );
}
