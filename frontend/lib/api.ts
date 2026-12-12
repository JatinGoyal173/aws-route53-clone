import type {
  DnsRecord,
  HostedZone,
  PaginatedResponse,
  RecordType,
  RoutingPolicy,
  TagItem,
  User,
  ZoneType,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("r53_session_token");
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed with status ${res.status}`;
    try {
      const errBody = await res.json();
      if (typeof errBody.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const authApi = {
  login: (payload: {
    email: string;
    password: string;
    auth_type: "iam" | "root";
    account_id: string;
  }) =>
    apiRequest<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<User>("/api/auth/me"),

  logout: () =>
    apiRequest<{ message: string }>("/api/auth/logout", {
      method: "POST",
    }),
};

export const zonesApi = {
  list: (params: {
    search?: string;
    zone_type?: "all" | ZoneType;
    sort_by?: "domain_name" | "zone_type" | "record_count" | "created_at";
    sort_order?: "asc" | "desc";
    page?: number;
    page_size?: number;
  }) => {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.zone_type) query.set("zone_type", params.zone_type);
    if (params.sort_by) query.set("sort_by", params.sort_by);
    if (params.sort_order) query.set("sort_order", params.sort_order);
    if (params.page) query.set("page", String(params.page));
    if (params.page_size) query.set("page_size", String(params.page_size));
    return apiRequest<PaginatedResponse<HostedZone>>(
      `/api/hosted-zones?${query.toString()}`
    );
  },

  get: (zoneId: string) => apiRequest<HostedZone>(`/api/hosted-zones/${zoneId}`),

  create: (payload: {
    domain_name: string;
    zone_type: ZoneType;
    description: string;
    vpc_id?: string;
    vpc_region?: string;
    tags: TagItem[];
  }) =>
    apiRequest<HostedZone>("/api/hosted-zones", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (
    zoneId: string,
    payload: {
      description: string;
      zone_type: ZoneType;
      vpc_id?: string;
      vpc_region?: string;
      tags: TagItem[];
    }
  ) =>
    apiRequest<HostedZone>(`/api/hosted-zones/${zoneId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  delete: (zoneId: string) =>
    apiRequest<{ message: string }>(`/api/hosted-zones/${zoneId}`, {
      method: "DELETE",
    }),

  bulkDelete: (zoneIds: string[]) =>
    apiRequest<{ deleted_count: number }>("/api/hosted-zones/bulk-delete", {
      method: "POST",
      body: JSON.stringify({ zone_ids: zoneIds }),
    }),

  exportZone: async (zoneId: string, domainName: string, format: "json" | "bind") => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/hosted-zones/${zoneId}/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error("Failed to export hosted zone");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${domainName}.${format === "bind" ? "zone" : "json"}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export const recordsApi = {
  list: (
    zoneId: string,
    params: {
      search?: string;
      record_type?: string;
      routing_policy?: string;
      sort_by?: "record_name" | "record_type" | "ttl" | "routing_policy";
      sort_order?: "asc" | "desc";
      page?: number;
      page_size?: number;
    }
  ) => {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.record_type) query.set("record_type", params.record_type);
    if (params.routing_policy) query.set("routing_policy", params.routing_policy);
    if (params.sort_by) query.set("sort_by", params.sort_by);
    if (params.sort_order) query.set("sort_order", params.sort_order);
    if (params.page) query.set("page", String(params.page));
    if (params.page_size) query.set("page_size", String(params.page_size));
    return apiRequest<PaginatedResponse<DnsRecord>>(
      `/api/hosted-zones/${zoneId}/records?${query.toString()}`
    );
  },

  create: (
    zoneId: string,
    payload: {
      record_name: string;
      record_type: RecordType;
      ttl: number;
      routing_policy: RoutingPolicy;
      differentiator: string;
      is_alias: boolean;
      values: string[];
    }
  ) =>
    apiRequest<DnsRecord>(`/api/hosted-zones/${zoneId}/records`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (
    zoneId: string,
    recordId: number,
    payload: {
      record_name: string;
      record_type: RecordType;
      ttl: number;
      routing_policy: RoutingPolicy;
      differentiator: string;
      is_alias: boolean;
      values: string[];
    }
  ) =>
    apiRequest<DnsRecord>(`/api/hosted-zones/${zoneId}/records/${recordId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  delete: (zoneId: string, recordId: number) =>
    apiRequest<{ message: string }>(`/api/hosted-zones/${zoneId}/records/${recordId}`, {
      method: "DELETE",
    }),

  bulkDelete: (zoneId: string, recordIds: number[]) =>
    apiRequest<{ deleted_count: number }>(
      `/api/hosted-zones/${zoneId}/records/bulk-delete`,
      {
        method: "POST",
        body: JSON.stringify({ record_ids: recordIds }),
      }
    ),

  importBind: (
    zoneId: string,
    payload: { zone_file_content: string; replace_existing: boolean }
  ) =>
    apiRequest<{ imported_count: number }>(
      `/api/hosted-zones/${zoneId}/records/import-bind`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
};
