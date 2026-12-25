import React from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";
import LandingPage from "./app/pages/LandingPage.tsx";
import AuthPage from "./app/pages/AuthPage.tsx";
import DashboardPage from "./app/pages/DashboardPage.tsx";
import BookingPage from "./app/pages/BookingPage.tsx";
import ClientAccountPage from "./app/pages/ClientAccountPage.tsx";
import AdminPage from "./app/pages/AdminPage.tsx";
import TermsPage from "./app/pages/TermsPage.tsx";
import PrivacyPage from "./app/pages/PrivacyPage.tsx";
import LegacyRedirect from "./app/App.tsx";
import { WhatsAppChatButton } from "./app/components/WhatsAppChatButton.tsx";
import "./styles/index.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <LandingPage />,
  },
  {
    path: "/auth",
    element: <AuthPage />,
  },
  {
    path: "/book/:userId",
    element: <BookingPage />,
  },
  {
    path: "/account",
    element: <ClientAccountPage />,
  },
  {
    path: "/dashboard",
    element: <DashboardPage />,
  },
  {
    path: "/dashboard/:section",
    element: <DashboardPage />,
  },
  {
    path: "/admin",
    element: <AdminPage />,
  },
  {
    path: "/admin/:section",
    element: <AdminPage />,
  },
  {
    path: "/terms",
    element: <TermsPage />,
  },
  {
    path: "/privacy",
    element: <PrivacyPage />,
  },
  {
    path: "*",
    element: <LegacyRedirect />,
  },
]);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
    <Toaster position="top-right" richColors closeButton />
    <WhatsAppChatButton />
  </React.StrictMode>,
);
