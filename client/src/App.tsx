import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PublicLayout, ScrollToTop } from '@/components/layout/PublicLayout';
import { PatientLayout } from '@/components/layout/PatientLayout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { RequireAdmin, RequirePatient } from '@/components/layout/ProtectedRoute';
import { PageLoader } from '@/components/ui/Feedback';

const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const TestsPage = lazy(() => import('./pages/public/TestsPage'));
const TestDetailPage = lazy(() => import('./pages/public/TestDetailPage'));
const LoginPage = lazy(() => import('./pages/public/LoginPage'));
const AuthCallbackPage = lazy(() => import('./pages/public/AuthCallbackPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const BookingWizardPage = lazy(() => import('./pages/patient/BookingWizardPage'));
const PatientDashboardPage = lazy(() => import('./pages/patient/PatientDashboardPage'));
const PatientBookingsPage = lazy(() => import('./pages/patient/PatientBookingsPage'));
const PatientBookingDetailPage = lazy(() => import('./pages/patient/PatientBookingDetailPage'));
const PatientPaymentsPage = lazy(() => import('./pages/patient/PatientPaymentsPage'));
const PaymentPage = lazy(() => import('./pages/patient/PaymentPage'));
const PatientReportsPage = lazy(() => import('./pages/patient/PatientReportsPage'));
const PatientReportDetailPage = lazy(() => import('./pages/patient/PatientReportDetailPage'));
const PatientInsightsPage = lazy(() => import('./pages/patient/PatientInsightsPage'));
const PatientNotificationsPage = lazy(() => import('./pages/patient/PatientNotificationsPage'));
const PatientProfilePage = lazy(() => import('./pages/patient/PatientProfilePage'));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage'));
const AdminBookingDetailPage = lazy(() => import('./pages/admin/AdminBookingDetailPage'));
const AdminTestsPage = lazy(() => import('./pages/admin/AdminTestsPage'));
const AdminSchedulePage = lazy(() => import('./pages/admin/AdminSchedulePage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminReportDetailPage = lazy(() => import('./pages/admin/AdminReportDetailPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminPaymentDetailPage = lazy(() => import('./pages/admin/AdminPaymentDetailPage'));
const AdminPatientsPage = lazy(() => import('./pages/admin/AdminPatientsPage'));
const AdminPatientDetailPage = lazy(() => import('./pages/admin/AdminPatientDetailPage'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<div className="min-h-screen bg-[#f6f9fc]"><PageLoader /></div>}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<LandingPage />} />
            <Route path="tests" element={<TestsPage />} />
            <Route path="tests/:id" element={<TestDetailPage />} />
          </Route>

          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          <Route element={<RequirePatient />}>
            <Route path="/booking" element={<BookingWizardPage />} />
            <Route path="/dashboard" element={<PatientLayout />}>
              <Route index element={<PatientDashboardPage />} />
              <Route path="bookings" element={<PatientBookingsPage />} />
              <Route path="bookings/:id" element={<PatientBookingDetailPage />} />
              <Route path="payments" element={<PatientPaymentsPage />} />
              <Route path="payments/:id" element={<PaymentPage />} />
              <Route path="reports" element={<PatientReportsPage />} />
              <Route path="reports/:id" element={<PatientReportDetailPage />} />
              <Route path="insights" element={<PatientInsightsPage />} />
              <Route path="notifications" element={<PatientNotificationsPage />} />
              <Route path="profile" element={<PatientProfilePage />} />
            </Route>
          </Route>

          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="bookings" element={<AdminBookingsPage />} />
              <Route path="bookings/:id" element={<AdminBookingDetailPage />} />
              <Route path="tests" element={<AdminTestsPage />} />
              <Route path="slots" element={<AdminSchedulePage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="reports/:id" element={<AdminReportDetailPage />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
              <Route path="payments/:id" element={<AdminPaymentDetailPage />} />
              <Route path="patients" element={<AdminPatientsPage />} />
              <Route path="patients/:id" element={<AdminPatientDetailPage />} />
              <Route path="audit" element={<AdminAuditPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
