import {
  ArrowUpRight,
  HardDrive,
  History,
  LayoutDashboard,
  RadioTower,
  Search,
  ShieldAlert,
} from "lucide-react";

import { useSite } from "../site";
import ShinyText from "../bits/ShinyText";
import SpotlightCard from "../bits/SpotlightCard";
import { Button } from "@/components/ui/button";
import { ThemeSelect } from "../theme";
import { useSpringIndicator } from "../lib/spring";
import type { AdminView } from "../types";

const items: Array<{
  id: AdminView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "概览", icon: LayoutDashboard },
  { id: "sources", label: "来源采集", icon: RadioTower },
  { id: "visits", label: "访问记录", icon: History },
  { id: "alerts", label: "规则命中", icon: ShieldAlert },
  { id: "messages", label: "消息检索", icon: Search },
  { id: "cache", label: "缓存空间", icon: HardDrive },
];

type AdminShellProps = {
  view: AdminView;
  onChangeView: (view: AdminView) => void;
  onLogout: () => void;
  children: React.ReactNode;
};

export default function AdminShell({
  view,
  onChangeView,
  onLogout,
  children,
}: AdminShellProps) {
  const site = useSite();
  const navRef = useSpringIndicator<HTMLElement>(
    view,
    ".admin-menu-item.active",
    true,
  );
  return (
    <div className="admin-app">
      <div className="admin-ambient" aria-hidden="true" />
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <strong>
            <ShinyText text="管理中心" />
          </strong>
          <small>{site.name} · Signal Loom</small>
        </div>
        <nav
          ref={navRef}
          className="admin-menu"
          aria-label="后台模块"
        >
          <div className="de-pill" aria-hidden="true" />
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <SpotlightCard
                as="button"
                key={item.id}
                className={`admin-menu-item${view === item.id ? " active" : ""}`}
                type="button"
                aria-current={view === item.id ? "page" : undefined}
                onClick={() => onChangeView(item.id)}
              >
                <Icon size={16} aria-hidden="true" />
                {item.label}
              </SpotlightCard>
            );
          })}
        </nav>
        <div className="admin-footer">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-button admin-front-link"
          >
            <span>打开前台</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <ThemeSelect />
          <Button
            variant="outline"
            className="admin-logout"
            type="button"
            onClick={onLogout}
          >
            退出
          </Button>
        </div>
      </aside>
      <div className="admin-content">{children}</div>
    </div>
  );
}
