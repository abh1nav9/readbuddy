import net from "node:net";

const isPrivateIpv4 = (ip: string): boolean => {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) {
    return false;
  }

  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a === 0
  );
};

const isPrivateIpv6 = (ip: string): boolean => {
  const normalized = ip.toLowerCase();
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  );
};

const hasBlockedHostname = (hostname: string): boolean => {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".localhost")
  );
};

export const normalizePublicUrl = (rawValue: string): URL => {
  const value = rawValue.trim();

  if (!value) {
    throw new Error("URL is required");
  }

  const parsed = new URL(value);

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only HTTP and HTTPS URLs are allowed");
  }

  if (hasBlockedHostname(parsed.hostname)) {
    throw new Error("Local/private URLs are not allowed");
  }

  const ipVersion = net.isIP(parsed.hostname);
  if (ipVersion === 4 && isPrivateIpv4(parsed.hostname)) {
    throw new Error("Private IPv4 URLs are not allowed");
  }

  if (ipVersion === 6 && isPrivateIpv6(parsed.hostname)) {
    throw new Error("Private IPv6 URLs are not allowed");
  }

  parsed.hash = "";
  return parsed;
};
