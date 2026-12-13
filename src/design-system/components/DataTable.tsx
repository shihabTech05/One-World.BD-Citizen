import React, { useMemo, useState } from 'react';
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
import { EmptyState } from './FeedbackStates';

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
  filterLabel,
  filterOptions,
  filterAccessor,
  emptyTitle,
  emptyDescription,
  emptyAction,
  renderMobileCard,
}: {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchAccessor?: (row: T) => string;
  filterLabel?: string;
  filterOptions?: readonly DataTableFilterOption[];
  filterAccessor?: (row: T) => string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: React.ReactNode;
  renderMobileCard?: (row: T) => React.ReactNode;
}) {
  const { dict } = useLocalization();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [search, setSearch] = useState('');
  const [filterValue, setFilterValue] = useState('ALL');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesFilter =
        filterValue === 'ALL' || !filterAccessor || filterAccessor(row) === filterValue;
      const matchesSearch =
        !q || !searchAccessor || searchAccessor(row).toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [rows, search, filterValue, filterAccessor, searchAccessor]);

  const pagedRows = useMemo(
    () => filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [filteredRows, page, rowsPerPage]
  );

  const hasToolbar = Boolean(searchAccessor || (filterOptions && filterOptions.length > 0));

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <Card variant="outlined">
      {hasToolbar && (
        <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}>
            {searchAccessor && (
              <TextField
                size="small"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder={searchPlaceholder ?? dict.common.search}
                aria-label={searchPlaceholder ?? dict.common.search}
                sx={{ maxWidth: { sm: 320 } }}
                slotProps={{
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
                size="small"
                label={filterLabel ?? dict.common.filter}
                value={filterValue}
                onChange={(e) => {
                  setFilterValue(e.target.value);
                  setPage(0);
                }}
                sx={{ minWidth: { sm: 210 }, maxWidth: { sm: 260 } }}
              >
                <MenuItem value="ALL">{dict.common.all}</MenuItem>
                {filterOptions.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {(search || filterValue !== 'ALL') && (
              <Button
                size="small"
                variant="text"
                onClick={() => {
                  setSearch('');
                  setFilterValue('ALL');
                  setPage(0);
                }}
              >
                {dict.common.clearFilters}
              </Button>
            )}
          </Stack>
        </Box>
      )}

      {filteredRows.length === 0 ? (
        <CardContent sx={{ py: 5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {dict.common.noData}
          </Typography>
        </CardContent>
      ) : isMobile && renderMobileCard ? (
        <Stack divider={<Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />}>
          {pagedRows.map((row) => (
            <Box key={rowKey(row)} sx={{ p: 2 }}>
              {renderMobileCard(row)}
            </Box>
          ))}
        </Stack>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {columns.map((col) => (
                  <TableCell key={col.id} align={col.align ?? 'left'} sx={{ px: 1.25, py: 1.25 }}>
                    {col.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {pagedRows.map((row) => (
                <TableRow key={rowKey(row)} hover>
                  {columns.map((col) => (
                    <TableCell key={col.id} align={col.align ?? 'left'} sx={{ px: 1.25, py: 1.25 }}>
                      {col.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {filteredRows.length > rowsPerPage && (
        <TablePagination
          component="div"
          count={filteredRows.length}
          page={page}
          onPageChange={(_, nextPage) => setPage(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[5, 10, 25]}
        />
      )}
    </Card>
  );
}
