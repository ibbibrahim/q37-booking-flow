import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search as SearchIcon, Users, UserCheck, Phone, Mail, Tag, Building2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusPill } from '@/components/ui/status-pill';
import type { Tone } from '@/lib/tone';
import { cn } from '@/lib/utils';
import { DATA_TABLE_WRAPPER, DATA_TABLE_GRID, DATA_TABLE_HEADER_ROW, DATA_TABLE_HEAD, DATA_TABLE_ROW } from '@/lib/tableStyles';
import { ListFilterBar, FilterActiveFiltersRow } from '@/components/ui/list-filter-bar';
import { ListPaginationBar, getInitialPage, getInitialPageSize } from '@/components/ui/list-pagination-bar';
import { StatTile } from '../components/StatTile';
import { EmployeeAvatar } from '../components/EmployeeAvatar';
import { hrApi } from '../api/hrApi';
import { useHrLanguage, bilingual } from '../context/HrLanguageContext';
import { usePageHeader } from '@/contexts/PageHeaderContext';
import { formatDate } from '../utils/hrUtils';
import type { HrContractType, HrEmployeeStatus } from '../types/hrApi';

const EMPLOYEE_STATUS_TONE: Partial<Record<HrEmployeeStatus, Tone>> = {
  Active: 'success',
  'On Leave': 'warning',
  'External Secondment': 'primary',
  Retired: 'muted',
  'End of Service': 'destructive',
};

interface Props {
  contractType: HrContractType;
}

