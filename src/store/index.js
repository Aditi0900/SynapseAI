import { create } from 'zustand';

export const useAuthStore = create((set) => ({
  user: null,
  profile: null,
  loading: true,
  setUser: (user) => set({ user, loading: false }),
  setProfile: (profile) => set({ profile }),
  setLoading: (loading) => set({ loading }),
  logout: () => set({ user: null, profile: null, loading: false }),
}));

export const useTeamStore = create((set) => ({
  teams: [],
  currentTeam: null,
  loading: false,
  setTeams: (teams) => set({ teams }),
  setCurrentTeam: (team) => set({ currentTeam: team }),
  setLoading: (loading) => set({ loading }),
  addTeam: (team) => set((state) => ({ teams: [...state.teams, team] })),
  updateTeam: (id, data) =>
    set((state) => ({
      teams: state.teams.map((t) => (t.id === id ? { ...t, ...data } : t)),
    })),
  removeTeam: (id) =>
    set((state) => ({
      teams: state.teams.filter((t) => t.id !== id),
    })),
}));

export const useChatStore = create((set, get) => ({
  sessions: [],
  currentSession: null,
  messages: [],
  isStreaming: false,
  traces: [],
  scorecard: null,
  setSessions: (sessions) => set({ sessions }),
  setCurrentSession: (session) => set({ currentSession: session }),
  setMessages: (messages) => set({ messages }),
  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),
  setIsStreaming: (isStreaming) => set({ isStreaming }),
  setTraces: (traces) => set({ traces }),
  addTrace: (trace) =>
    set((state) => ({ traces: [...state.traces, trace] })),
  updateTrace: (id, data) =>
    set((state) => ({
      traces: state.traces.map((t) =>
        t.id === id ? { ...t, ...data } : t
      ),
    })),
  setScorecard: (scorecard) => set({ scorecard }),
  reset: () =>
    set({
      messages: [],
      traces: [],
      scorecard: null,
      isStreaming: false,
    }),
}));

export const useKnowledgeStore = create((set) => ({
  knowledgeBases: [],
  documents: [],
  currentKB: null,
  loading: false,
  setKnowledgeBases: (kbs) => set({ knowledgeBases: kbs }),
  setDocuments: (docs) => set({ documents: docs }),
  setCurrentKB: (kb) => set({ currentKB: kb }),
  setLoading: (loading) => set({ loading }),
  addDocument: (doc) =>
    set((state) => ({ documents: [...state.documents, doc] })),
  updateDocument: (id, data) =>
    set((state) => ({
      documents: state.documents.map((d) =>
        d.id === id ? { ...d, ...data } : d
      ),
    })),
}));

export const useAnalyticsStore = create((set) => ({
  totalQueries: 0,
  avgResponseTime: 0,
  totalTeams: 0,
  totalDocuments: 0,
  mostUsedModels: [],
  queriesPerDay: [],
  avgQuality: 0,
  loading: false,
  setAnalytics: (data) => set(data),
  setLoading: (loading) => set({ loading }),
}));
