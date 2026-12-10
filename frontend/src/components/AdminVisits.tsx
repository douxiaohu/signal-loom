import { useMemo, useState } from "react";
import {
  Activity,
  Bot,
  Globe,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Users,
  X,
} from "lucide-react";

import CountUp from "../bits/CountUp";
import ShinyText from "../bits/ShinyText";
import SpotlightCard from "../bits/SpotlightCard";
import { useSpringIndicator } from "../lib/spring";
import type { VisitRecord, VisitStats } from "../types";
import { formatCount, formatDate } from "../utils";

type VisitKind = "all" | "page" | "api" | "bot";

const BOT_RE =
  /bot|crawl|spider|slurp|curl|wget|python|httpx|axios|go-http|postman|headless|lighthouse|uptime|monitor|scrapy/i;
const MOBILE_RE = /iphone|ipad|android|mobile|harmonyos/i;

function classifyAgent(ua: string): {
  kind: "bot" | "mobile" | "desktop";
  label: string;
} {
  if (!ua) return { kind: "desktop", label: "未知客户端" };
  if (BOT_RE.test(ua)) {
    const match = ua.match(
      /(Googlebot|Bingbot|Baiduspider|YandexBot|curl|Wget|Python|Go-http-client|HeadlessChrome|UptimeRobot)/i,
    );
    return { kind: "bot", label: match ? `${match[1]} (爬虫)` : "爬虫 / 脚本" };
  }
  const mobile = MOBILE_RE.test(ua);
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua)
          ? "Safari"
          : "浏览器";
  const os = /iPhone|iPad/i.test(ua)
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Mac OS X/i.test(ua)
        ? "macOS"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Linux/i.test(ua)
            ? "Linux"
            : "";
  return {
    kind: mobile ? "mobile" : "desktop",
    label: os ? `${browser} · ${os}` : browser,
  };
}

function isApiPath(path: string) {
  return path.startsWith("/api/");
}

function formatReferer(referer: string) {
  if (!referer) return "直接访问";
  try {
    return new URL(referer).hostname;
  } catch {
    return referer;
  }
}

const FILTER_TABS: Array<{ id: VisitKind; label: string }> = [
  { id: "all", label: "全部" },
  { id: "page", label: "页面访问" },
  { id: "api", label: "公开接口" },
  { id: "bot", label: "爬虫与脚本" },
];