export function EmployeeRecordsPage({ contractType }: Props) {
  const { language, t } = useHrLanguage();
  const navigate = useNavigate();

  const typeSlug = contractType.toLowerCase();
  const storageKey = `hr-employees:${typeSlug}`;

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(() => getInitialPage(storageKey, 1));
  const [pageSize, setPageSize] = useState(() => getInitialPageSize(storageKey, 10));

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [search, departmentFilter, statusFilter, contractType]);

  const handlePageSizeChange = (n: number) => {
    setPageSize(n);
    setPage(1);
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearch('');
    setDepartmentFilter('all');
    setStatusFilter('all');
  };

  const hasActiveFilters = !!search.trim() || departmentFilter !== 'all' || statusFilter !== 'all';

  const departmentsQuery = useQuery({
    queryKey: ['hr-departments'],
    queryFn: hrApi.getDepartments,
    staleTime: 5 * 60 * 1000,
  });

  const employeesQuery = useQuery({
    queryKey: ['hr-employees', contractType, search, departmentFilter, statusFilter, page, pageSize],
    queryFn: () =>
      hrApi.searchEmployees({
        contractType,
        search: search || undefined,
        departmentId: departmentFilter !== 'all' ? Number(departmentFilter) : undefined,
        status: statusFilter !== 'all' ? (statusFilter as HrEmployeeStatus) : undefined,
        page,
        pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  // Separate, unpaginated fetch (same filters) so the summary tiles reflect every
  // matching record, not just the 10 (or however many) shown on the current page.
  const statsQuery = useQuery({
    queryKey: ['hr-employees-stats', contractType, search, departmentFilter, statusFilter],
    queryFn: () =>
      hrApi.searchEmployees({
        contractType,
        search: search || undefined,
        departmentId: departmentFilter !== 'all' ? Number(departmentFilter) : undefined,
        status: statusFilter !== 'all' ? (statusFilter as HrEmployeeStatus) : undefined,
        page: 1,
        pageSize: 1000,
      }),
    placeholderData: (prev) => prev,
  });

  const departments = departmentsQuery.data ?? [];
  const result = employeesQuery.data;
  const employees = result?.items ?? [];
  const total = result?.total ?? 0;
  const selectedDepartmentLabel = departments.find((d) => String(d.id) === departmentFilter);

  const statsEmployees = statsQuery.data?.items ?? [];
  const activeCount = statsEmployees.filter((e) => e.status === 'Active').length;
  const onLeaveCount = statsEmployees.filter((e) => e.status === 'On Leave').length;
  const qatariCount = statsEmployees.filter((e) => e.isQatari).length;

  const isPermanent = contractType === 'Permanent';
  const columnCount = isPermanent ? 10 : 7;

  const heading = isPermanent ? t('permanentEmployees') : t('freelanceEmployees');
  const subtitle = isPermanent ? t('permanentSubtitle') : t('freelanceSubtitle');
  usePageHeader(heading, subtitle);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => navigate(`/hr/employees/${typeSlug}/new`)}>
          <Plus size={16} className="mr-1" /> {t('addEmployee')}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatTile label={t('total')} value={total} icon={contractType === 'Permanent' ? UserCheck : Users} />
        <StatTile label={t('active')} value={activeCount} icon={UserCheck} accentClassName="bg-success/15 text-success" />
        {/* Permanent staff are only recorded here for reference — they're
            actively managed (including leave) in a separate system, so
            leave-status tracking only makes sense for Freelance. */}
        {isPermanent ? (
          <StatTile label={t('qatariNationals')} value={qatariCount} icon={Users} />
        ) : (
          <StatTile label={t('onLeave')} value={onLeaveCount} icon={Users} accentClassName="bg-warning/15 text-warning" />
        )}
      </div>

      <ListFilterBar
        activeFiltersRow={
          hasActiveFilters ? (
            <FilterActiveFiltersRow onClearAll={clearAllFilters}>
              {departmentFilter !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <Building2 size={12} />
                  {selectedDepartmentLabel ? bilingual(language, selectedDepartmentLabel.nameEn, selectedDepartmentLabel.nameAr) : departmentFilter}
                  <button
                    type="button"
                    onClick={() => setDepartmentFilter('all')}
                    className="ml-1 hover:bg-muted-foreground/20 rounded-full"
                    aria-label="Remove department filter"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
              {statusFilter !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <Tag size={12} />
                  {statusFilter}
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="ml-1 hover:bg-muted-foreground/20 rounded-full"
                    aria-label="Remove status filter"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
              {search.trim() && (
                <Badge variant="secondary" className="gap-1">
                  <SearchIcon size={12} />
                  &quot;{search}&quot;
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="ml-1 hover:bg-muted-foreground/20 rounded-full"
                    aria-label="Remove search"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
            </FilterActiveFiltersRow>
          ) : undefined
        }
      >
        <div className={`grid grid-cols-1 gap-4 ${isPermanent ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
          <div className="relative">
            <SearchIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={t('searchPlaceholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
            <SelectTrigger>
              <SelectValue placeholder={t('department')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allDepartments')}</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {bilingual(language, d.nameEn, d.nameAr)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* Status filter/tracking doesn't apply to Permanent — those
              records exist here for reference only; the dedicated system
              manages their actual status. */}
          {!isPermanent && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder={t('status')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allStatuses')}</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="On Leave">On Leave</SelectItem>
                <SelectItem value="External Secondment">External Secondment</SelectItem>
                <SelectItem value="Retired">Retired</SelectItem>
                <SelectItem value="End of Service">End of Service</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </ListFilterBar>

      <ListPaginationBar
        currentPage={page}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        storageKey={storageKey}
        disabled={employeesQuery.isLoading}
      />

      <div className={DATA_TABLE_WRAPPER}>
        <div className="overflow-x-auto">
          <Table className={cn(DATA_TABLE_GRID, 'min-w-[1200px]')}>
            <TableHeader>
              <TableRow className={DATA_TABLE_HEADER_ROW}>
                <TableHead className={DATA_TABLE_HEAD}>{t('employee')}</TableHead>
                {isPermanent && <TableHead className={DATA_TABLE_HEAD}>{t('jobNumberQmc')}</TableHead>}
                <TableHead className={DATA_TABLE_HEAD}>{t('jobTitle')}</TableHead>
                <TableHead className={DATA_TABLE_HEAD}>{t('department')}</TableHead>
                <TableHead className={DATA_TABLE_HEAD}>{t('contact')}</TableHead>
                {isPermanent && <TableHead className={DATA_TABLE_HEAD}>{t('joinDate')}</TableHead>}
                <TableHead className={DATA_TABLE_HEAD}>{t('qid')}</TableHead>
                {isPermanent && <TableHead className={DATA_TABLE_HEAD}>{t('nationality')}</TableHead>}
                <TableHead className={DATA_TABLE_HEAD}>{t('status')}</TableHead>
                <TableHead className={cn(DATA_TABLE_HEAD, 'text-right')}>{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employeesQuery.isLoading && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="text-center text-muted-foreground py-10">
                    {t('loading')}
                  </TableCell>
                </TableRow>
              )}
              {employeesQuery.isError && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="text-center text-destructive py-10">
                    {t('errorLoading')}
                  </TableCell>
                </TableRow>
              )}
              {!employeesQuery.isLoading && !employeesQuery.isError && employees.map((emp) => (
                <TableRow key={emp.id} className={DATA_TABLE_ROW}>
                  <TableCell className="py-3 font-medium text-foreground">
                    <div className="flex items-center gap-2.5">
                      <EmployeeAvatar profilePictureUrl={emp.profilePictureUrl} gender={emp.gender} name={emp.fullNameEn} />
                      <span>
                        {bilingual(language, emp.fullNameEn, emp.fullNameAr)}
                        {emp.recentlyConvertedToPermanent && (
                          <Badge className="ml-2 border-transparent bg-yellow-400/20 text-yellow-700 dark:text-yellow-300">
                            Freelance → Permanent
                          </Badge>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  {isPermanent && <TableCell className="py-3 text-muted-foreground">{emp.qmcJobNo || '—'}</TableCell>}
                  <TableCell className="py-3">{bilingual(language, emp.jobTitleEn, emp.jobTitleAr)}</TableCell>
                  <TableCell className="py-3">{bilingual(language, emp.departmentNameEn, emp.departmentNameAr)}</TableCell>
                  <TableCell className="py-3">
                    <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                      {emp.mobileNumber && (
                        <span className="flex items-center gap-1"><Phone size={12} />{emp.mobileNumber}</span>
                      )}
                      {emp.emailWork && (
                        <span className="flex items-center gap-1"><Mail size={12} />{emp.emailWork}</span>
                      )}
                    </div>
                  </TableCell>
                  {isPermanent && (
                    <TableCell className="py-3 text-muted-foreground">
                      {emp.joinDate ? formatDate(emp.joinDate) : '—'}
                    </TableCell>
                  )}
                  <TableCell className="py-3 tabular-nums">{emp.qid ?? '—'}</TableCell>
                  {isPermanent && <TableCell className="py-3">{emp.nationality}</TableCell>}
                  <TableCell className="py-3">
                    <StatusPill tone={EMPLOYEE_STATUS_TONE[emp.status] ?? 'muted'}>{emp.status}</StatusPill>
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/hr/employees/${typeSlug}/${emp.id}`)}>
                        {t('view')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => navigate(`/hr/employees/${typeSlug}/${emp.id}/edit`)}>
                        {t('edit')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!employeesQuery.isLoading && !employeesQuery.isError && employees.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="text-center text-muted-foreground py-10">
                    {t('noResults')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
