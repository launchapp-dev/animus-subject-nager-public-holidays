import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-nager-public-holidays";
const VERSION = "0.1.0";
const SUBJECT_KIND = "nager.public_holiday";
const DEFAULT_API_URL = "https://date.nager.at/api/v3";
const DEFAULT_COUNTRY_CODE = "US";
const DEFAULT_COUNTRY_NAME = "United States";

interface Config {
  apiUrl: string;
  countryCode: string;
  countryName: string;
  year: number;
  type?: string;
  localQuery?: string;
  limit: number;
}

interface NagerHoliday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  fixed?: boolean;
  global?: boolean;
  counties?: string[] | null;
  launchYear?: number | null;
  types?: string[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeApiUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readYear(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 1900 && value <= 2100 ? value : fallback;
}

function readCountryCode(raw: string | undefined, fallback: string): string {
  const value = raw?.trim().toUpperCase();
  return value && /^[A-Z]{2}$/.test(value) ? value : fallback;
}

function readConfig(now = new Date()): Config {
  return {
    apiUrl: normalizeApiUrl(optionalEnv("NAGER_PUBLIC_HOLIDAYS_API_URL"), DEFAULT_API_URL),
    countryCode: readCountryCode(optionalEnv("NAGER_PUBLIC_HOLIDAYS_COUNTRY_CODE"), DEFAULT_COUNTRY_CODE),
    countryName: optionalEnv("NAGER_PUBLIC_HOLIDAYS_COUNTRY_NAME") ?? DEFAULT_COUNTRY_NAME,
    year: readYear(optionalEnv("NAGER_PUBLIC_HOLIDAYS_YEAR"), now.getUTCFullYear()),
    type: optionalEnv("NAGER_PUBLIC_HOLIDAYS_TYPE"),
    localQuery: optionalEnv("NAGER_PUBLIC_HOLIDAYS_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("NAGER_PUBLIC_HOLIDAYS_LIMIT"), 50, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function nagerHolidaySubjectId(holiday: NagerHoliday): string {
  return `${SUBJECT_KIND}:${encodePart(holiday.countryCode)}:${encodePart(holiday.date)}:${encodePart(holiday.name)}`;
}

function parseNagerHolidaySubjectId(id: string): { countryCode: string; date: string; name: string } {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const parts = raw.split(":");
  const countryCode = decodePart(parts[0] ?? "").trim().toUpperCase();
  const date = decodePart(parts[1] ?? "").trim();
  const name = decodePart(parts[2] ?? "").trim();
  if (!/^[A-Z]{2}$/.test(countryCode) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) {
    throw new Error(`expected id '${SUBJECT_KIND}:<country_code>:<date>:<name>', got '${id}'`);
  }
  return { countryCode, date, name };
}

function normalized(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function holidayTimestamp(date: string, fallback = new Date().toISOString()): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : fallback;
}

function nativeStatus(holiday: NagerHoliday, today = new Date().toISOString().slice(0, 10)): string {
  if (holiday.date === today) return "today";
  if (holiday.date > today) return "upcoming";
  return "past";
}

function statusFromHoliday(holiday: NagerHoliday, today = new Date().toISOString().slice(0, 10)): SubjectStatus {
  const status = nativeStatus(holiday, today);
  if (status === "today") return "in-progress";
  if (status === "past") return "done";
  return "ready";
}

function priorityFromHoliday(holiday: NagerHoliday, today = new Date().toISOString().slice(0, 10)): number {
  const status = nativeStatus(holiday, today);
  if (status === "today") return 1;
  if (status === "upcoming") return 2;
  return 3;
}

function labelsFromHoliday(config: Config, holiday: NagerHoliday, today = new Date().toISOString().slice(0, 10)): string[] {
  const labels = new Set<string>([
    "nager",
    "public-holiday",
    `country:${normalized(holiday.countryCode) ?? "unknown"}`,
    `country-name:${normalized(config.countryName) ?? "unknown"}`,
    `year:${holiday.date.slice(0, 4)}`,
    `date:${holiday.date}`,
    nativeStatus(holiday, today),
    holiday.global ? "global" : "regional",
  ]);
  for (const type of holiday.types ?? []) labels.add(`type:${normalized(type) ?? "unknown"}`);
  for (const county of holiday.counties ?? []) labels.add(`subdivision:${normalized(county) ?? "unknown"}`);
  return [...labels];
}

function subjectFromHoliday(config: Config, holiday: NagerHoliday, fetchedAt = new Date().toISOString(), today = fetchedAt.slice(0, 10)): Subject {
  const types = holiday.types ?? [];
  return {
    id: nagerHolidaySubjectId(holiday),
    kind: SUBJECT_KIND,
    title: `${config.countryName} holiday ${holiday.date}: ${holiday.name}`,
    description: `${holiday.localName || holiday.name}; ${holiday.global ? "national" : "regional"} holiday${types.length > 0 ? ` (${types.join(", ")})` : ""}`,
    status: statusFromHoliday(holiday, today),
    created_at: holidayTimestamp(holiday.date, fetchedAt),
    updated_at: fetchedAt,
    labels: labelsFromHoliday(config, holiday, today),
    assignee: config.countryName,
    url: "https://date.nager.at/api",
    native_status: nativeStatus(holiday, today),
    priority: priorityFromHoliday(holiday, today),
    custom: {
      date: holiday.date,
      local_name: holiday.localName,
      name: holiday.name,
      country_code: holiday.countryCode,
      country_name: config.countryName,
      fixed: holiday.fixed,
      global: holiday.global,
      counties: holiday.counties,
      launch_year: holiday.launchYear,
      types,
      raw: holiday,
    },
  };
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

function matchesConfiguredFilters(config: Config, holiday: NagerHoliday): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(holiday.date)) return false;
  if (config.type && !(holiday.types ?? []).some((type) => type.toLowerCase() === config.type?.toLowerCase())) return false;
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    holiday.date,
    holiday.localName,
    holiday.name,
    holiday.countryCode,
    config.countryName,
    holiday.global ? "global" : "regional",
    ...(holiday.types ?? []),
    ...(holiday.counties ?? []),
  ].filter((value) => value !== undefined).join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, holiday: NagerHoliday, params: SubjectListParams): boolean {
  if (!matchesConfiguredFilters(config, holiday)) return false;
  const subject = subjectFromHoliday(config, holiday);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((labelName) => labels.has(labelName))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((labelName) => labels.has(labelName))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class NagerPublicHolidaysClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Nager.Date API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(): Promise<NagerHoliday[]> {
    const holidays = await this.requestJson<NagerHoliday[]>(`/PublicHolidays/${this.config.year}/${encodeURIComponent(this.config.countryCode)}`);
    return holidays.slice(0, this.config.limit);
  }

  async get(countryCode: string, date: string, name: string): Promise<NagerHoliday> {
    const holidays = await this.requestJson<NagerHoliday[]>(`/PublicHolidays/${date.slice(0, 4)}/${encodeURIComponent(countryCode)}`);
    const holiday = holidays.find((candidate) => candidate.date === date && candidate.name === name);
    if (!holiday) throw new Error(`Nager public holiday not found: ${countryCode} ${date} ${name}`);
    return holiday;
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: NagerPublicHolidaysClient; config: Config } | null = null;
  const runtime = (): { client: NagerPublicHolidaysClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new NagerPublicHolidaysClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const holidays = await client.list();
      return {
        subjects: holidays
          .filter((holiday) => matchesFilters(config, holiday, params))
          .map((holiday) => subjectFromHoliday(config, holiday))
          .slice(0, listLimit(params, config.limit)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      const parsed = parseNagerHolidaySubjectId(params.id);
      return subjectFromHoliday(config, await client.get(parsed.countryCode, parsed.date, parsed.name));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["upcoming", "today", "past"],
        status_dispatch_hints: [
          { native_status: "upcoming", status: "ready" },
          { native_status: "today", status: "in-progress" },
          { native_status: "past", status: "done" },
        ],
        custom_fields: ["date", "local_name", "name", "country_code", "country_name", "fixed", "global", "counties", "launch_year", "types", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  NagerPublicHolidaysClient,
  holidayTimestamp,
  labelsFromHoliday,
  listLimit,
  matchesConfiguredFilters,
  matchesFilters,
  nagerHolidaySubjectId,
  nativeStatus,
  parseNagerHolidaySubjectId,
  priorityFromHoliday,
  readCountryCode,
  statusFromHoliday,
  subjectFromHoliday,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "Nager.Date public holidays subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "NAGER_PUBLIC_HOLIDAYS_API_URL", description: `Optional Nager.Date API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_COUNTRY_CODE", description: `Optional ISO 3166-1 alpha-2 country code. Defaults to ${DEFAULT_COUNTRY_CODE}.`, required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_COUNTRY_NAME", description: `Optional display name for the configured country. Defaults to ${DEFAULT_COUNTRY_NAME}.`, required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_YEAR", description: "Optional calendar year. Defaults to the current UTC year.", required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_TYPE", description: "Optional holiday type filter, for example Public or Bank.", required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_LOCAL_QUERY", description: "Optional local text query applied to holidays after fetch.", required: false },
    { name: "NAGER_PUBLIC_HOLIDAYS_LIMIT", description: "Optional maximum holiday count from 1 to 100. Defaults to 50.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