export default function AdminVisits({
  items,
  stats,
  loading = false,
  onRefresh,
}: {
  items: VisitRecord[];
  stats: VisitStats | null;
  loading?: boolean;
  onRefresh?: () => void;
}) {
  const [filter, setFilter] = useState<VisitKind>("all");
  const [query, setQuery] = useState("");
  const tabRef = useSpringIndicator<HTMLDivElement>(
    filter,
    '.visits-tab[aria-pressed="true"]',
  );

  const analytics = useMemo(() => {
    const pathCounts = new Map<string, number>();
    const ipCounts = new Map<string, { count: number; isBot: boolean }>();
    let pageHits = 0;
    let apiHits = 0;
    let botHits = 0;
    let mobileHits = 0;
    let desktopHits = 0;

    for (const item of items) {
      pathCounts.set(item.path, (pathCounts.get(item.path) ?? 0) + 1);
      const agent = classifyAgent(item.user_agent);
      const prevIp = ipCounts.get(item.ip);
      ipCounts.set(item.ip, {
        count: (prevIp?.count ?? 0) + 1,
        isBot: (prevIp?.isBot ?? false) || agent.kind === "bot",
      });
      if (isApiPath(item.path)) apiHits += 1;
      else pageHits += 1;
      if (agent.kind === "bot") botHits += 1;
      else if (agent.kind === "mobile") mobileHits += 1;
      else desktopHits += 1;
    }

    const topPaths = [...pathCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const topIps = [...ipCounts.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 5);

    return {
      topPaths,
      topIps,
      maxPath: topPaths[0]?.[1] ?? 1,
      maxIp: topIps[0]?.[1].count ?? 1,
      pageHits,
      apiHits,
      botHits,
      mobileHits,
      desktopHits,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const agent = classifyAgent(item.user_agent);
      if (filter === "page" && isApiPath(item.path)) return false;
      if (filter === "api" && !isApiPath(item.path)) return false;
      if (filter === "bot" && agent.kind !== "bot") return false;
      if (!q) return true;
      return (
        item.ip.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        (item.referer || "").toLowerCase().includes(q) ||
        (item.user_agent || "").toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  return (
    <div className="admin-stack">
      <header className="admin-page-head">
        <div>
          <h1>
            <ShinyText text="访问分析" />
          </h1>
          <p>
            洞察前台页面与公开接口流量分布，快速识别热门内容与高频爬虫（不含后台请求）。
          </p>
        </div>
        {onRefresh ? (
          <button
            type="button"
            className="secondary-button admin-refresh-btn"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={loading ? "spin" : undefined}
              aria-hidden="true"
            />
            刷新数据
          </button>
        ) : null}
      </header>

      {stats ? (
        <section className="stat-grid" aria-label="访问核心指标">
          <SpotlightCard className="stat-card">
            <span className="stat-icon">
              <Users size={15} aria-hidden="true" />
            </span>
            <span>独立访客</span>
            <strong>
              <CountUp to={stats.unique_ips} />
            </strong>
            <small>按 IP 去重 · 保留约 90 天</small>
          </SpotlightCard>
          <SpotlightCard className="stat-card">
            <span className="stat-icon">
              <Activity size={15} aria-hidden="true" />
            </span>
            <span>今日独立 IP</span>
            <strong>
              <CountUp to={stats.today_unique} />
            </strong>
            <small>今日访问 {formatCount(stats.today)} 次</small>
          </SpotlightCard>
          <SpotlightCard className="stat-card">
            <span className="stat-icon">
              <Globe size={15} aria-hidden="true" />
            </span>
            <span>近 7 日访客</span>
            <strong>
              <CountUp to={stats.last_7d_unique} />
            </strong>
            <small>近 24 小时 {formatCount(stats.last_24h)} 次</small>
          </SpotlightCard>
          <SpotlightCard className="stat-card">
            <span className="stat-icon">
              <Bot size={15} aria-hidden="true" />
            </span>
            <span>累计访问</span>
            <strong>
              <CountUp to={stats.total} />
            </strong>
            <small>
              近期样本：页面 {analytics.pageHits} · 接口 {analytics.apiHits}
            </small>
          </SpotlightCard>
        </section>
      ) : null}

      {items.length >= 2 ? (
        <section className="visits-insights" aria-label="流量分布洞察">
          <SpotlightCard as="div" className="ops-card">
            <header className="visits-card-head">
              <h2>热门访问路径</h2>
              <small>点击路径可筛选明细</small>
            </header>
            <ul className="insight-list">
              {analytics.topPaths.map(([path, count]) => (
                <li key={path}>
                  <button
                    type="button"
                    className="insight-row"
                    onClick={() => setQuery(path)}
                    title={`按路径 ${path} 筛选`}
                  >
                    <span className="insight-bar-wrap">
                      <span
                        className="insight-bar"
                        style={{
                          width: `${Math.max(8, Math.round((count / analytics.maxPath) * 100))}%`,
                        }}
                      />
                      <span className="insight-label">{path}</span>
                    </span>
                    <strong className="insight-val tabular-nums">{count}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </SpotlightCard>

          <SpotlightCard as="div" className="ops-card">
            <header className="visits-card-head">
              <h2>活跃 IP 与客户端构成</h2>
              <div className="device-chips">
                <span>
                  <Monitor size={12} aria-hidden="true" /> {analytics.desktopHits}
                </span>
                <span>
                  <Smartphone size={12} aria-hidden="true" />{" "}
                  {analytics.mobileHits}
                </span>
                <span>
                  <Bot size={12} aria-hidden="true" /> {analytics.botHits}
                </span>
              </div>
            </header>
            <ul className="insight-list">
              {analytics.topIps.map(([ip, info]) => {
                const share = Math.round((info.count / items.length) * 100);
                return (
                  <li key={ip}>
                    <button
                      type="button"
                      className="insight-row"
                      onClick={() => setQuery(ip)}
                      title={`按 IP ${ip} 筛选`}
                    >
                      <span className="insight-bar-wrap">
                        <span
                          className="insight-bar"
                          style={{
                            width: `${Math.max(8, Math.round((info.count / analytics.maxIp) * 100))}%`,
                          }}
                        />
                        <span className="insight-label">
                          {ip}
                          {info.isBot ? (
                            <em className="visit-tag is-warn">爬虫</em>
                          ) : share >= 40 && items.length >= 10 ? (
                            <em className="visit-tag">高频</em>
                          ) : null}
                        </span>
                      </span>
                      <strong className="insight-val tabular-nums">
                        {info.count} <small>({share}%)</small>
                      </strong>
                    </button>
                  </li>
                );
              })}
            </ul>
          </SpotlightCard>
        </section>
      ) : null}

      <SpotlightCard as="section" className="ops-card">
        <header className="visits-log-head">
          <div>
            <h2>最近访问明细</h2>
            <small className="tabular-nums">
              {items.length
                ? `显示 ${filtered.length} / ${items.length} 条记录`
                : "等待新流量进入"}
            </small>
          </div>
          {items.length > 0 ? (
            <div className="visits-toolbar">
              <div
                ref={tabRef}
                className="visits-tabs"
                role="group"
                aria-label="访问类型筛选"
              >
                <div className="de-pill" aria-hidden="true" />
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className="visits-tab"
                    aria-pressed={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="visits-search">
                <Search size={13} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="按 IP / 路径筛选"
                  aria-label="按 IP 或路径筛选访问记录"
                />
                {query ? (
                  <button
                    type="button"
                    className="visits-search-clear"
                    onClick={() => setQuery("")}
                    aria-label="清除筛选"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </header>

        {filtered.length ? (
          <div className="visits-table-wrap">
            <table className="source-table visits-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>访客 IP</th>
                  <th>访问路径</th>
                  <th>来源 / 客户端</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const agent = classifyAgent(item.user_agent);
                  const refText = formatReferer(item.referer);
                  return (
                    <tr key={item.id}>
                      <td className="tabular-nums">
                        <small>{formatDate(item.visited_at)}</small>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="visit-ip-btn tabular-nums"
                          onClick={() => setQuery(item.ip)}
                          title="点击筛选该 IP"
                        >
                          <strong>{item.ip}</strong>
                        </button>
                      </td>
                      <td>
                        <span
                          className={`visit-path-badge${isApiPath(item.path) ? " is-api" : ""}`}
                        >
                          {item.path}
                        </span>
                      </td>
                      <td>
                        <small title={item.user_agent || undefined}>
                          {refText} · {agent.label}
                        </small>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : items.length ? (
          <p className="empty-copy">
            没有符合当前筛选条件的访问记录。
            <button
              type="button"
              className="visits-reset-link"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
            >
              重置筛选
            </button>
          </p>
        ) : (
          <p className="empty-copy">
            {loading ? "正在加载访问记录…" : "还没有访问记录"}
          </p>
        )}
      </SpotlightCard>
    </div>
  );
}
