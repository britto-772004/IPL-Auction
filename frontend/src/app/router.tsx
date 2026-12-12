import { createBrowserRouter } from "react-router"

import { AdminLayout } from "@/components/layout/admin-layout"
import { PublicLayout } from "@/components/layout/public-layout"
import { NotFoundPage } from "@/components/shared/not-found-page"
import { LoadingState } from "@/components/shared/states"
import { ForgotPasswordPage } from "@/modules/auth/forgot-password-page"
import { LoginPage } from "@/modules/auth/login-page"
import { ResetPasswordPage } from "@/modules/auth/reset-password-page"
import { RequireAdmin } from "@/modules/auth/require-admin"

const page = <T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) => async () => ({
  Component: (await load())[name] as React.ComponentType,
})

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/forgot-password", element: <ForgotPasswordPage /> },
  { path: "/reset-password", element: <ResetPasswordPage /> },
  {
    path: "/auction/:roomId",
    lazy: page(() => import("@/modules/live-auction/live-auction-page"), "LiveAuctionPage"),
    HydrateFallback: LoadingState,
  },
  {
    path: "/auction/:roomId/lineup/:teamId",
    lazy: page(() => import("@/modules/lineups/lineup-page"), "LineupPage"),
  },
  {
    element: <PublicLayout />,
    children: [
      { path: "/join/:roomCode", lazy: page(() => import("@/modules/auction-rooms/join-room-page"), "JoinRoomPage") },
      { path: "/results/:roomId", lazy: page(() => import("@/modules/public-results/results-page"), "ResultsPage") },
      {
        path: "/results/:roomId/teams/:teamId",
        lazy: page(() => import("@/modules/public-results/team-results-page"), "TeamResultsPage"),
      },
    ],
  },
  {
    element: <RequireAdmin />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, lazy: page(() => import("@/modules/dashboard/dashboard-page"), "DashboardPage") },
          { path: "teams", lazy: page(() => import("@/modules/teams/teams-page"), "TeamsPage") },
          { path: "players", lazy: page(() => import("@/modules/players/players-page"), "PlayersPage") },
          { path: "players/import", lazy: page(() => import("@/modules/excel-import/import-page"), "ImportPage") },
          { path: "rooms", lazy: page(() => import("@/modules/auction-rooms/rooms-page"), "RoomsPage") },
          { path: "rooms/new", lazy: page(() => import("@/modules/auction-rooms/create-room-page"), "CreateRoomPage") },
          { path: "rooms/:roomId", lazy: page(() => import("@/modules/auction-rooms/room-detail-page"), "RoomDetailPage") },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
])
