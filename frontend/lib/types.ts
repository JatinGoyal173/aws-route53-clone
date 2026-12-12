export type ZoneType = "Public" | "Private";

export type RecordType =
  | "A"
  | "AAAA"
  | "CNAME"
  | "TXT"
  | "MX"
  | "NS"
  | "PTR"
  | "SRV"
  | "CAA"
  | "SOA";

export type RoutingPolicy = "Simple" | "Weighted" | "Latency" | "Failover";

export interface User {
  id: number;
  email: string;
  display_name: string;
  account_id: string;
  auth_type: "iam" | "root" | string;
}

export interface TagItem {
  key: string;
  value: string;
}

export interface HostedZone {
  id: string;
  domain_name: string;
  zone_type: ZoneType;
  description: string;
  vpc_id: string;
  vpc_region: string;
  tags: TagItem[];
  name_servers: string[];
  record_count: number;
  created_at: string;
  updated_at: string;
}

export interface DnsRecord {
  id: number;
  hosted_zone_id: string;
  record_name: string;
  record_type: RecordType;
  ttl: number;
  routing_policy: RoutingPolicy;
  differentiator: string;
  is_alias: boolean;
  values: string[];
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface FlashMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
}
