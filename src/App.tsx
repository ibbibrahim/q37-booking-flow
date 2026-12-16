import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { PageHeaderProvider } from './contexts/PageHeaderContext';
import { Login } from './components/Login';
import { Unauthorized } from './components/Unauthorized';
import { ProtectedRoute } from './components/ProtectedRoute';
import { BookingDashboard } from './booking_workflow/components/BookingDashboard';
import { RoleView } from './booking_workflow/components/RoleView';
import { RequestDetail } from './booking_workflow/components/RequestDetail';
import { CallSheetRoleView } from './callsheet_workflow/components/CallSheetRoleView';
import { CallSheetDetail } from './callsheet_workflow/components/CallSheetDetail';
import { EditingRequestsPage } from './editing_reservation/pages/EditingRequestsPage';
import { EditingDashboardPage } from './editing_reservation/pages/EditingDashboardPage';
import { NewEditingRequestPage } from './editing_reservation/pages/NewEditingRequestPage';
import { EditEditingRequestPage } from './editing_reservation/pages/EditEditingRequestPage';
import { EditingRequestDetailPage } from './editing_reservation/pages/EditingRequestDetailPage';
import { EditorQueuePage } from './editing_reservation/pages/EditorQueuePage';
import { CallSheetAnalytics } from './callsheet_workflow/components/CallSheetAnalytics';
import { InventoryList } from './inventory/components/InventoryList';
import { StudioBookingDashboard } from './studio_booking/components/StudioBookingDashboard';
import { UsersPage } from './admin/components/UsersPage';
import { RotaManagementPage } from './rota/pages/RotaManagementPage';
import { PublicRotaPage } from './rota/pages/PublicRotaPage';
import { RotaDepartmentSettingsPage } from './rota/pages/RotaDepartmentSettingsPage';
import { EPGViewer } from './epg_workflow/components/EPGViewer';
import { HRLayout } from './hr_workflow/components/HRLayout';
import { HRDashboardPage } from './hr_workflow/pages/HRDashboardPage';
import { OrganizationStructurePage } from './hr_workflow/pages/OrganizationStructurePage';
import { EmployeeRecordsPage } from './hr_workflow/pages/EmployeeRecordsPage';
import { EmployeeDetailPage } from './hr_workflow/pages/EmployeeDetailPage';
import { EmployeeFormPage } from './hr_workflow/pages/EmployeeFormPage';
import { LeaveRequestPage } from './hr_workflow/pages/LeaveRequestPage';
import { LeaveRequestEditorPage } from './hr_workflow/pages/LeaveRequestEditorPage';
import { LeaveFreelancerAcknowledgePage } from './hr_workflow/pages/LeaveFreelancerAcknowledgePage';
import { ContractBatchListPage } from './hr_workflow/pages/ContractBatchListPage';
import { ContractRenewalDetailPage } from './hr_workflow/pages/ContractRenewalDetailPage';
import { ContractPreviewPage } from './hr_workflow/pages/ContractPreviewPage';
import { FinancialReportsPage } from './hr_workflow/pages/FinancialReportsPage';
import { HiringReportsPage } from './hr_workflow/pages/HiringReportsPage';
import { DepartmentCoordinatorsPage } from './hr_workflow/pages/DepartmentCoordinatorsPage';
import { DepartmentApprovalsPage } from './hr_workflow/pages/DepartmentApprovalsPage';
import { FinalSignatoryApprovalsPage } from './hr_workflow/pages/FinalSignatoryApprovalsPage';
import { FreelanceProfileFormPage } from './hr_workflow/pages/FreelanceProfileFormPage';
import { FreelanceProfileReviewPage } from './hr_workflow/pages/FreelanceProfileReviewPage';
import { HiringRequestsPage } from './hr_workflow/pages/HiringRequestsPage';
import { InterviewEvaluationPage } from './hr_workflow/pages/InterviewEvaluationPage';
import { InterviewManagerReviewPage } from './hr_workflow/pages/InterviewManagerReviewPage';
import { StartingDatePage } from './hr_workflow/pages/StartingDatePage';
import { BITChecklistDashboardPage } from './bit_workflow/pages/BITChecklistDashboardPage';
import { BITChecklistListPage } from './bit_workflow/pages/BITChecklistListPage';
import { BITChecklistFormPage } from './bit_workflow/pages/BITChecklistFormPage';
import { BITVendorDirectoryPage } from './bit_workflow/pages/BITVendorDirectoryPage';
import { BITChecklistManagePage } from './bit_workflow/pages/BITChecklistManagePage';
import { BITTicketsPage } from './bit_workflow/pages/BITTicketsPage';
import { BITTicketDetailPage } from './bit_workflow/pages/BITTicketDetailPage';
import { ManagementReportPage } from './bit_workflow/pages/ManagementReportPage';
import { BITIncidentReportPage } from './bit_workflow/pages/BITIncidentReportPage';
import { EngineeringHomeRedirect, LegacyBitRedirect } from './bit_workflow/components/EngineeringRedirects';
import { DtlBookingListPage } from './dtl_workflow/components/DtlBookingListPage';
import { DtlBookingDetailPage } from './dtl_workflow/components/DtlBookingDetailPage';
import { DtlGuestListPage } from './dtl_workflow/components/DtlGuestListPage';
import { DtlDashboardPage } from './dtl_workflow/components/DtlDashboardPage';
import { CreativeRequestListPage } from './creative_workflow/components/CreativeRequestListPage';
import { CreativeRequestFormPage } from './creative_workflow/components/CreativeRequestFormPage';
import { CreativeRequestDetailPage } from './creative_workflow/components/CreativeRequestDetailPage';
import { CreativeProgramsScreensAdminPage } from './creative_workflow/components/CreativeProgramsScreensAdminPage';

