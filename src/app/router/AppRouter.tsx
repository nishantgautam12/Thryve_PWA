import { useEffect } from "react";
import { BrowserRouter, Outlet, Route, Routes, useParams } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { JourneyProvider } from "../providers/JourneyProvider";
import { SalonLanding } from "../../features/salon/components/SalonLanding";
import { ServicesPage } from "../../features/services/components/ServicesPage";
import { DetailsPage } from "../../features/customer/components/DetailsPage";
import { ConfirmationPage } from "../../features/queue/components/ConfirmationPage";
import { TrackingPage } from "../../features/queue/components/TrackingPage";
import { HistoryPage } from "../../features/history/components/HistoryPage";
import { OfflineBanner } from "../../components/feedback/OfflineBanner";
import { FeedbackState } from "../../components/feedback/FeedbackState";
import { listenForForegroundPush } from "../../lib/notifications/customer-push";

function ForegroundPushListener() {
  useEffect(() => {
    let active = true;
    let stopListening: () => void = () => {};
    listenForForegroundPush()
      .then((stop) => {
        if (active) stopListening = stop;
        else stop();
      })
      .catch((error: unknown) => {
        console.error("Unable to initialize foreground queue notifications.", error);
      });
    return () => {
      active = false;
      stopListening();
    };
  }, []);
  return null;
}

export function SalonJourneyLayout() {
  const { salonSlug = "" } = useParams();
  return (
    <JourneyProvider key={salonSlug} salonKey={salonSlug}>
      <Outlet />
    </JourneyProvider>
  );
}

export function AppRouter() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ForegroundPushListener />
        <OfflineBanner />
        <Routes>
          <Route
            path="/"
            element={
              <FeedbackState
                lit
                title="Open a salon link"
                message="Use the QR code or shared Thryve link for your salon to join its queue."
              />
            }
          />
          <Route path="/s/:salonSlug" element={<SalonJourneyLayout />}>
            <Route index element={<SalonLanding />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="details" element={<DetailsPage />} />
            <Route path="confirmation" element={<ConfirmationPage />} />
            <Route path="queue" element={<TrackingPage />} />
            <Route path="history" element={<HistoryPage />} />
          </Route>
          <Route path="/q/:trackingToken" element={<TrackingPage />} />
          <Route
            path="*"
            element={
              <FeedbackState
                title="Page not found"
                message="This Thryve link doesn’t match a customer page."
              />
            }
          />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
