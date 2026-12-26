import type { RouteRecordRaw } from 'vue-router'
import PublicLayout from '@/layouts/PublicLayout.vue'
export const publicRoutes: RouteRecordRaw[] = [
  {
    path: '/room',
    name: 'room',
    component: () => import('@/views/RoomView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/journal',
    name: 'journal',
    component: () => import('@/views/JournalView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/desk',
    name: 'desk',
    component: () => import('@/views/DeskView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/',
    component: PublicLayout,
    meta: { public: true, surface: 'public' },
    children: [
      {
        path: '',
        name: 'landing',
        component: () => import('@/views/LandingView.vue'),
      },
      {
        path: 'print',
        name: 'print-studio',
        component: () => import('@/views/PrintStudioView.vue'),
      },
      {
        path: 'experience',
        name: 'journey',
        component: () => import('@/views/JourneyView.vue'),
      },
      {
        path: 'campus',
        name: 'campus-activities',
        component: () => import('@/views/CampusActivitiesView.vue'),
      },
      {
        path: 'resources',
        name: 'wellbeing-resources',
        component: () => import('@/views/WellbeingResourcesView.vue'),
      },
      {
        path: 'tools',
        name: 'wellbeing-tools',
        component: () => import('@/views/WellbeingToolsView.vue'),
      },
      {
        path: 'trace',
        name: 'my-trace',
        component: () => import('@/views/TraceTimelineView.vue'),
      },
      {
        path: 'about',
        name: 'wellbeing-about',
        component: () => import('@/views/WellbeingAboutView.vue'),
      },
    ],
  },
  {
    path: '/sky',
    name: 'sky-campus',
    component: () => import('@/views/SkyCampusView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('@/views/ForgotPasswordView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/views/ResetPasswordView.vue'),
    meta: { public: true, surface: 'public' },
  },
  {
    path: '/p/:slug',
    name: 'public-activity',
    component: () => import('@/views/PublicActivityView.vue'),
    meta: { public: true, surface: 'public' },
  },
]