const ENGINEERING_ROLES = ['BIT', 'CR', 'NOC', 'Admin'];

// Candidate links emailed before the rename used /freelance-profile/:token.
function LegacyCandidateLinkRedirect() {
  const { token } = useParams<{ token: string }>();
  return <Navigate to={`/apply/${token ?? ''}`} replace />;
}

function App() {
  const { isAuthenticated, user, isLoading } = useAuth();
  // React Router assigns a fresh, unique key to every navigation entry —
  // including clicking a sidebar link back to the page you're already on,
  // which otherwise doesn't change the URL and so wouldn't remount anything.
  // Folding it into EmployeeRecordsPage's key below means re-clicking
  // "Permanent" while already on it resets search/filters too, not just
  // switching to/from "Freelance".
  const location = useLocation();

  // Default landing page after login — role-specific routes, or Programme Schedule for everyone else
  const getDefaultRoute = () => {
    if (!user) return "/login";

    const roles = user.roles ?? [];

    if (roles.includes("Admin")) return "/admin";
    if (roles.includes("NOC")) return "/noc";
    if (roles.includes("Ingest")) return "/ingest";
    if (roles.includes("Booking")) return "/booking";
    if (roles.includes("TechnicalStore")) return "/inventory";
    if (roles.includes("Callsheet")) return "/callsheet";
    if (roles.includes("Editor")) return "/editor-queue";
    if (roles.includes("RotaTeamLead")) return "/rota";
    if (roles.includes("HRAdmin")) return "/hr/dashboard";
    if (roles.includes("DepartmentHead")) return "/hr/department-approvals";
    if (roles.includes("GeneralManager")) return "/hr/final-approvals";
    if (roles.includes("BIT")) return "/engineering";
    if (roles.includes("AssignmentLead")) return "/dtl-dashboard";
    if (roles.includes("AssignmentTeam")) return "/dtl-booking";
    if (roles.includes("CR")) return "/dtl-booking";
    // Booking (News/Programs Producers) already has its own default route above — Creative
    // Requests is an additional feature they reach via the sidebar, not their landing page.
    if (roles.includes("SocialMedia")) return "/creative-requests";
    if (roles.includes("GraphicsTeam")) return "/creative-requests";
    if (roles.includes("MotionGraphicsTeam")) return "/creative-requests";

    // No workflow role — still allowed to view the programme schedule
    return "/schedule";
  };

  // 🔄 While auth is restoring
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>

      {/** 🔥 LOGIN FIX — Uses dynamic redirect */}
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={getDefaultRoute()} replace />
          ) : (
            <Login />
          )
        }
      />

      <Route path="/unauthorized" element={<Unauthorized />} />

      {/** ROTA PUBLIC (no auth) */}
      <Route path="/rota/public/:uuid" element={<PublicRotaPage />} />

      {/** PUBLIC PROFILE FORM (no auth). /apply/:token is the candidate link
          HR sends from a hiring request; /employee-profile is for existing
          staff updating their own details (or the coordinator filling it on
          their behalf). No login. The old /freelance-profile paths redirect
          so links already sent by email keep working. */}
      <Route path="/employee-profile" element={<FreelanceProfileFormPage />} />
      <Route path="/apply/:token" element={<FreelanceProfileFormPage />} />
      <Route path="/freelance-profile" element={<Navigate to="/employee-profile" replace />} />
      <Route path="/freelance-profile/:token" element={<LegacyCandidateLinkRedirect />} />

      {/** MAIN WRAPPER */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <PageHeaderProvider>
              <BookingDashboard />
            </PageHeaderProvider>
          </ProtectedRoute>
        }
      >

        {/** 🔥 DEFAULT HOME REDIRECT FIX */}
        <Route
          index
          element={<Navigate to={getDefaultRoute()} replace />}
        />

        {/** BOOKING */}
        <Route
          path="booking"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <RoleView role="Booking" />
            </ProtectedRoute>
          }
        />
        <Route
          path="booking/new"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <RoleView role="Booking" />
            </ProtectedRoute>
          }
        />
        <Route
          path="booking/edit/:id"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <RoleView role="Booking" />
            </ProtectedRoute>
          }
        />
        <Route
          path="booking/requests/:id"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <RequestDetail />
            </ProtectedRoute>
          }
        />

        {/** NOC */}
        <Route
          path="noc"
          element={
            <ProtectedRoute allowedRoles={['NOC', 'Admin']}>
              <RoleView role="NOC" />
            </ProtectedRoute>
          }
        />
        <Route
          path="noc/requests/:id"
          element={
            <ProtectedRoute allowedRoles={['NOC', 'Admin']}>
              <RequestDetail />
            </ProtectedRoute>
          }
        />

        {/** INGEST */}
        <Route
          path="ingest"
          element={
            <ProtectedRoute allowedRoles={['Ingest', 'Admin']}>
              <RoleView role="Ingest" />
            </ProtectedRoute>
          }
        />
        <Route
          path="ingest/requests/:id"
          element={
            <ProtectedRoute allowedRoles={['Ingest', 'Admin']}>
              <RequestDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="ingest/new"
          element={
            <ProtectedRoute allowedRoles={['Ingest', 'Admin']}>
              <RoleView role="Ingest" />
            </ProtectedRoute>
          }
        />

        {/** ADMIN */}
        <Route
          path="admin"
          element={
            <ProtectedRoute allowedRoles={['Admin']}>
              <RoleView role="Admin" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/users"
          element={
            <ProtectedRoute allowedRoles={['Admin']}>
              <UsersPage />
            </ProtectedRoute>
          }
        />

        {/** CALLSHEET */}
        <Route
          path="callsheet"
          element={
            <ProtectedRoute allowedRoles={['Callsheet', 'Admin', 'TechnicalStore']}>
              <CallSheetRoleView view="list" />
            </ProtectedRoute>
          }
        />
        <Route
          path="callsheet/new"
          element={
            <ProtectedRoute allowedRoles={['Callsheet', 'Admin']}>
              <CallSheetRoleView view="new" />
            </ProtectedRoute>
          }
        />
        <Route
          path="callsheet/analytics"
          element={
            <ProtectedRoute allowedRoles={['Callsheet', 'Admin']}>
              <CallSheetAnalytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="callsheet/edit/:id"
          element={
            <ProtectedRoute allowedRoles={['Callsheet', 'Admin']}>
              <CallSheetRoleView view="edit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="callsheet/:id"
          element={
            <ProtectedRoute>
              <CallSheetDetail />
            </ProtectedRoute>
          }
        />

        {/** EDIT RESERVATIONS (Producer/Booking) */}
        <Route
          path="editing"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin', 'SuperEditor']}>
              <EditingRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="editing/dashboard"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'Booking', 'Editor', 'SuperEditor']}>
              <EditingDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="editing/new"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <NewEditingRequestPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="editing/:id"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin', 'Editor', 'SuperEditor']}>
              <EditingRequestDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="editing/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['Booking', 'Admin']}>
              <EditEditingRequestPage />
            </ProtectedRoute>
          }
        />

        {/** EDIT SUITE ASSIGNMENTS */}
        <Route
          path="editor-queue"
          element={
            <ProtectedRoute allowedRoles={['Editor', 'Admin']}>
              <EditorQueuePage />
            </ProtectedRoute>
          }
        />

        {/** INVENTORY */}
        <Route
          path="inventory"
          element={
            <ProtectedRoute allowedRoles={['TechnicalStore', 'Admin']}>
              <InventoryList />
            </ProtectedRoute>
          }
        />

        {/** STUDIO BOOKING */}
        {/* <Route
          path="studio-booking"
          element={
            <ProtectedRoute>
              <StudioBookingDashboard />
            </ProtectedRoute>
          }
        /> */}

        {/** ROTA MANAGEMENT */}
        <Route
          path="rota"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'RotaTeamLead']}>
              <RotaManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="rota/departments/:id/settings"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'RotaTeamLead']}>
              <RotaDepartmentSettingsPage />
            </ProtectedRoute>
          }
        />

        {/** ENGINEERING — BIT + Broadcast Support (CR/NOC) + Admin. Team access for checklists is enforced inside the pages. */}
        <Route
          path="engineering"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <EngineeringHomeRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/checklists/:team"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITChecklistDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/checklists/:team/:type"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITChecklistListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/checklists/:team/:type/manage"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITChecklistManagePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/checklists/:team/:type/form"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITChecklistFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/checklists/:team/:type/view/:id"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITChecklistFormPage readOnly />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/tickets"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITTicketsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/tickets/reports"
          element={<Navigate to="/engineering/management-report" replace />}
        />
        <Route
          path="engineering/management-report"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <ManagementReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/incidents"
          element={<Navigate to="/engineering/tickets" replace />}
        />
        <Route
          path="engineering/tickets/:id/report"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITIncidentReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/tickets/:id"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITTicketDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="engineering/vendors"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <BITVendorDirectoryPage />
            </ProtectedRoute>
          }
        />

        {/** Legacy /bit links (old emails, bookmarks, notifications) */}
        <Route
          path="bit/*"
          element={
            <ProtectedRoute allowedRoles={ENGINEERING_ROLES}>
              <LegacyBitRedirect />
            </ProtectedRoute>
          }
        />

        {/** DTL BOOKING / DTL GUEST — backed by the main .NET WorkflowAPI
            (see src/dtl_workflow). CR, AssignmentTeam and AssignmentLead can
            all view guests/bookings; per-action permissions (create, edit,
            status updates, link sending) are narrowed further inside each
            page via useDtlPermissions. Only AssignmentLead sees the
            dashboard. */}
        <Route
          path="dtl-booking"
          element={
            <ProtectedRoute allowedRoles={['CR', 'AssignmentTeam', 'AssignmentLead', 'Admin']}>
              <DtlBookingListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="dtl-booking/requests/:id"
          element={
            <ProtectedRoute allowedRoles={['CR', 'AssignmentTeam', 'AssignmentLead', 'Admin']}>
              <DtlBookingDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="dtl-guest"
          element={
            <ProtectedRoute allowedRoles={['CR', 'AssignmentTeam', 'AssignmentLead', 'Admin']}>
              <DtlGuestListPage key="guest" kind="guest" />
            </ProtectedRoute>
          }
        />
        <Route
          path="dtl-reporter"
          element={
            <ProtectedRoute allowedRoles={['CR', 'AssignmentTeam', 'AssignmentLead', 'Admin']}>
              <DtlGuestListPage key="reporter" kind="reporter" />
            </ProtectedRoute>
          }
        />
        {/** CREATIVE WORKFLOW — On-Air Graphics requests between Social Media / News-Programs
            Producers and the Creative Department's Graphics Team / Motion Graphics Team
            (see src/creative_workflow). Per-action permissions (who can create which
            request type, who can fulfill/approve) are narrowed further inside each page
            via creativePermissionsFor. */}
        <Route
          path="creative-requests"
          element={
            <ProtectedRoute allowedRoles={['SocialMedia', 'Booking', 'GraphicsTeam', 'MotionGraphicsTeam', 'Admin']}>
              <CreativeRequestListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="creative-requests/new"
          element={
            <ProtectedRoute allowedRoles={['SocialMedia', 'Booking', 'Admin']}>
              <CreativeRequestFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="creative-requests/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['SocialMedia', 'Booking', 'Admin']}>
              <CreativeRequestFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="creative-requests/:id"
          element={
            <ProtectedRoute allowedRoles={['SocialMedia', 'Booking', 'GraphicsTeam', 'MotionGraphicsTeam', 'Admin']}>
              <CreativeRequestDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="creative-reference"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'BIT']}>
              <CreativeProgramsScreensAdminPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="dtl-dashboard"
          element={
            <ProtectedRoute allowedRoles={['AssignmentLead', 'Admin']}>
              <DtlDashboardPage />
            </ProtectedRoute>
          }
        />

        {/** PROGRAMME SCHEDULE (EPG) — any authenticated user, no role required */}
        <Route path="schedule" element={<EPGViewer />} />

        {/** HR SYSTEM — restricted to HRAdmin, DepartmentHead,
            DepartmentCoordinator, and GeneralManager (strict: Admin does NOT
            bypass this). Each non-HRAdmin role only ever sees/uses its own
            slice in practice (the sidebar hides the rest for them), but the
            backend is the real boundary — every HRAdmin-only endpoint still
            rejects their tokens. */}
        <Route
          path="hr"
          element={
            <ProtectedRoute allowedRoles={['HRAdmin', 'DepartmentHead', 'DepartmentCoordinator', 'GeneralManager']} strict>
              <HRLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/hr/dashboard" replace />} />
          <Route path="department-approvals" element={<DepartmentApprovalsPage />} />
          <Route path="final-approvals" element={<FinalSignatoryApprovalsPage />} />
          <Route path="dashboard" element={<HRDashboardPage />} />
          <Route path="org-structure" element={<OrganizationStructurePage />} />
          <Route path="employees" element={<Navigate to="/hr/employees/permanent" replace />} />
          {/* key forces a fresh mount every time this tab is navigated to —
              otherwise React sees the same component type at the same tree
              position on both routes and reuses the instance, carrying the
              search/filter state from Permanent over to Freelance (or vice
              versa), and re-clicking the tab you're already on wouldn't
              reset anything either since the URL doesn't change. Including
              location.key covers both cases: it changes on every navigate()
              call, even ones that land back on the same path. */}
          <Route path="employees/permanent" element={<EmployeeRecordsPage key={`permanent-${location.key}`} contractType="Permanent" />} />
          <Route path="employees/freelance" element={<EmployeeRecordsPage key={`freelance-${location.key}`} contractType="Freelance" />} />
          <Route path="employees/:contractType/new" element={<EmployeeFormPage />} />
          <Route path="employees/:contractType/:id" element={<EmployeeDetailPage />} />
          <Route path="employees/:contractType/:id/edit" element={<EmployeeFormPage />} />
          <Route path="leave-requests" element={<LeaveRequestPage />} />
          <Route path="leave-requests/:id/edit" element={<LeaveRequestEditorPage />} />
          <Route path="leave-requests/:id/acknowledge" element={<LeaveFreelancerAcknowledgePage />} />
          <Route path="freelance-hiring/contract-renewal" element={<ContractBatchListPage kind="Renewal" />} />
          <Route path="freelance-hiring/contract-renewal/renewals/:batchId" element={<ContractRenewalDetailPage />} />
          <Route path="freelance-hiring/contract-renewal/:id/preview" element={<ContractPreviewPage />} />
          <Route path="freelance-hiring/contract-new" element={<ContractBatchListPage kind="New" />} />
          <Route path="freelance-hiring/contract-new/renewals/:batchId" element={<ContractRenewalDetailPage />} />
          <Route path="freelance-hiring/contract-new/:id/preview" element={<ContractPreviewPage />} />
          <Route path="freelance-hiring/profile-submissions" element={<FreelanceProfileReviewPage />} />
          <Route path="freelance-hiring/hiring-requests" element={<HiringRequestsPage />} />
          <Route path="freelance-hiring/hiring-requests/:id/interview" element={<InterviewEvaluationPage />} />
          <Route path="freelance-hiring/hiring-requests/:id/interview/review" element={<InterviewManagerReviewPage />} />
          <Route path="freelance-hiring/hiring-requests/:id/starting-date" element={<StartingDatePage />} />
          <Route path="reports/financial" element={<FinancialReportsPage />} />
          <Route path="reports/hiring" element={<HiringReportsPage />} />
          <Route path="department-coordinators" element={<DepartmentCoordinatorsPage />} />
        </Route>

        <Route path="*" element={<Navigate to={getDefaultRoute()} replace />} />
      </Route>
    </Routes>
  );
}

export default App;
