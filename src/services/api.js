const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

// Keep short-lived access token in memory only (never localStorage)
let accessToken = null;
let csrfToken = null;
let refreshPromise = null;

export function setAuthTokens(token, csrf = null) {
  accessToken = token || null;
  if (csrf) csrfToken = csrf;
}

export function getAccessToken() {
  return accessToken;
}

export function clearAuthTokens() {
  accessToken = null;
  csrfToken = null;
}

function readCsrfCookie() {
  if (csrfToken) return csrfToken;
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)homiego_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      sp.append(key, String(val));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : "";
}

async function ensureCsrfToken() {
  const existing = readCsrfCookie();
  if (existing) return existing;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/csrf`, {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.csrf_token) {
      csrfToken = data.csrf_token;
      return csrfToken;
    }
    return null;
  } catch {
    return null;
  }
}

async function attemptRefresh() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const csrf = await ensureCsrfToken();
    if (!csrf) {
      refreshPromise = null;
      return null;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "X-CSRF-Token": csrf,
        },
      });
      if (!res.ok) {
        clearAuthTokens();
        return null;
      }
      const data = await res.json();
      setAuthTokens(data.access_token, data.csrf_token);
      return data;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function request(endpoint, options = {}, { retryAuth = true } = {}) {
  const headers = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  if (accessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const isFormData = options.body instanceof FormData;
  if (options.body && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: "include",
      ...options,
      headers,
    });
  } catch {
    throw new ApiError("Unable to reach the HomieGo server. Check your connection.", 0);
  }

  if (response.status === 401 && retryAuth && !endpoint.startsWith("/auth/")) {
    const refreshed = await attemptRefresh();
    if (refreshed?.access_token) {
      return request(endpoint, options, { retryAuth: false });
    }
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/csv")) {
    if (!response.ok) throw new ApiError("Export failed", response.status);
    return response.text();
  }

  const data = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || item).join(", ")
      : detail || `Request failed (${response.status})`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export function getWebSocketUrl() {
  const wsBase = API_BASE_URL.replace(/^http/, "ws");
  return `${wsBase}/ws/messages`;
}

export const api = {
  baseUrl: API_BASE_URL,

  auth: {
    async register(payload) {
      const data = await request("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuthTokens(data.access_token, data.csrf_token);
      return data;
    },
    async login(payload) {
      const data = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuthTokens(data.access_token, data.csrf_token);
      return data;
    },
    async refresh() {
      return attemptRefresh();
    },
    async logout() {
      const csrf = await ensureCsrfToken();
      try {
        await request(
          "/auth/logout",
          {
            method: "POST",
            headers: csrf ? { "X-CSRF-Token": csrf } : {},
          },
          { retryAuth: false }
        );
      } finally {
        clearAuthTokens();
      }
    },
    async logoutAll() {
      const res = await request("/auth/logout-all", { method: "POST" });
      clearAuthTokens();
      return res;
    },
    me: () => request("/auth/me"),
    sessions: () => request("/auth/sessions"),
    revokeSession: (id) => request(`/auth/sessions/${id}`, { method: "DELETE" }),
    verifyEmail: (token) =>
      request("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
    resendVerification: () => request("/auth/resend-verification", { method: "POST" }),
    forgotPassword: (email) =>
      request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
    resetPassword: (token, new_password) =>
      request("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password }),
      }),
    changePassword: (current_password, new_password) =>
      request("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password, new_password }),
      }),
    deactivate: (password, reason) =>
      request("/auth/deactivate", { method: "POST", body: JSON.stringify({ password, reason }) }),
    deleteAccount: (password, reason) =>
      request("/auth/delete-account", {
        method: "POST",
        body: JSON.stringify({ password, reason }),
      }),
  },

  dashboard: {
    get: () => request("/dashboard"),
  },

  profiles: {
    me: () => request("/profiles/me"),
    completeness: () => request("/profiles/me/completeness"),
    update: (payload) =>
      request("/profiles/me", { method: "PUT", body: JSON.stringify(payload) }),
    patch: (payload) =>
      request("/profiles/me", { method: "PATCH", body: JSON.stringify(payload) }),
    uploadAvatar: (file) => {
      const fd = new FormData();
      fd.append("file", file);
      return request("/profiles/me/avatar", { method: "POST", body: fd });
    },
    getPublic: (userId) => request(`/profiles/${userId}`),
    getSettings: () => request("/settings"),
    updateSettings: (payload) =>
      request("/settings", { method: "PUT", body: JSON.stringify(payload) }),
    securityActivity: () => request("/account/security-activity"),
    activity: () => request("/account/activity"),
    exportData: () => request("/account/export"),
  },

  discovery: {
    search: (params = {}) => request(`/discover${buildQuery(params)}`),
    compatibility: (otherUserId) => request(`/compatibility/${otherUserId}`),
    savedProfiles: () => request("/saved/profiles"),
    saveProfile: (userId) => request(`/saved/profiles/${userId}`, { method: "POST" }),
    unsaveProfile: (userId) => request(`/saved/profiles/${userId}`, { method: "DELETE" }),
  },

  properties: {
    list: (params = {}) => request(`/properties${buildQuery(params)}`),
    mine: () => request("/properties/mine"),
    saved: () => request("/properties/saved"),
    recentlyViewed: () => request("/properties/recently-viewed"),
    get: (id) => request(`/properties/${id}`),
    create: (payload) =>
      request("/properties", { method: "POST", body: JSON.stringify(payload) }),
    update: (id, payload) =>
      request(`/properties/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    remove: (id) => request(`/properties/${id}`, { method: "DELETE" }),
    uploadImage: (id, file, caption = "") => {
      const fd = new FormData();
      fd.append("file", file);
      return request(`/properties/${id}/images${buildQuery({ caption })}`, {
        method: "POST",
        body: fd,
      });
    },
    deleteImage: (id, imageId) =>
      request(`/properties/${id}/images/${imageId}`, { method: "DELETE" }),
    save: (id) => request(`/properties/${id}/save`, { method: "POST" }),
    unsave: (id) => request(`/properties/${id}/save`, { method: "DELETE" }),
    inquire: (id, message) =>
      request(`/properties/${id}/inquire`, { method: "POST", body: JSON.stringify({ message }) }),
  },

  connections: {
    list: () => request("/connections"),
    send: (recipientId, message = "") =>
      request(`/connections/${recipientId}`, {
        method: "POST",
        body: JSON.stringify({ message: message || null }),
      }),
    accept: (id) => request(`/connections/${id}/accept`, { method: "POST" }),
    decline: (id) => request(`/connections/${id}/decline`, { method: "POST" }),
    cancel: (id) => request(`/connections/${id}/cancel`, { method: "POST" }),
    remove: (id) => request(`/connections/${id}`, { method: "DELETE" }),
  },

  messaging: {
    conversations: (q = "") => request(`/conversations${buildQuery({ q })}`),
    withUser: (userId) => request(`/conversations/with/${userId}`, { method: "POST" }),
    messages: (convId, params = {}) =>
      request(`/conversations/${convId}/messages${buildQuery(params)}`),
    send: (convId, body) =>
      request(`/conversations/${convId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      }),
    markRead: (convId) => request(`/conversations/${convId}/read`, { method: "POST" }),
  },

  households: {
    list: () => request("/households"),
    create: (payload) =>
      request("/households", { method: "POST", body: JSON.stringify(payload) }),
    get: (id) => request(`/households/${id}`),
    update: (id, payload) =>
      request(`/households/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    uploadPhoto: (id, file) => {
      const fd = new FormData();
      fd.append("file", file);
      return request(`/households/${id}/photo`, { method: "POST", body: fd });
    },
    invitations: (id) => request(`/households/${id}/invitations`),
    createInvitation: (id, payload) =>
      request(`/households/${id}/invitations`, { method: "POST", body: JSON.stringify(payload) }),
    revokeInvitation: (id, invId) =>
      request(`/households/${id}/invitations/${invId}`, { method: "DELETE" }),
    join: (invite_code) =>
      request("/households/join", { method: "POST", body: JSON.stringify({ invite_code }) }),
    updateMemberRole: (id, userId, role) =>
      request(`/households/${id}/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    removeMember: (id, userId) =>
      request(`/households/${id}/members/${userId}`, { method: "DELETE" }),
    leave: (id) => request(`/households/${id}/leave`, { method: "POST" }),
    transferOwnership: (id, new_owner_id) =>
      request(`/households/${id}/transfer-ownership`, {
        method: "POST",
        body: JSON.stringify({ new_owner_id }),
      }),
    archive: (id) => request(`/households/${id}/archive`, { method: "POST" }),
  },

  expenses: {
    list: (hhId, params = {}) => request(`/households/${hhId}/expenses${buildQuery(params)}`),
    create: (hhId, payload) =>
      request(`/households/${hhId}/expenses`, { method: "POST", body: JSON.stringify(payload) }),
    update: (hhId, expId, payload) =>
      request(`/households/${hhId}/expenses/${expId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (hhId, expId) =>
      request(`/households/${hhId}/expenses/${expId}`, { method: "DELETE" }),
    uploadReceipt: (hhId, expId, file) => {
      const fd = new FormData();
      fd.append("file", file);
      return request(`/households/${hhId}/expenses/${expId}/receipt`, {
        method: "POST",
        body: fd,
      });
    },
    balances: (hhId) => request(`/households/${hhId}/balances`),
    settlements: (hhId) => request(`/households/${hhId}/settlements`),
    recordSettlement: (hhId, payload) =>
      request(`/households/${hhId}/settlements`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    exportCsv: (hhId) => request(`/households/${hhId}/expenses/export.csv`),
  },

  ops: {
    chores: (hhId, params = {}) => request(`/households/${hhId}/chores${buildQuery(params)}`),
    createChore: (hhId, payload) =>
      request(`/households/${hhId}/chores`, { method: "POST", body: JSON.stringify(payload) }),
    updateChore: (hhId, choreId, payload) =>
      request(`/households/${hhId}/chores/${choreId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    deleteChore: (hhId, choreId) =>
      request(`/households/${hhId}/chores/${choreId}`, { method: "DELETE" }),

    bills: (hhId) => request(`/households/${hhId}/bills`),
    createBill: (hhId, payload) =>
      request(`/households/${hhId}/bills`, { method: "POST", body: JSON.stringify(payload) }),
    payBill: (hhId, billId, payload) =>
      request(`/households/${hhId}/bills/${billId}/pay`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    deleteBill: (hhId, billId) =>
      request(`/households/${hhId}/bills/${billId}`, { method: "DELETE" }),

    shoppingList: (hhId) => request(`/households/${hhId}/shopping-list`),
    addShoppingItem: (hhId, payload) =>
      request(`/households/${hhId}/shopping-list/items`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    updateShoppingItem: (hhId, itemId, payload) =>
      request(`/households/${hhId}/shopping-list/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    deleteShoppingItem: (hhId, itemId) =>
      request(`/households/${hhId}/shopping-list/items/${itemId}`, { method: "DELETE" }),

    announcements: (hhId) => request(`/households/${hhId}/announcements`),
    createAnnouncement: (hhId, payload) =>
      request(`/households/${hhId}/announcements`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    updateAnnouncement: (hhId, annId, payload) =>
      request(`/households/${hhId}/announcements/${annId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    deleteAnnouncement: (hhId, annId) =>
      request(`/households/${hhId}/announcements/${annId}`, { method: "DELETE" }),
  },

  notifications: {
    list: (unreadOnly = false) =>
      request(`/notifications${buildQuery({ unread_only: unreadOnly ? "true" : "" })}`),
    markRead: (id) => request(`/notifications/${id}/read`, { method: "POST" }),
    markAllRead: () => request("/notifications/read-all", { method: "POST" }),
  },

  safety: {
    blocks: () => request("/blocks"),
    block: (blocked_id, reason = "") =>
      request("/blocks", { method: "POST", body: JSON.stringify({ blocked_id, reason }) }),
    unblock: (blockedId) => request(`/blocks/${blockedId}`, { method: "DELETE" }),
    report: (payload) => request("/reports", { method: "POST", body: JSON.stringify(payload) }),
    myReports: () => request("/reports/mine"),
    contact: (payload) => request("/contact", { method: "POST", body: JSON.stringify(payload) }),
  },

  admin: {
    stats: () => request("/admin/stats"),
    users: (params = {}) => request(`/admin/users${buildQuery(params)}`),
    suspendUser: (userId, reason) =>
      request(`/admin/users/${userId}/suspend`, { method: "POST", body: JSON.stringify({ reason }) }),
    restoreUser: (userId) => request(`/admin/users/${userId}/restore`, { method: "POST" }),
    reports: (status = "") => request(`/admin/reports${buildQuery({ status })}`),
    reviewReport: (id, payload) =>
      request(`/admin/reports/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    properties: (status = "") => request(`/admin/properties${buildQuery({ status })}`),
    moderateProperty: (id, status) =>
      request(`/admin/properties/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    auditLogs: (action = "") => request(`/admin/audit-logs${buildQuery({ action })}`),
    contactMessages: () => request("/admin/contact-messages"),
  },
};
